// Loja de Ego Shards: visuais comprados e equipados, configuração da loja e pedidos de compra de saldo.
//
// - Tudo por CONTA do Discord: nada aqui é apagado ao resetar/recriar a ficha (deleteCharacter não toca).
// - Compra de visual = uma transação: confere preço e saldo, lança o débito no currency_ledger e grava o item.
//   A chave (discord_id, cosmetic_id) impede item duplicado; BEGIN IMMEDIATE impede bot e site gastarem o mesmo
//   saldo ao mesmo tempo. Se qualquer passo falha, nada é cobrado.
// - Pedido de saldo (dinheiro real): o crédito só sai quando o provedor confirma. Cada aviso do provedor fica em
//   payment_event (provedor + id do aviso) e o pedido só é creditado uma vez (UPDATE ... WHERE credited_at IS NULL):
//   o mesmo aviso repetido, ou dois avisos diferentes do mesmo pagamento, não duplicam saldo.

import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  COSMETICS,
  COSMETIC_KINDS,
  PREMIUM_DEFAULT,
  PREMIUM_LIMITS,
  SHARD_SOURCES,
  getCosmetic,
  packTotal,
  type CosmeticDef,
  type CosmeticKind,
  type OrderStatus,
  type PaymentMethod,
  type PremiumConfig,
  type ShardPack,
  type ShardSourceId,
} from '@ego/content';

export const PREMIUM_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS cosmetic_owned (
     discord_id TEXT NOT NULL,
     cosmetic_id TEXT NOT NULL,
     source TEXT NOT NULL,
     price INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, cosmetic_id)
   )`,
  `CREATE TABLE IF NOT EXISTS cosmetic_equipped (
     discord_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     cosmetic_id TEXT NOT NULL,
     PRIMARY KEY (discord_id, kind)
   )`,
  `CREATE TABLE IF NOT EXISTS payment_order (
     id TEXT PRIMARY KEY,
     discord_id TEXT NOT NULL,
     pack_id TEXT NOT NULL,
     pack_name TEXT NOT NULL,
     shards_base INTEGER NOT NULL,
     shards_bonus INTEGER NOT NULL,
     first_bonus INTEGER NOT NULL DEFAULT 0,
     amount_cents INTEGER NOT NULL,
     method TEXT NOT NULL,
     provider TEXT NOT NULL,
     provider_ref TEXT,
     status TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     credited_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS payment_order_discord ON payment_order(discord_id)`,
  `CREATE TABLE IF NOT EXISTS payment_event (
     provider TEXT NOT NULL,
     event_id TEXT NOT NULL,
     order_id TEXT NOT NULL,
     status TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (provider, event_id)
   )`,
];

export interface CatalogEntry {
  def: CosmeticDef;
  /** Preço em Ego Shards (null = a definir). */
  price: number | null;
  /** À venda agora (preço definido, venda ligada, visual pronto). */
  onSale: boolean;
  owned: boolean;
  equipped: boolean;
}

export interface PaymentOrder {
  id: string;
  packId: string;
  packName: string;
  base: number;
  bonus: number;
  firstBonus: number;
  amountCents: number;
  method: PaymentMethod;
  status: OrderStatus;
  createdAt: number;
  updatedAt: number;
  creditedAt: number | null;
}

export interface PremiumView {
  balance: number;
  history: { delta: number; balance: number; reason: string; createdAt: number }[];
  catalog: CatalogEntry[];
  equipped: Partial<Record<CosmeticKind, string>>;
  /** Pacotes ligados (com preço definido). */
  packs: ShardPack[];
  firstPurchase: { enabled: boolean; percent: number; used: boolean };
  /** Fontes ativas (e as que ainda estão em definição). */
  sources: { id: ShardSourceId; active: boolean; amount?: number }[];
  payments: { enabled: boolean; methods: PaymentMethod[] };
  orders: PaymentOrder[];
}

export type PremiumResult<T = object> = ({ ok: true; balance: number } & T) | { ok: false; error: string };

export interface PaymentUpdate {
  /** Provedor ('mercadopago'). */
  provider: string;
  /** Id único do aviso (o mesmo aviso pode chegar mais de uma vez). */
  eventId: string;
  orderId: string;
  status: Exclude<OrderStatus, 'divergente'>;
  /** Valor confirmado pelo provedor, em centavos (confere com o pedido). */
  amountCents?: number;
  /** Id do pagamento no provedor. */
  providerRef?: string;
}

export interface PremiumStore {
  config(): PremiumConfig;
  /** [Staff] Preço e venda de um item. Só põe à venda item com visual pronto e preço maior que zero. */
  setItem(id: string, change: { price?: number | null; enabled?: boolean }): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  /** [Staff] Cria ou altera um pacote de apoio. */
  setPack(pack: Partial<ShardPack> & { id: string }): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  removePack(id: string): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  setSource(id: ShardSourceId, on: boolean): PremiumConfig;
  setFirstPurchase(enabled: boolean, percent?: number): PremiumConfig;
  /** [Staff] Liga a compra de saldo. Recusado enquanto a integração com o provedor não estiver pronta. */
  setPayments(enabled: boolean): { ok: true; config: PremiumConfig } | { ok: false; error: string };

  view(discordId: string, historyLimit?: number): PremiumView;
  catalog(discordId: string): CatalogEntry[];
  /** Compra um visual com Ego Shards: desconta e entrega na mesma transação. */
  buy(discordId: string, cosmeticId: string): PremiumResult<{ item: CosmeticDef; equipped: boolean }>;
  equip(discordId: string, cosmeticId: string): PremiumResult<{ item: CosmeticDef }>;
  unequip(discordId: string, kind: CosmeticKind): PremiumResult;
  equipped(discordId: string): Partial<Record<CosmeticKind, string>>;
  owned(discordId: string): { id: string; source: string; createdAt: number }[];
  /** [Staff/modo teste] Dá um visual sem cobrar. */
  grant(discordId: string, cosmeticId: string, source: string): { ok: true; added: boolean } | { ok: false; error: string };
  /** [Modo teste] Tira os visuais que não estão em `keep` (e desequipa). */
  removeExcept(discordId: string, keep: string[]): void;

  /** Cria um pedido de compra de saldo (pendente). Recusado com a compra de saldo desligada. */
  createOrder(discordId: string, packId: string, method: PaymentMethod, provider?: string): { ok: true; order: PaymentOrder } | { ok: false; error: string };
  /** Aplica um aviso do provedor. Idempotente: o mesmo aviso ou o mesmo pagamento nunca credita duas vezes. */
  applyPayment(u: PaymentUpdate): { ok: true; order: PaymentOrder; credited: number; duplicate: boolean } | { ok: false; error: string };
  orders(discordId: string, limit?: number): PaymentOrder[];
  order(id: string): (PaymentOrder & { discordId: string }) | null;
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  balance(discordId: string): number;
  /** Lança no currency_ledger (shards). Chamar dentro de transação; o saldo já foi conferido. */
  ledger(discordId: string, delta: number, balance: number, reason: string): void;
  history(discordId: string, limit: number): PremiumView['history'];
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  /** Shards da recompensa do tutorial (fonte ativa se > 0). */
  tutorialShards(): number;
  /** A integração com o provedor de pagamento está pronta (variáveis de ambiente/credenciais)? */
  paymentsReady(): boolean;
}

const CONFIG_KEY = 'premium.config';
const KINDS = new Set<string>(COSMETIC_KINDS.map((k) => k.id));
const SOURCE_IDS = new Set<string>(SHARD_SOURCES.map((s) => s.id));
const METHODS: PaymentMethod[] = ['pix', 'cartao'];
const FINAL: OrderStatus[] = ['aprovado', 'recusado', 'cancelado', 'expirado', 'divergente'];

const int = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : null);

/** Lê a configuração guardada, completa com o padrão e descarta o que não vale (item que não existe etc.). */
function sanitize(raw: unknown): PremiumConfig {
  const r = (raw ?? {}) as Partial<PremiumConfig>;
  const items: PremiumConfig['items'] = {};
  for (const [id, v] of Object.entries(r.items ?? {})) {
    const def = getCosmetic(id);
    if (!def) continue;
    const price = v?.price == null ? null : int(v.price, 1, PREMIUM_LIMITS.itemPrice);
    items[id] = { price, enabled: !!v?.enabled && price !== null && def.live };
  }
  const packs: ShardPack[] = [];
  for (const p of r.packs ?? []) {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9-]{1,30}$/.test(p.id) || packs.some((x) => x.id === p.id)) continue;
    const base = int(p.base, 0, PREMIUM_LIMITS.packShards) ?? 0;
    const priceCents = int(p.priceCents, 0, PREMIUM_LIMITS.packPriceCents) ?? 0;
    packs.push({
      id: p.id,
      name: String(p.name ?? p.id).slice(0, 40),
      base,
      bonus: int(p.bonus, 0, PREMIUM_LIMITS.packShards) ?? 0,
      priceCents,
      enabled: !!p.enabled && base > 0 && priceCents > 0,
    });
  }
  const sources: PremiumConfig['sources'] = {};
  for (const [id, on] of Object.entries(r.sources ?? {})) if (SOURCE_IDS.has(id)) sources[id as ShardSourceId] = !!on;
  const percent = int(r.firstPurchase?.percent, 0, PREMIUM_LIMITS.firstPurchasePercent) ?? 0;
  const methods = (r.payments?.methods ?? PREMIUM_DEFAULT.payments.methods).filter((m): m is PaymentMethod => METHODS.includes(m as PaymentMethod));
  return {
    items,
    packs: packs.slice(0, PREMIUM_LIMITS.packs),
    firstPurchase: { enabled: !!r.firstPurchase?.enabled && percent > 0, percent },
    sources,
    payments: { enabled: !!r.payments?.enabled, methods: methods.length ? methods : [...PREMIUM_DEFAULT.payments.methods] },
  };
}

type OrderRow = {
  id: string;
  discord_id: string;
  pack_id: string;
  pack_name: string;
  shards_base: number;
  shards_bonus: number;
  first_bonus: number;
  amount_cents: number;
  method: string;
  status: string;
  created_at: number;
  updated_at: number;
  credited_at: number | null;
};

const toOrder = (r: OrderRow): PaymentOrder => ({
  id: r.id,
  packId: r.pack_id,
  packName: r.pack_name,
  base: r.shards_base,
  bonus: r.shards_bonus,
  firstBonus: r.first_bonus,
  amountCents: r.amount_cents,
  method: r.method as PaymentMethod,
  status: r.status as OrderStatus,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  creditedAt: r.credited_at,
});

export function createPremiumStore(d: Deps): PremiumStore {
  const { db } = d;
  const ownedStmt = db.prepare('SELECT cosmetic_id AS id, source, created_at AS createdAt FROM cosmetic_owned WHERE discord_id = ? ORDER BY created_at');
  const hasStmt = db.prepare('SELECT 1 FROM cosmetic_owned WHERE discord_id = ? AND cosmetic_id = ?');
  const insOwned = db.prepare('INSERT OR IGNORE INTO cosmetic_owned (discord_id, cosmetic_id, source, price, created_at) VALUES (?, ?, ?, ?, ?)');
  const eqStmt = db.prepare('SELECT kind, cosmetic_id AS id FROM cosmetic_equipped WHERE discord_id = ?');
  const setEq = db.prepare('INSERT INTO cosmetic_equipped (discord_id, kind, cosmetic_id) VALUES (?, ?, ?) ON CONFLICT(discord_id, kind) DO UPDATE SET cosmetic_id = excluded.cosmetic_id');
  const delEq = db.prepare('DELETE FROM cosmetic_equipped WHERE discord_id = ? AND kind = ?');
  const orderStmt = db.prepare('SELECT * FROM payment_order WHERE id = ?');
  const ordersStmt = db.prepare('SELECT * FROM payment_order WHERE discord_id = ? ORDER BY created_at DESC LIMIT ?');
  const creditedStmt = db.prepare('SELECT 1 FROM payment_order WHERE discord_id = ? AND credited_at IS NOT NULL LIMIT 1');
  const insEvent = db.prepare('INSERT OR IGNORE INTO payment_event (provider, event_id, order_id, status, data, created_at) VALUES (?, ?, ?, ?, ?, ?)');

  const save = (c: PremiumConfig) => d.setSetting(CONFIG_KEY, JSON.stringify(c));
  const sourceOn = (c: PremiumConfig, id: ShardSourceId) => c.sources[id] ?? SHARD_SOURCES.find((s) => s.id === id)!.defaultOn;

  const store: PremiumStore = {
    config() {
      const raw = d.getSetting(CONFIG_KEY);
      if (!raw) return sanitize(PREMIUM_DEFAULT);
      try {
        return sanitize(JSON.parse(raw));
      } catch {
        return sanitize(PREMIUM_DEFAULT);
      }
    },

    setItem(id, change) {
      const def = getCosmetic(id);
      if (!def) return { ok: false, error: 'Item não existe no catálogo.' };
      const c = store.config();
      const cur = c.items[id] ?? { price: null, enabled: false };
      const price = change.price === undefined ? cur.price : change.price === null ? null : int(change.price, 0, PREMIUM_LIMITS.itemPrice);
      // tirar o preço (0/null) também tira de venda, a menos que peça explicitamente para vender (aí dá erro)
      const next = { price: price ? price : null, enabled: change.enabled ?? (price ? cur.enabled : false) };
      if (next.enabled && !def.live) return { ok: false, error: `${def.name}: o visual ainda está em produção e não pode ser vendido.` };
      if (next.enabled && !next.price) return { ok: false, error: `${def.name}: defina um preço maior que zero antes de pôr à venda.` };
      c.items[id] = next;
      save(c);
      return { ok: true, config: store.config() };
    },

    setPack(p) {
      if (!/^[a-z0-9-]{1,30}$/.test(p.id)) return { ok: false, error: 'Id do pacote: letras minúsculas, números e hífen (até 30).' };
      const c = store.config();
      const cur = c.packs.find((x) => x.id === p.id);
      if (!cur && c.packs.length >= PREMIUM_LIMITS.packs) return { ok: false, error: `Máximo de ${PREMIUM_LIMITS.packs} pacotes.` };
      const next: ShardPack = { id: p.id, name: p.name ?? cur?.name ?? p.id, base: p.base ?? cur?.base ?? 0, bonus: p.bonus ?? cur?.bonus ?? 0, priceCents: p.priceCents ?? cur?.priceCents ?? 0, enabled: p.enabled ?? cur?.enabled ?? false };
      if (next.enabled && (next.base <= 0 || next.priceCents <= 0)) return { ok: false, error: 'Defina quantidade-base e preço antes de ligar o pacote.' };
      c.packs = cur ? c.packs.map((x) => (x.id === p.id ? next : x)) : [...c.packs, next];
      save(c);
      return { ok: true, config: store.config() };
    },

    removePack(id) {
      const c = store.config();
      if (!c.packs.some((x) => x.id === id)) return { ok: false, error: 'Pacote não existe.' };
      c.packs = c.packs.filter((x) => x.id !== id);
      save(c);
      return { ok: true, config: store.config() };
    },

    setSource(id, on) {
      const c = store.config();
      if (SOURCE_IDS.has(id)) c.sources[id] = on;
      save(c);
      return store.config();
    },

    setFirstPurchase(enabled, percent) {
      const c = store.config();
      const p = percent === undefined ? c.firstPurchase.percent : int(percent, 0, PREMIUM_LIMITS.firstPurchasePercent) ?? 0;
      c.firstPurchase = { enabled: enabled && p > 0, percent: p };
      save(c);
      return store.config();
    },

    setPayments(enabled) {
      if (enabled && !d.paymentsReady()) return { ok: false, error: 'A integração de pagamento (Mercado Pago) ainda não está pronta: a compra de saldo continua desligada.' };
      const c = store.config();
      c.payments.enabled = enabled;
      save(c);
      return { ok: true, config: store.config() };
    },

    equipped(uid) {
      const out: Partial<Record<CosmeticKind, string>> = {};
      for (const r of eqStmt.all(uid) as { kind: string; id: string }[]) if (KINDS.has(r.kind) && getCosmetic(r.id)) out[r.kind as CosmeticKind] = r.id;
      return out;
    },

    owned(uid) {
      return (ownedStmt.all(uid) as { id: string; source: string; createdAt: number }[]).filter((r) => getCosmetic(r.id));
    },

    catalog(uid) {
      const c = store.config();
      const own = new Set(store.owned(uid).map((r) => r.id));
      const eq = new Set(Object.values(store.equipped(uid)));
      return COSMETICS.map((def) => {
        const cfg = c.items[def.id];
        const price = cfg?.price ?? null;
        return { def, price, onSale: !!cfg?.enabled && price !== null && def.live, owned: own.has(def.id), equipped: eq.has(def.id) };
      });
    },

    view(uid, historyLimit = 30) {
      const c = store.config();
      const tut = d.tutorialShards();
      return {
        balance: d.balance(uid),
        history: d.history(uid, historyLimit),
        catalog: store.catalog(uid),
        equipped: store.equipped(uid),
        packs: c.packs.filter((p) => p.enabled),
        firstPurchase: { ...c.firstPurchase, used: !!creditedStmt.get(uid) },
        sources: SHARD_SOURCES.map((s) => ({ id: s.id, active: s.id === 'tutorial' ? sourceOn(c, s.id) && tut > 0 : sourceOn(c, s.id), ...(s.id === 'tutorial' && tut > 0 ? { amount: tut } : {}) })),
        payments: { enabled: c.payments.enabled && d.paymentsReady(), methods: c.payments.methods },
        orders: store.orders(uid, 10),
      };
    },

    buy(uid, id) {
      return d.tx(() => {
        const def = getCosmetic(id);
        if (!def) return { ok: false as const, error: 'Item não encontrado.' };
        const entry = store.catalog(uid).find((x) => x.def.id === id)!;
        if (entry.owned) return { ok: false as const, error: `Você já tem ${def.name}.` };
        if (!def.live) return { ok: false as const, error: `${def.name} ainda está em produção.` };
        if (!entry.onSale || !entry.price) return { ok: false as const, error: `${def.name} ainda não está à venda (preço a definir).` };
        const bal = d.balance(uid);
        if (bal < entry.price) return { ok: false as const, error: `Custa ${entry.price} Ego Shards (você tem ${bal}).` };
        const t = d.now();
        // se o item já entrou (pedido duplicado no mesmo instante), não cobra
        if (!insOwned.run(uid, id, 'loja', entry.price, t).changes) return { ok: false as const, error: `Você já tem ${def.name}.` };
        d.ledger(uid, -entry.price, bal - entry.price, `loja: ${def.name}`);
        // primeiro do tipo: já equipa
        const eq = store.equipped(uid);
        const autoEquip = !eq[def.kind];
        if (autoEquip) setEq.run(uid, def.kind, id);
        return { ok: true as const, balance: bal - entry.price, item: def, equipped: autoEquip };
      });
    },

    equip(uid, id) {
      return d.tx(() => {
        const def = getCosmetic(id);
        if (!def) return { ok: false as const, error: 'Item não encontrado.' };
        if (!hasStmt.get(uid, id)) return { ok: false as const, error: `Você não tem ${def.name}.` };
        setEq.run(uid, def.kind, id);
        return { ok: true as const, balance: d.balance(uid), item: def };
      });
    },

    unequip(uid, kind) {
      if (!KINDS.has(kind)) return { ok: false, error: 'Tipo inválido.' };
      delEq.run(uid, kind);
      return { ok: true, balance: d.balance(uid) };
    },

    grant(uid, id, source) {
      if (!getCosmetic(id)) return { ok: false, error: 'Item não encontrado.' };
      return { ok: true, added: insOwned.run(uid, id, source, 0, d.now()).changes > 0 };
    },

    removeExcept(uid, keep) {
      d.tx(() => {
        const k = new Set(keep);
        for (const r of ownedStmt.all(uid) as { id: string }[]) if (!k.has(r.id)) db.prepare('DELETE FROM cosmetic_owned WHERE discord_id = ? AND cosmetic_id = ?').run(uid, r.id);
        for (const [kind, id] of Object.entries(store.equipped(uid))) if (!k.has(id)) delEq.run(uid, kind);
      });
    },

    createOrder(uid, packId, method, provider = 'mercadopago') {
      return d.tx(() => {
        const c = store.config();
        if (!c.payments.enabled || !d.paymentsReady()) return { ok: false as const, error: 'A compra de saldo ainda não está disponível.' };
        if (!c.payments.methods.includes(method)) return { ok: false as const, error: 'Forma de pagamento indisponível.' };
        const p = c.packs.find((x) => x.id === packId && x.enabled);
        if (!p) return { ok: false as const, error: 'Pacote indisponível.' };
        const t = d.now();
        const id = `ord_${randomBytes(9).toString('base64url')}`;
        db.prepare(
          'INSERT INTO payment_order (id, discord_id, pack_id, pack_name, shards_base, shards_bonus, amount_cents, method, provider, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, uid, p.id, p.name, p.base, p.bonus, p.priceCents, method, provider, 'pendente', t, t);
        return { ok: true as const, order: toOrder(orderStmt.get(id) as OrderRow) };
      });
    },

    applyPayment(u) {
      return d.tx(() => {
        const row = orderStmt.get(u.orderId) as (OrderRow & { provider: string }) | undefined;
        if (!row) return { ok: false as const, error: 'Pedido não encontrado.' };
        if (row.provider !== u.provider) return { ok: false as const, error: 'Provedor diferente do pedido.' };
        const t = d.now();
        // o mesmo aviso de novo: não faz nada
        if (!insEvent.run(u.provider, u.eventId, u.orderId, u.status, JSON.stringify(u), t).changes) return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
        // pedido já fechado (pago, recusado...): registra o aviso e não muda nada
        if (FINAL.includes(row.status as OrderStatus)) return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
        if (u.status === 'pendente') {
          db.prepare('UPDATE payment_order SET provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?').run(u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        if (u.status !== 'aprovado') {
          db.prepare('UPDATE payment_order SET status = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?').run(u.status, u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        // valor confirmado diferente do pedido: não credita, staff confere
        if (u.amountCents !== undefined && u.amountCents !== row.amount_cents) {
          db.prepare("UPDATE payment_order SET status = 'divergente', provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?").run(u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        const c = store.config();
        const first = c.firstPurchase.enabled && !creditedStmt.get(row.discord_id) ? Math.floor((row.shards_base * c.firstPurchase.percent) / 100) : 0;
        // só um aviso passa daqui por pedido
        const done = db
          .prepare("UPDATE payment_order SET status = 'aprovado', first_bonus = ?, provider_ref = COALESCE(?, provider_ref), credited_at = ?, updated_at = ? WHERE id = ? AND credited_at IS NULL")
          .run(first, u.providerRef ?? null, t, t, row.id);
        if (!done.changes) return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: true };
        const total = packTotal({ base: row.shards_base, bonus: row.shards_bonus }) + first;
        const bal = d.balance(row.discord_id);
        d.ledger(row.discord_id, total, bal + total, `pacote ${row.pack_name} (pedido ${row.id})`);
        return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: total, duplicate: false };
      });
    },

    orders(uid, limit = 10) {
      return (ordersStmt.all(uid, limit) as OrderRow[]).map(toOrder);
    },

    order(id) {
      const r = orderStmt.get(id) as OrderRow | undefined;
      return r ? { ...toOrder(r), discordId: r.discord_id } : null;
    },
  };
  return store;
}
