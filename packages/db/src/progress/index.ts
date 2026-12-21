// Serviço de progressão: junta XP de personagem, maestria, missões, treinamento especializado, RP e builds.
// É a única porta para recompensas — o bot, a Activity e o site chamam daqui (nunca calculam XP sozinhos).

import { randomUUID } from 'node:crypto';
import { countsAsHard, countsAsHighDrill, DRILL_DEFS, levelFromXp, LEVEL_UNLOCKS, MASTERY_REWARDS, type AttrKey, type BotDifficulty, type DrillId } from '@ego/content';
import { attrBreakdown, sumAttrs, type CharacterRow } from '../character';
import { createBuilds } from './builds';
import type { Ctx } from './ctx';
import { createMastery, type MasteryAward } from './mastery';
import { createMissions, type MissionRow } from './missions';
import { createRp, type ChannelKind } from './rp';
import { createTraining } from './training';
import { createXp } from './xp';

export interface MatchInput {
  /** Chave única da partida (sala + semente): a mesma partida nunca paga duas vezes. */
  matchRef: string;
  discordId: string;
  /** Linhagem principal no INÍCIO da partida. */
  lineage: string;
  /** XP do motor (matchXp). */
  raw: number;
  result: 'win' | 'draw' | 'loss';
  vsBots: boolean;
  difficulty: BotDifficulty;
  /** Partida oficial de evento: não conta para as missões de Campo (conta para a Competitiva). */
  official?: boolean;
  stats: { goals: number; assists: number; passesOk: number; dribblesOk: number; tacklesOk: number; interceptions: number; saves: number };
}

export interface DrillInput {
  drillRef: string;
  discordId: string;
  /** Linhagem principal no INÍCIO do treino. */
  lineage: string;
  drill: DrillId;
  level: 1 | 2 | 3;
  /** XP do motor (drillReward). */
  raw: number;
}

export interface ActivityOutcome {
  mastery: MasteryAward;
  missions: MissionRow[];
  trainingCounted?: boolean;
}

export function createProgress(ctx: Ctx) {
  // o XP chama o treinamento ao mudar de nível (ponto pendente); o treinamento nasce depois
  let onLevel: (uid: string) => void = () => {};
  const xp = createXp(ctx, { onLevelChange: (uid) => onLevel(uid) });
  const mastery = createMastery(ctx, xp);
  const missions = createMissions(ctx, xp);
  const training = createTraining(ctx);
  onLevel = (uid) => training.settle(uid);
  const rp = createRp(ctx, { xp, missions, training });
  const builds = createBuilds(ctx);
  const { db } = ctx;

  const audit = (staffId: string, action: string, target: string | null, data: unknown) =>
    db.prepare('INSERT INTO admin_audit (staff_id, action, target, data, created_at) VALUES (?, ?, ?, ?, ?)').run(staffId, action, target, JSON.stringify(data ?? {}), ctx.now());

  const progress = {
    xp,
    mastery,
    missions,
    training,
    rp,
    builds,

    /** Fim de partida da Activity: maestria (linhagem do início) + missões (menos as de Campo em partida oficial). */
    recordMatch(m: MatchInput): ActivityOutcome {
      return ctx.tx(() => {
        const ref = `partida:${m.matchRef}:${m.discordId}`;
        const ms = mastery.award(m.discordId, m.lineage, m.raw, 'match', ref, `partida ${m.vsBots ? `bots ${m.difficulty}` : 'entre jogadores'}`);
        const win = m.result === 'win' ? 1 : 0;
        const area = ctx.getChar(m.discordId)?.area ?? 'regional';
        const hard = m.vsBots && win && countsAsHard(m.difficulty, area) ? 1 : 0;
        const s = m.stats;
        const stats = m.official
          ? { competitive: 1 }
          : {
              matches: 1,
              wins: win,
              hardWins: hard,
              competitive: hard,
              goals: s.goals,
              assists: s.assists,
              passes: s.passesOk,
              dribbles: s.dribblesOk,
              tackles: s.tacklesOk,
              saves: s.saves,
              actions: s.passesOk + s.dribblesOk + s.tacklesOk + s.interceptions + s.saves,
            };
        const done = missions.applyEvent(m.discordId, ref, m.official ? 'partida-oficial' : 'partida', stats);
        return { mastery: ms, missions: done };
      });
    },

    /** Fim de treino focado: maestria (com a regra de treino) + missão Treinamento + sessão do ciclo. Sem XP de personagem. */
    recordDrill(d: DrillInput): ActivityOutcome {
      return ctx.tx(() => {
        const ref = `treino:${d.drillRef}:${d.discordId}`;
        const ms = mastery.award(d.discordId, d.lineage, d.raw, 'drill', ref, `treino ${d.drill} ${d.level}`);
        const area = ctx.getChar(d.discordId)?.area ?? 'regional';
        const done = missions.applyEvent(d.discordId, ref, 'treino', { trainings: 1, trainingsL2: countsAsHighDrill(d.level, area) ? 1 : 0 });
        const t = training.recordSession(d.discordId, { source: 'activity', ref, attr: DRILL_DEFS[d.drill].attr });
        return { mastery: ms, missions: done, trainingCounted: t.counted };
      });
    },

    /** Participação em evento oficial (missão Competitiva). Sem sistema de eventos ainda: a staff registra. */
    recordOfficialEvent(discordId: string, eventId: string, staffId: string): MissionRow[] {
      return ctx.tx(() => {
        audit(staffId, 'evento', discordId, { eventId });
        return missions.applyEvent(discordId, `evento:${eventId}`, 'evento', { competitive: 1 });
      });
    },

    chooseFocus(discordId: string, attr: AttrKey) {
      return training.chooseFocus(discordId, attr);
    },

    // ---------- staff (tudo vai para o admin_audit) ----------

    audit,

    adminXp(staffId: string, discordId: string, amount: number, reason: string) {
      return ctx.tx(() => {
        const ref = `admin:${randomUUID()}`;
        const r = xp.award(discordId, amount, 'admin', ref, `staff: ${reason}`, { staffId });
        audit(staffId, 'xp', discordId, { amount, reason, applied: r.delta, ref });
        return r;
      });
    },

    adminMissionAdjust(staffId: string, discordId: string, missionId: string, value: number) {
      return ctx.tx(() => {
        const r = missions.adjust(discordId, missionId, value);
        audit(staffId, 'missao-ajustar', discordId, { missionId, value, ok: r.ok });
        return r;
      });
    },

    adminMissionReset(staffId: string, discordId: string, missionId: string) {
      return ctx.tx(() => {
        const r = missions.reset(discordId, missionId);
        audit(staffId, 'missao-reiniciar', discordId, { missionId, ok: r.ok, wasPaid: r.ok ? r.wasPaid : undefined });
        return r;
      });
    },

    adminChannel(staffId: string, channelId: string, kind: ChannelKind | null) {
      ctx.tx(() => {
        rp.setChannel(channelId, kind, staffId);
        audit(staffId, 'canal', channelId, { kind });
      });
    },

    auditLog(limit = 20, target?: string) {
      const sql = `SELECT id, staff_id AS staffId, action, target, data, created_at AS createdAt FROM admin_audit${target ? ' WHERE target = ?' : ''} ORDER BY id DESC LIMIT ?`;
      return db.prepare(sql).all(...(target ? [target, limit] : [limit])) as { id: number; staffId: string; action: string; target: string | null; data: string; createdAt: number }[];
    },

    // ---------- avisos (o bot entrega) ----------

    pendingNotifications(limit = 20) {
      return db.prepare('SELECT id, discord_id AS discordId, kind, data, created_at AS createdAt FROM notification WHERE delivered_at IS NULL ORDER BY id LIMIT ?').all(limit) as {
        id: number;
        discordId: string;
        kind: string;
        data: string;
        createdAt: number;
      }[];
    },
    markDelivered(id: number) {
      db.prepare('UPDATE notification SET delivered_at = ? WHERE id = ?').run(ctx.now(), id);
    },

    // ---------- leitura completa (perfil, site) ----------

    /** Tudo da progressão do jogador, pronto para o /perfil e para o site (o site só lê; quem calcula é aqui). */
    snapshot(discordId: string) {
      const c = ctx.getChar(discordId);
      if (!c) return null;
      return snapshotOf(c);
    },
  };

  function snapshotOf(c: CharacterRow) {
    const lv = levelFromXp(c.xpTotal);
    const breakdown = attrBreakdown(c);
    const mast = mastery.list(c.discordId, c.lineages);
    return {
      level: lv.level,
      xp: { into: lv.into, need: lv.need, total: lv.xpTotal },
      prestige: lv.prestige,
      unlocks: LEVEL_UNLOCKS.map((u) => ({ ...u, unlocked: lv.level >= u.level })),
      attrs: {
        free: c.freePoints,
        spent: sumAttrs(c.spent),
        trained: sumAttrs(c.trained),
        stored: Object.values(breakdown).reduce((s, b) => s + b.stored, 0),
        byAttr: breakdown,
      },
      lineages: c.lineages.map((id, slot) => ({ slot, id, mastery: mast.find((m) => m.lineage === id)! })),
      mastery: mast,
      masteryToday: mastery.today(c.discordId),
      masteryRewards: MASTERY_REWARDS,
      training: training.view(c.discordId),
      missions: missions.view(c.discordId),
      rpGoal: rp.dailyGoal(c.discordId),
      builds: { slots: builds.slotsAt(c.level), active: c.builds.active, saved: c.builds.slots.map((b) => (b ? { lineages: b.lineages, savedAt: b.savedAt } : null)), lastSwapDay: c.builds.lastSwapDay },
      history: xp.history(c.discordId, { limit: 20 }),
    };
  }

  return progress;
}

export type ProgressService = ReturnType<typeof createProgress>;
export type ProgressSnapshot = NonNullable<ReturnType<ProgressService['snapshot']>>;
export type { MissionRow, MissionView } from './missions';
export type { TrainingView, CycleRow } from './training';
export type { LedgerRow, XpAward } from './xp';
export type { MasteryAward } from './mastery';
export type { RpMessage, RpResult, ChannelKind } from './rp';
export { cleanText, textProblem, signature, similarity } from './rp';
export { PROGRESS_MIGRATIONS } from './ctx';
