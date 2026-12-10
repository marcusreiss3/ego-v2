// XP de personagem: toda entrada passa por aqui e fica no xp_ledger com uma chave única (`ref`).
// Rodar o mesmo pagamento de novo (reinício, clique duplo, evento repetido) não paga duas vezes.

import { levelFromXp } from '@ego/content';
import { autoLoadout, autoSpend, syncDerived, type CharacterRow } from '../character';
import type { Ctx } from './ctx';

export type XpSource = 'rp' | 'missao' | 'admin' | 'evento' | 'tutorial' | 'passe' | 'legado';

export interface XpAward {
  applied: boolean;
  delta: number;
  before: { level: number; xpTotal: number };
  after: { level: number; xpTotal: number };
  levelsUp: number;
  character: CharacterRow | null;
}

export interface LedgerRow {
  id: number;
  kind: 'char' | 'mastery';
  lineage: string | null;
  delta: number;
  raw: number;
  balance: number;
  source: string;
  ref: string;
  reason: string;
  data: string | null;
  createdAt: number;
}

export function createXp(ctx: Ctx, hooks: { onLevelChange: (discordId: string, before: number, after: number) => void }) {
  const { db } = ctx;
  const insLedger = db.prepare(
    'INSERT INTO xp_ledger (discord_id, kind, lineage, delta, raw, balance, source, ref, reason, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const hasRef = db.prepare('SELECT 1 FROM xp_ledger WHERE kind = ? AND ref = ?');

  const xp = {
    /** O pagamento com essa chave já foi feito? */
    paid(kind: 'char' | 'mastery', ref: string): boolean {
      return !!hasRef.get(kind, ref);
    },

    ledgerInsert(discordId: string, kind: 'char' | 'mastery', lineage: string | null, delta: number, raw: number, balance: number, source: string, ref: string, reason: string, data?: unknown) {
      insLedger.run(discordId, kind, lineage, delta, raw, balance, source, ref, reason, data === undefined ? null : JSON.stringify(data), ctx.now());
    },

    /**
     * Soma (ou tira) XP de personagem. Idempotente pela `ref`. Sobe/desce o nível pelo acumulado, libera pontos,
     * gasta no automático, atualiza técnicas e avisa o resto do sistema (ponto de treino pendente, aviso de nível).
     */
    award(discordId: string, amount: number, source: XpSource, ref: string, reason: string, data?: unknown): XpAward {
      return ctx.tx(() => {
        const c = ctx.getChar(discordId);
        const none = { level: c?.level ?? 0, xpTotal: c?.xpTotal ?? 0 };
        if (!c || xp.paid('char', ref)) return { applied: false, delta: 0, before: none, after: none, levelsUp: 0, character: c };
        const before = { level: c.level, xpTotal: c.xpTotal };
        const delta = Math.max(-c.xpTotal, Math.trunc(amount));
        c.xpTotal += delta;
        syncDerived(c);
        if (c.level !== before.level) {
          if (c.autoAttrs) autoSpend(c);
          autoLoadout(c);
        }
        ctx.saveChar(c);
        xp.ledgerInsert(discordId, 'char', null, delta, Math.trunc(amount), c.xpTotal, source, ref, reason, data);
        const after = { level: c.level, xpTotal: c.xpTotal };
        if (after.level !== before.level) {
          if (after.level > before.level) ctx.notify(discordId, 'nivel', { level: after.level, from: before.level });
          hooks.onLevelChange(discordId, before.level, after.level);
        }
        return { applied: true, delta, before, after, levelsUp: after.level - before.level, character: ctx.getChar(discordId) };
      });
    },

    info(c: CharacterRow) {
      return levelFromXp(c.xpTotal);
    },

    /** Histórico do xp_ledger (mais recente primeiro). */
    history(discordId: string, opts: { kind?: 'char' | 'mastery'; limit?: number } = {}): LedgerRow[] {
      const limit = Math.max(1, Math.min(200, opts.limit ?? 20));
      const sql = `SELECT id, kind, lineage, delta, raw, balance, source, ref, reason, data, created_at AS createdAt FROM xp_ledger WHERE discord_id = ?${opts.kind ? ' AND kind = ?' : ''} ORDER BY id DESC LIMIT ?`;
      const args: (string | number)[] = opts.kind ? [discordId, opts.kind, limit] : [discordId, limit];
      return db.prepare(sql).all(...args) as unknown as LedgerRow[];
    },

    /** XP de personagem somado por fonte num intervalo (para a staff revisar pagamentos). */
    totalsBySource(discordId: string, since = 0): { source: string; xp: number; count: number }[] {
      return db
        .prepare("SELECT source, SUM(delta) AS xp, COUNT(*) AS count FROM xp_ledger WHERE discord_id = ? AND kind = 'char' AND created_at >= ? GROUP BY source ORDER BY xp DESC")
        .all(discordId, since) as unknown as { source: string; xp: number; count: number }[];
    },
  };
  return xp;
}

export type XpService = ReturnType<typeof createXp>;
