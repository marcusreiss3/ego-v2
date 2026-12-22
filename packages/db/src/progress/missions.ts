// Missões com progresso automático. Cada fonte (partida, mensagem de RP, treino) entra uma vez só (progress_event) e pode
// alimentar várias missões ao mesmo tempo (diária e semanal) — a sobreposição é intencional.
// Concluir paga na hora (XP pelo xp_ledger, moedas pelo currency_ledger), uma única vez por missão e período.

import { getMission, missionsFor, type MaterialId, type MissionDef, type MissionPeriod, type MissionStat } from '@ego/content';
import { dayKey, weekKey } from '../time';
import type { Ctx } from './ctx';
import type { XpService } from './xp';

export interface MissionRow {
  missionId: string;
  period: MissionPeriod;
  periodKey: string;
  slot: number;
  goal: number;
  progress: number;
  xp: number;
  coins: number;
  materials: Partial<Record<MaterialId, number>>;
  completedAt: number | null;
  rewardedAt: number | null;
  def: MissionDef;
}

export interface MissionView {
  daily: { key: string; missions: MissionRow[]; bonus: MissionRow; done: number };
  weekly: { key: string; missions: MissionRow[]; bonus: MissionRow; done: number };
}

type Stats = Partial<Record<MissionStat, number>>;

const periodKeyOf = (period: MissionPeriod, now: number) => (period === 'daily' ? `d:${dayKey(now)}` : `w:${weekKey(now)}`);

export function createMissions(ctx: Ctx, xp: XpService) {
  const { db } = ctx;
  const insRow = db.prepare(
    'INSERT OR IGNORE INTO mission_progress (discord_id, period, period_key, mission_id, slot, goal, progress, xp, coins, materials) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)',
  );
  const rowsOf = db.prepare(
    'SELECT mission_id AS missionId, period, period_key AS periodKey, slot, goal, progress, xp, coins, materials, completed_at AS completedAt, rewarded_at AS rewardedAt FROM mission_progress WHERE discord_id = ? AND period_key = ? ORDER BY slot',
  );
  const setProgress = db.prepare('UPDATE mission_progress SET progress = ?, completed_at = ? WHERE discord_id = ? AND period_key = ? AND mission_id = ?');
  const setRewarded = db.prepare('UPDATE mission_progress SET rewarded_at = ? WHERE discord_id = ? AND period_key = ? AND mission_id = ?');
  const insEvent = db.prepare('INSERT OR IGNORE INTO progress_event (discord_id, ref, kind, data, created_at) VALUES (?, ?, ?, ?, ?)');

  const parse = (r: Omit<MissionRow, 'def' | 'materials'> & { materials: string }): MissionRow | null => {
    const def = getMission(r.missionId);
    return def ? { ...r, materials: JSON.parse(r.materials), def } : null;
  };

  /** Cria as missões do período (fixas no período: a recompensa e a meta ficam guardadas na linha). */
  function ensure(discordId: string, period: MissionPeriod, now: number): MissionRow[] {
    const key = periodKeyOf(period, now);
    let rows = (rowsOf.all(discordId, key) as unknown as (Omit<MissionRow, 'def' | 'materials'> & { materials: string })[]).map(parse).filter((x): x is MissionRow => !!x);
    if (rows.length) return rows;
    const c = ctx.getChar(discordId);
    if (!c) return [];
    const forced = { field: ctx.setting(period === 'daily' ? 'missoes.campo_diaria' : 'missoes.campo_semanal') };
    const defs = missionsFor(period, key.slice(2) || key, discordId, c.position, forced);
    defs.forEach((m, slot) => insRow.run(discordId, period, key, m.id, slot, m.goal, m.xp, m.coins, JSON.stringify(m.materials ?? {})));
    rows = (rowsOf.all(discordId, key) as unknown as (Omit<MissionRow, 'def' | 'materials'> & { materials: string })[]).map(parse).filter((x): x is MissionRow => !!x);
    return rows;
  }

  /** Paga a missão (uma vez: rewarded_at + chave no xp_ledger). */
  function pay(discordId: string, row: MissionRow): boolean {
    if (row.rewardedAt) return false;
    // a chave do xp_ledger vale para todos os jogadores: sem o id, só o primeiro a concluir no período receberia
    const ref = `missao:${row.periodKey}:${row.missionId}:${discordId}`;
    const r = xp.award(discordId, row.xp, 'missao', ref, `missão ${row.def.name} (${row.missionId})`, { period: row.periodKey });
    if (r.applied && (row.coins || Object.keys(row.materials).length)) ctx.grantGoods(discordId, { coins: row.coins, materials: row.materials }, `missão ${row.missionId}`);
    setRewarded.run(ctx.now(), discordId, row.periodKey, row.missionId);
    row.rewardedAt = ctx.now();
    return r.applied;
  }

  function complete(discordId: string, row: MissionRow, progress: number): MissionRow[] {
    const done: MissionRow[] = [];
    const now = ctx.now();
    const finished = progress >= row.goal;
    setProgress.run(progress, finished ? (row.completedAt ?? now) : null, discordId, row.periodKey, row.missionId);
    row.progress = progress;
    if (finished && !row.completedAt) {
      row.completedAt = now;
      const paid = pay(discordId, row);
      done.push(row);
      ctx.progressEvent?.(discordId, `missao:${row.periodKey}:${row.missionId}`, row.period === 'daily' ? 'missao-diaria' : 'missao-semanal', {});
      ctx.notify(discordId, 'missao', { id: row.missionId, name: row.def.name, desc: row.def.desc, period: row.period, xp: paid ? row.xp : 0, coins: paid ? row.coins : 0 });
    }
    return done;
  }

  /** Atualiza o bônus do período: conta as missões (sem o bônus) concluídas. */
  function refreshBonus(discordId: string, rows: MissionRow[]): MissionRow[] {
    const bonus = rows.find((r) => r.def.category === 'bonus');
    if (!bonus) return [];
    const count = rows.filter((r) => r !== bonus && r.completedAt).length;
    if (count === bonus.progress && (bonus.completedAt || count < bonus.goal)) return [];
    return complete(discordId, bonus, Math.min(bonus.goal, count));
  }

  const missions = {
    periodKey: periodKeyOf,

    /**
     * Uma atividade concluída alimenta as missões. `ref` identifica a fonte: a mesma ref nunca conta duas vezes
     * para o mesmo jogador (reinício do bot, partida reenviada, mensagem repetida).
     */
    applyEvent(discordId: string, ref: string, kind: string, stats: Stats): MissionRow[] {
      return ctx.tx(() => {
        if (!ctx.getChar(discordId)) return [];
        const now = ctx.now();
        if (!insEvent.run(discordId, ref, kind, JSON.stringify(stats), now).changes) return [];
        ctx.progressEvent?.(discordId, ref, kind, stats as Record<string, number | undefined>);
        const done: MissionRow[] = [];
        for (const period of ['daily', 'weekly'] as MissionPeriod[]) {
          const rows = ensure(discordId, period, now);
          for (const row of rows) {
            if (row.def.category === 'bonus' || row.completedAt) continue;
            const v = stats[row.def.stat] ?? 0;
            if (v > 0) done.push(...complete(discordId, row, Math.min(row.goal, row.progress + v)));
          }
          done.push(...refreshBonus(discordId, rows));
        }
        return done;
      });
    },

    /**
     * Paga as missões marcadas como pagas que não renderam nada: a chave antiga do xp_ledger não tinha o jogador, então
     * só o primeiro a concluir no período recebia. Pula quem já tem o pagamento; rodar de novo não paga outra vez.
     */
    payMissed(): { missions: number; players: number; xp: number } {
      return ctx.tx(() => {
        const ledger = db.prepare("SELECT discord_id AS uid, ref FROM xp_ledger WHERE kind = 'char' AND source = 'missao'").all() as { uid: string; ref: string }[];
        const paid = new Set(ledger.map((l) => `${l.uid}|${l.ref}`));
        const rows = db
          .prepare('SELECT discord_id AS uid, period_key AS periodKey, mission_id AS missionId, xp, coins, materials FROM mission_progress WHERE rewarded_at IS NOT NULL')
          .all() as { uid: string; periodKey: string; missionId: string; xp: number; coins: number; materials: string }[];
        const players = new Set<string>();
        const out = { missions: 0, players: 0, xp: 0 };
        for (const r of rows) {
          const old = `missao:${r.periodKey}:${r.missionId}`;
          if (paid.has(`${r.uid}|${old}`)) continue;
          const name = getMission(r.missionId)?.name ?? r.missionId;
          const a = xp.award(r.uid, r.xp, 'missao', `${old}:${r.uid}`, `missão ${name} (${r.missionId}), atrasada`, { period: r.periodKey });
          if (!a.applied) continue;
          const materials = JSON.parse(r.materials) as MissionRow['materials'];
          if (r.coins || Object.keys(materials).length) ctx.grantGoods(r.uid, { coins: r.coins, materials }, `missão ${r.missionId} (atrasada)`);
          players.add(r.uid);
          out.missions++;
          out.xp += a.delta;
        }
        out.players = players.size;
        return out;
      });
    },

    /**
     * Compensa o aumento de XP de 21/12/2026 para quem já tinha começado as missões e ficou no valor antigo: a missão já
     * paga rende a diferença, a que está em andamento passa a valer o XP novo. Rodar de novo não paga outra vez.
     */
    payRaise(): { missions: number; players: number; xp: number; raised: number } {
      return ctx.tx(() => {
        const isPaid = db.prepare("SELECT 1 FROM xp_ledger WHERE kind = 'char' AND discord_id = ? AND ref IN (?, ?)");
        const setXp = db.prepare('UPDATE mission_progress SET xp = ? WHERE discord_id = ? AND period_key = ? AND mission_id = ?');
        const rows = db
          .prepare(
            `SELECT discord_id AS uid, period_key AS periodKey, mission_id AS missionId, xp, rewarded_at AS rewardedAt FROM mission_progress
             WHERE (period = 'daily' AND period_key >= 'd:2026-12-21' AND xp = 50) OR (period = 'weekly' AND period_key >= 'w:2026-12-20' AND xp IN (150, 200))`,
          )
          .all() as { uid: string; periodKey: string; missionId: string; xp: number; rewardedAt: number | null }[];
        const novo: Record<number, number> = { 50: 125, 150: 500, 200: 700 };
        const players = new Set<string>();
        const out = { missions: 0, players: 0, xp: 0, raised: 0 };
        for (const r of rows) {
          const ref = `missao:${r.periodKey}:${r.missionId}`;
          // marcada como paga sem pagamento no xp_ledger: só sobe o valor, para a diferença não sair em dobro num acerto futuro
          if (r.rewardedAt && isPaid.get(r.uid, ref, `${ref}:${r.uid}`)) {
            const name = getMission(r.missionId)?.name ?? r.missionId;
            const a = xp.award(r.uid, novo[r.xp] - r.xp, 'missao', `missao-aumento:${r.periodKey}:${r.missionId}:${r.uid}`, `missão ${name} (${r.missionId}), diferença do aumento de XP`, { period: r.periodKey });
            if (!a.applied) continue;
            players.add(r.uid);
            out.missions++;
            out.xp += a.delta;
          } else out.raised++;
          setXp.run(novo[r.xp], r.uid, r.periodKey, r.missionId);
        }
        out.players = players.size;
        return out;
      });
    },

    view(discordId: string, now = ctx.now()): MissionView {
      return ctx.tx(() => {
        const split = (rows: MissionRow[]) => {
          const bonus = rows.find((r) => r.def.category === 'bonus')!;
          const list = rows.filter((r) => r !== bonus);
          return { key: rows[0]?.periodKey ?? '', missions: list, bonus, done: list.filter((r) => r.completedAt).length };
        };
        return { daily: split(ensure(discordId, 'daily', now)), weekly: split(ensure(discordId, 'weekly', now)) };
      });
    },

    /** Missões de um período passado (histórico). */
    history(discordId: string, periodKey: string): MissionRow[] {
      return (rowsOf.all(discordId, periodKey) as unknown as (Omit<MissionRow, 'def' | 'materials'> & { materials: string })[]).map(parse).filter((x): x is MissionRow => !!x);
    },

    /** Acha a linha da missão no período atual (para ajustes da staff). */
    current(discordId: string, missionId: string): MissionRow | null {
      const def = getMission(missionId);
      if (!def) return null;
      return ensure(discordId, def.period, ctx.now()).find((r) => r.missionId === missionId) ?? null;
    },

    /** Staff: define o progresso (concluir paga normalmente, uma vez). */
    adjust(discordId: string, missionId: string, progress: number): { ok: true; row: MissionRow; completed: MissionRow[] } | { ok: false; error: string } {
      return ctx.tx(() => {
        const row = missions.current(discordId, missionId);
        if (!row) return { ok: false as const, error: 'Missão não está ativa para esse jogador neste período' };
        if (row.def.category === 'bonus') return { ok: false as const, error: 'O bônus segue as outras missões; ajuste uma delas' };
        const p = Math.max(0, Math.min(row.goal, Math.trunc(progress)));
        const done = row.completedAt && p >= row.goal ? [] : complete(discordId, row, p);
        if (p < row.goal && row.completedAt) {
          setProgress.run(p, null, discordId, row.periodKey, row.missionId);
          row.completedAt = null;
        }
        const rows = ensure(discordId, row.def.period, ctx.now());
        done.push(...refreshBonus(discordId, rows));
        return { ok: true as const, row, completed: done };
      });
    },

    /** Staff: zera a missão no período atual. O que já foi pago não paga de novo ao concluir outra vez. */
    reset(discordId: string, missionId: string): { ok: true; row: MissionRow; wasPaid: boolean } | { ok: false; error: string } {
      return ctx.tx(() => {
        const row = missions.current(discordId, missionId);
        if (!row) return { ok: false as const, error: 'Missão não está ativa para esse jogador neste período' };
        setProgress.run(0, null, discordId, row.periodKey, row.missionId);
        const wasPaid = !!row.rewardedAt;
        row.progress = 0;
        row.completedAt = null;
        if (row.def.category !== 'bonus') refreshBonus(discordId, ensure(discordId, row.def.period, ctx.now()));
        return { ok: true as const, row, wasPaid };
      });
    },
  };
  return missions;
}

export type MissionService = ReturnType<typeof createMissions>;
