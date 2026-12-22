// Vendas de Ego Shards vistas pelos sócios: o que falta avisar na DM, quem já recebeu e o fechamento da semana.
// A entrega é anotada por pessoa: a DM que falha fica pendente só para quem falhou (apps/bot/src/pagamentos.ts).

import type { DatabaseSync } from 'node:sqlite';
import type { FirstPurchaseExtra } from '@ego/content';

export const SALES_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS payment_notice (
     kind TEXT NOT NULL,
     ref TEXT NOT NULL,
     discord_id TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (kind, ref, discord_id)
   )`,
];

/** venda e estorno vão para os sócios; comprador é o aviso de quem pagou; semana é o fechamento. */
export type NoticeKind = 'venda' | 'estorno' | 'comprador' | 'semana';

export interface Sale {
  id: string;
  discordId: string;
  packName: string;
  shards: number;
  amountCents: number;
  /** O que caiu na conta do Mercado Pago, depois da taxa (null = ele não informou). */
  netCents: number | null;
  method: string;
  providerRef: string | null;
  status: string;
  creditedAt: number;
  /** Moedas e baú da primeira compra; `delivered` false = esperando a ficha. */
  firstExtra: (FirstPurchaseExtra & { delivered: boolean }) | null;
}

export interface SalesWeek {
  count: number;
  gross: number;
  /** Líquido; venda sem o líquido informado entra pelo bruto. */
  net: number;
  withoutNet: number;
  refunds: number;
  refunded: number;
}

export interface SalesStore {
  /** Vendas (ou estornos) que esta pessoa ainda não recebeu, da mais antiga para a mais nova. */
  pending(kind: 'venda' | 'estorno', discordId: string, limit?: number): Sale[];
  /** Compras creditadas cujo comprador ainda não foi avisado. */
  buyersToNotify(limit?: number): Sale[];
  delivered(kind: NoticeKind, ref: string, discordId: string): boolean;
  markDelivered(kind: NoticeKind, ref: string, discordId: string): void;
  week(from: number, to: number): SalesWeek;
  /** Pedidos ainda sem pagamento com link aberto, para conferir na API se o aviso do provedor se perdeu. */
  open(since: number): { id: string; createdAt: number }[];
  /** Fecha os pedidos sem pagamento criados antes de `before`. */
  expire(before: number): number;
}

type Row = {
  id: string; discord_id: string; pack_name: string; shards_base: number; shards_bonus: number; first_bonus: number; amount_cents: number;
  net_cents: number | null; method: string; provider_ref: string | null; status: string; credited_at: number;
  first_extra?: string | null; first_extra_at?: number | null;
};
const toSale = (r: Row): Sale => ({
  id: r.id,
  discordId: r.discord_id,
  packName: r.pack_name,
  shards: r.shards_base + r.shards_bonus + r.first_bonus,
  amountCents: r.amount_cents,
  netCents: r.net_cents,
  method: r.method,
  providerRef: r.provider_ref,
  status: r.status,
  creditedAt: r.credited_at,
  firstExtra: r.first_extra ? { ...(JSON.parse(r.first_extra) as FirstPurchaseExtra), delivered: r.first_extra_at != null } : null,
});

export function createSalesStore(db: DatabaseSync, now: () => number): SalesStore {
  const pendingSql = (status: string) =>
    `SELECT * FROM payment_order WHERE credited_at IS NOT NULL AND status ${status}
     AND id NOT IN (SELECT ref FROM payment_notice WHERE kind = ? AND discord_id = ?) ORDER BY credited_at LIMIT ?`;
  const sales = db.prepare(pendingSql("IN ('aprovado', 'estornado')"));
  const refunds = db.prepare(pendingSql("= 'estornado'"));
  return {
    pending: (kind, uid, limit = 20) => ((kind === 'venda' ? sales : refunds).all(kind, uid, limit) as Row[]).map(toSale),
    buyersToNotify: (limit = 20) =>
      (db.prepare("SELECT * FROM payment_order WHERE status = 'aprovado' AND id NOT IN (SELECT ref FROM payment_notice WHERE kind = 'comprador') ORDER BY credited_at LIMIT ?").all(limit) as Row[]).map(toSale),
    delivered: (kind, ref, uid) => !!db.prepare('SELECT 1 FROM payment_notice WHERE kind = ? AND ref = ? AND discord_id = ?').get(kind, ref, uid),
    markDelivered: (kind, ref, uid) => void db.prepare('INSERT OR IGNORE INTO payment_notice (kind, ref, discord_id, created_at) VALUES (?, ?, ?, ?)').run(kind, ref, uid, now()),
    week(from, to) {
      const rows = db.prepare("SELECT status, amount_cents, net_cents FROM payment_order WHERE credited_at >= ? AND credited_at < ? AND status IN ('aprovado', 'estornado')").all(from, to) as Pick<Row, 'status' | 'amount_cents' | 'net_cents'>[];
      const ok = rows.filter((r) => r.status === 'aprovado');
      const back = rows.filter((r) => r.status === 'estornado');
      const sum = (rs: typeof rows, f: (r: (typeof rows)[number]) => number) => rs.reduce((t, r) => t + f(r), 0);
      return {
        count: ok.length,
        gross: sum(ok, (r) => r.amount_cents),
        net: sum(ok, (r) => r.net_cents ?? r.amount_cents),
        withoutNet: ok.filter((r) => r.net_cents == null).length,
        refunds: back.length,
        refunded: sum(back, (r) => r.amount_cents),
      };
    },
    open: (since) => (db.prepare("SELECT id, created_at FROM payment_order WHERE status = 'pendente' AND checkout_url IS NOT NULL AND created_at >= ? ORDER BY created_at DESC LIMIT 200").all(since) as { id: string; created_at: number }[]).map((r) => ({ id: r.id, createdAt: r.created_at })),
    expire: (before) => Number(db.prepare("UPDATE payment_order SET status = 'expirado', updated_at = ? WHERE status = 'pendente' AND credited_at IS NULL AND created_at < ?").run(now(), before).changes),
  };
}
