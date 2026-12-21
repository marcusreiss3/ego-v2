// Maestria de linhagem: XP das partidas e treinos da Activity, guardado pelo id da linhagem.
// Um único ponto de pagamento aplica a regra C (contador de atividades compartilhado + tetos diários), seja qual
// for a origem. A linhagem é a que estava como principal no INÍCIO da atividade (quem chama informa).

import { getLineage, masteryFromXp, masteryGain, masteryRewardsUpTo, MASTERY_REWARDS, MAX_RESONANCE, RESONANCE_MASTERY_STEP, type MasteryDay, type MasteryGain } from '@ego/content';
import { dayKey } from '../time';
import type { Ctx } from './ctx';
import type { XpService } from './xp';

export interface MasteryAward extends MasteryGain {
  applied: boolean;
  raw: number;
  lineage: string;
  before: { level: number; xp: number };
  after: { level: number; into: number; need: number; xpTotal: number };
  levelsUp: number;
  /** Recompensas de marco liberadas agora. */
  rewards: string[];
}

/** Coluna nova: quando os materiais do marco foram pagos (vazio = marco de antes dos materiais, pago no lançamento). */
export const MASTERY_COLUMNS: [string, string, string][] = [['mastery_reward', 'paid_at', 'ALTER TABLE mastery_reward ADD COLUMN paid_at INTEGER']];

export function createMastery(ctx: Ctx, xp: XpService) {
  const { db } = ctx;
  const getXp = db.prepare('SELECT xp FROM lineage_mastery WHERE discord_id = ? AND lineage = ?');
  const upsertXp = db.prepare(
    'INSERT INTO lineage_mastery (discord_id, lineage, xp, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(discord_id, lineage) DO UPDATE SET xp = excluded.xp, updated_at = excluded.updated_at',
  );
  const getDay = db.prepare('SELECT activities, drills, xp, drill_xp AS drillXp FROM mastery_daily WHERE discord_id = ? AND day = ?');
  const upsertDay = db.prepare(
    'INSERT INTO mastery_daily (discord_id, day, activities, drills, xp, drill_xp) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(discord_id, day) DO UPDATE SET activities = excluded.activities, drills = excluded.drills, xp = excluded.xp, drill_xp = excluded.drill_xp',
  );
  const insReward = db.prepare('INSERT OR IGNORE INTO mastery_reward (discord_id, lineage, reward_id, unlocked_at, paid_at) VALUES (?, ?, ?, ?, ?)');

  const payMaterials = (discordId: string, r: (typeof MASTERY_REWARDS)[number], lineage: string) =>
    ctx.grantGoods(discordId, { materials: r.materials }, `marco de maestria ${lineage} ${r.level}`);

  const mastery = {
    xpOf(discordId: string, lineage: string): number {
      return (getXp.get(discordId, lineage) as { xp: number } | undefined)?.xp ?? 0;
    },

    today(discordId: string, now = ctx.now()): MasteryDay {
      return (getDay.get(discordId, dayKey(now)) as unknown as MasteryDay | undefined) ?? { activities: 0, drills: 0, xp: 0, drillXp: 0 };
    },

    /**
     * Paga a maestria de uma atividade (partida ou treino). Idempotente pela `ref`.
     * `raw` é o XP do motor (matchXp / drillReward); o ganho real sai da regra C.
     */
    award(discordId: string, lineage: string, raw: number, kind: 'match' | 'drill', ref: string, reason: string): MasteryAward {
      return ctx.tx(() => {
        const beforeXp = mastery.xpOf(discordId, lineage);
        const beforeLv = masteryFromXp(beforeXp);
        const base: MasteryAward = { applied: false, raw, lineage, gain: 0, mult: 0, activity: 0, capped: 0, before: { level: beforeLv.level, xp: beforeXp }, after: beforeLv, levelsUp: 0, rewards: [] };
        const char = ctx.getChar(discordId);
        if (!getLineage(lineage) || !char || xp.paid('mastery', ref)) return base;
        // Ressonância da linhagem: +5% por nível (os tetos do dia continuam os mesmos)
        const resonance = Math.max(0, Math.min(MAX_RESONANCE, (char.owned[lineage] ?? 1) - 1));
        const now = ctx.now();
        const day = dayKey(now);
        const d = mastery.today(discordId, now);
        const g = masteryGain(Math.round(raw * (1 + RESONANCE_MASTERY_STEP * resonance)), d, kind);
        upsertDay.run(discordId, day, d.activities + 1, d.drills + (kind === 'drill' ? 1 : 0), d.xp + g.gain, d.drillXp + (kind === 'drill' ? g.gain : 0));
        const total = beforeXp + g.gain;
        upsertXp.run(discordId, lineage, total, now);
        xp.ledgerInsert(discordId, 'mastery', lineage, g.gain, raw, total, kind === 'match' ? 'partida' : 'treino', ref, reason, { mult: g.mult, activity: g.activity, capped: g.capped, ...(resonance ? { resonance } : {}) });
        const after = masteryFromXp(total);
        const rewards: string[] = [];
        for (const r of masteryRewardsUpTo(after.level)) {
          if (!insReward.run(discordId, lineage, r.id, now, now).changes) continue;
          rewards.push(r.id);
          payMaterials(discordId, r, lineage);
        }
        if (after.level > beforeLv.level) ctx.notify(discordId, 'maestria', { lineage, level: after.level, rewards });
        return { ...base, ...g, applied: true, after, levelsUp: after.level - beforeLv.level, rewards };
      });
    },

    /** Maestria de todas as linhagens que o jogador já jogou (e as equipadas, mesmo sem XP). */
    list(discordId: string, include: string[] = []): { lineage: string; xp: number; level: number; into: number; need: number; rewards: string[] }[] {
      const rows = db.prepare('SELECT lineage, xp FROM lineage_mastery WHERE discord_id = ?').all(discordId) as { lineage: string; xp: number }[];
      const map = new Map(rows.map((r) => [r.lineage, r.xp]));
      for (const id of include) if (!map.has(id)) map.set(id, 0);
      const rewards = db.prepare('SELECT lineage, reward_id AS id FROM mastery_reward WHERE discord_id = ?').all(discordId) as { lineage: string; id: string }[];
      return [...map.entries()].map(([lineage, x]) => {
        const lv = masteryFromXp(x);
        return { lineage, xp: x, level: lv.level, into: lv.into, need: lv.need, rewards: rewards.filter((r) => r.lineage === lineage).map((r) => r.id) };
      });
    },

    /** Paga os materiais dos marcos liberados antes de eles terem recompensa. Devolve quantos pagou. */
    payOldRewards(): number {
      return ctx.tx(() => {
        const rows = db.prepare('SELECT discord_id AS uid, lineage, reward_id AS id FROM mastery_reward WHERE paid_at IS NULL').all() as { uid: string; lineage: string; id: string }[];
        const mark = db.prepare('UPDATE mastery_reward SET paid_at = ? WHERE discord_id = ? AND lineage = ? AND reward_id = ?');
        let n = 0;
        for (const r of rows) {
          const def = MASTERY_REWARDS.find((x) => x.id === r.id);
          const c = ctx.getChar(r.uid);
          if (!def || !c || c.testMode) continue;
          payMaterials(r.uid, def, r.lineage);
          mark.run(ctx.now(), r.uid, r.lineage, r.id);
          n++;
        }
        return n;
      });
    },
  };
  return mastery;
}

export type MasteryService = ReturnType<typeof createMastery>;
