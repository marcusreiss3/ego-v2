// Treinamento especializado: um atributo por ciclo; 6 sessões em 6 dias diferentes e pelo menos 14 dias reais.
// Concluir dá +1 em `trained` (até floor(nível/5) no total). Sem espaço no limite, o ponto fica pendente e sai
// sozinho no próximo marco de nível — e enquanto houver pendente não começa outro ciclo.

import { ATTR_LABEL, TRAINING_CYCLE, trainableAttrs, trainingPointLimit, type AttrKey } from '@ego/content';
import { BASE_ATTR, capsOf, sumAttrs, syncDerived, autoSpend, type CharacterRow } from '../character';
import { dayKey } from '../time';
import type { Ctx } from './ctx';

export type CycleStatus = 'active' | 'pending' | 'granted' | 'abandoned';

export interface CycleRow {
  id: number;
  discordId: string;
  attr: AttrKey;
  status: CycleStatus;
  startedAt: number;
  startDay: string;
  sessions: number;
  completedAt: number | null;
  endedAt: number | null;
  endReason: string | null;
}

export interface TrainingView {
  cycle: CycleRow | null;
  sessionDays: string[];
  /** Dias que faltam para o mínimo de 14 (0 = já pode concluir). */
  daysLeft: number;
  readyAt: number | null;
  trainedTotal: number;
  limit: number;
  trainable: AttrKey[];
  /** Por que o ponto está pendente (quando está). */
  pendingReason: string | null;
  history: CycleRow[];
}

const DAY_MS = 86_400_000;

export function createTraining(ctx: Ctx) {
  const { db } = ctx;
  const cols = 'id, discord_id AS discordId, attr, status, started_at AS startedAt, start_day AS startDay, sessions, completed_at AS completedAt, ended_at AS endedAt, end_reason AS endReason';
  const openOf = db.prepare(`SELECT ${cols} FROM training_cycle WHERE discord_id = ? AND status IN ('active', 'pending')`);
  const insCycle = db.prepare('INSERT INTO training_cycle (discord_id, attr, status, started_at, start_day, sessions) VALUES (?, ?, ?, ?, ?, 0)');
  const endCycle = db.prepare('UPDATE training_cycle SET status = ?, ended_at = ?, end_reason = ? WHERE id = ?');
  const setPending = db.prepare("UPDATE training_cycle SET status = 'pending', completed_at = ? WHERE id = ?");
  const insSession = db.prepare('INSERT OR IGNORE INTO training_session (cycle_id, discord_id, day, source, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const setSessions = db.prepare('UPDATE training_cycle SET sessions = (SELECT COUNT(*) FROM training_session WHERE cycle_id = ?) WHERE id = ?');

  const open = (discordId: string) => (openOf.get(discordId) as unknown as CycleRow | undefined) ?? null;

  /** Motivo de não poder receber o ponto agora (null = pode). */
  function blockReason(c: CharacterRow, attr: AttrKey): string | null {
    const limit = trainingPointLimit(c.level);
    if (sumAttrs(c.trained) >= limit) return limit === 0 ? 'O primeiro ponto de treino libera no nível 5' : `Limite de ${limit} ponto(s) de treino no nível ${c.level}; o próximo libera no nível ${(limit + 1) * 5}`;
    if (BASE_ATTR + c.trained[attr] + 1 > capsOf(c)[attr]) return `${ATTR_LABEL[attr]} já está no teto só com pontos treinados`;
    return null;
  }

  /** Dá o +1 treinado. Se o atributo já estava cheio com pontos distribuídos, 1 distribuído volta a ser livre. */
  function grantPoint(c: CharacterRow, attr: AttrKey) {
    c.trained[attr]++;
    const cap = capsOf(c)[attr];
    if (BASE_ATTR + c.trained[attr] + c.spent[attr] > cap && c.spent[attr] > 0) c.spent[attr]--;
    syncDerived(c);
    if (c.autoAttrs) autoSpend(c);
  }

  function startCycle(discordId: string, attr: AttrKey, now: number): CycleRow {
    insCycle.run(discordId, attr, 'active', now, dayKey(now));
    return open(discordId)!;
  }

  /** Conclui o ciclo se já tem as 6 sessões e os 14 dias; tenta entregar o ponto. */
  function settle(discordId: string): void {
    const cyc = open(discordId);
    const c = ctx.getChar(discordId);
    if (!cyc || !c) return;
    const now = ctx.now();
    if (cyc.status === 'active') {
      if (cyc.sessions < TRAINING_CYCLE.sessions || now < cyc.startedAt + TRAINING_CYCLE.minDays * DAY_MS) return;
      setPending.run(now, cyc.id);
      cyc.status = 'pending';
    }
    // ciclo concluído: entrega se couber
    if (blockReason(c, cyc.attr)) return;
    grantPoint(c, cyc.attr);
    ctx.saveChar(c);
    endCycle.run('granted', now, '+1 entregue', cyc.id);
    ctx.notify(discordId, 'treino', { attr: cyc.attr, trained: c.trained[cyc.attr] });
    // o foco continua: novo ciclo no mesmo atributo, se ainda couber no teto
    const fresh = ctx.getChar(discordId)!;
    if (BASE_ATTR + fresh.trained[cyc.attr] < capsOf(fresh)[cyc.attr]) startCycle(discordId, cyc.attr, now);
  }

  const training = {
    blockReason,

    /** Escolhe (ou troca) o foco. Trocar antes de concluir encerra o ciclo atual sem ponto (fica no histórico). */
    chooseFocus(discordId: string, attr: AttrKey): { ok: true; cycle: CycleRow; abandoned: CycleRow | null } | { ok: false; error: string } {
      return ctx.tx(() => {
        const c = ctx.getChar(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (!trainableAttrs(c.position).includes(attr)) return { ok: false as const, error: 'Esse atributo não pode ser treinado' };
        settle(discordId);
        const cur = open(discordId);
        if (cur?.status === 'pending') return { ok: false as const, error: 'Você tem um ciclo concluído esperando o próximo marco de nível. Não dá para começar outro agora.' };
        if (cur && cur.attr === attr) return { ok: false as const, error: `${ATTR_LABEL[attr]} já é o seu foco` };
        if (BASE_ATTR + c.trained[attr] >= capsOf(c)[attr]) return { ok: false as const, error: `${ATTR_LABEL[attr]} já está no teto só com pontos treinados` };
        const now = ctx.now();
        let abandoned: CycleRow | null = null;
        if (cur) {
          endCycle.run('abandoned', now, `troca de foco para ${attr}`, cur.id);
          abandoned = { ...cur, status: 'abandoned', endedAt: now, endReason: `troca de foco para ${attr}` };
        }
        return { ok: true as const, cycle: startCycle(discordId, attr, now), abandoned };
      });
    },

    /**
     * Uma sessão válida (treino focado na Activity ou sessão narrada no canal de treino). Conta no máximo 1 por
     * dia para o ciclo. Na Activity, só conta para o ciclo se o treino for do atributo em foco.
     */
    recordSession(discordId: string, s: { source: 'activity' | 'rp'; ref: string; attr?: AttrKey }): { counted: boolean; cycle: CycleRow | null } {
      return ctx.tx(() => {
        settle(discordId);
        const cyc = open(discordId);
        if (!cyc || cyc.status !== 'active') return { counted: false, cycle: cyc };
        if (s.source === 'activity' && s.attr && s.attr !== cyc.attr) return { counted: false, cycle: cyc };
        const now = ctx.now();
        const counted = insSession.run(cyc.id, discordId, dayKey(now), s.source, s.ref, now).changes > 0;
        if (counted) setSessions.run(cyc.id, cyc.id);
        settle(discordId);
        return { counted, cycle: open(discordId) ?? cyc };
      });
    },

    /** Tenta concluir/entregar (subiu de nível, mudou o teto, ou só abriu a tela). */
    settle(discordId: string) {
      ctx.tx(() => settle(discordId));
    },

    view(discordId: string): TrainingView | null {
      return ctx.tx(() => {
        settle(discordId);
        const c = ctx.getChar(discordId);
        if (!c) return null;
        const cycle = open(discordId);
        const days = cycle ? (db.prepare('SELECT day FROM training_session WHERE cycle_id = ? ORDER BY day').all(cycle.id) as { day: string }[]).map((r) => r.day) : [];
        const readyAt = cycle ? cycle.startedAt + TRAINING_CYCLE.minDays * DAY_MS : null;
        const history = db.prepare(`SELECT ${cols} FROM training_cycle WHERE discord_id = ? AND status IN ('granted', 'abandoned') ORDER BY id DESC LIMIT 10`).all(discordId) as unknown as CycleRow[];
        return {
          cycle,
          sessionDays: days,
          daysLeft: readyAt ? Math.max(0, Math.ceil((readyAt - ctx.now()) / DAY_MS)) : 0,
          readyAt,
          trainedTotal: sumAttrs(c.trained),
          limit: trainingPointLimit(c.level),
          trainable: trainableAttrs(c.position),
          pendingReason: cycle?.status === 'pending' ? blockReason(c, cycle.attr) : null,
          history,
        };
      });
    },
  };
  return training;
}

export type TrainingService = ReturnType<typeof createTraining>;
