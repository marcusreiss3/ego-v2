// Loja de Ego Shards: visuais da conta (coleção e equipados), configuração da loja e pedidos de compra de saldo.
//
// - Tudo por CONTA do Discord: nada aqui é apagado ao resetar/recriar a ficha (deleteCharacter não toca).
// - Visual avulso só se compra pela loja semanal (weekly.ts), que chama deliverPaid dentro da própria transação:
//   a chave (discord_id, cosmetic_id) impede item duplicado; BEGIN IMMEDIATE impede bot e site gastarem o mesmo
//   saldo ao mesmo tempo. Se qualquer passo falha, nada é cobrado.
// - Categorias removidas (chuteira cosmética): os registros antigos são apagados na migração e ignorados na leitura.
// - Pedido de saldo (dinheiro real): o crédito só sai quando o provedor confirma. Cada aviso do provedor fica em
//   payment_event (provedor + id do aviso) e o pedido só é creditado uma vez (UPDATE ... WHERE credited_at IS NULL):
//   o mesmo aviso repetido, ou dois avisos diferentes do mesmo pagamento, não duplicam saldo.

import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  COSMETICS,
  COSMETIC_KINDS,
  DEFAULT_SHARD_PACKS,
  PREMIUM_DEFAULT,
  REMOVED_COSMETICS,
  REMOVED_COSMETIC_KINDS,
  SHARD_CURRENCY,
  PREMIUM_LIMITS,
  SHARD_SOURCES,
  getCosmetic,
  packName,
  firstPurchaseExtra,
  type FirstPurchaseExtra,
  type MaterialId,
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
  // chuteira cosmética saiu do jogo: tira posse e equipamento antigos (a chuteira funcional é outra tabela)
  `DELETE FROM cosmetic_equipped WHERE kind IN (${REMOVED_COSMETIC_KINDS.map((k) => `'${k}'`).join(', ')}) OR cosmetic_id IN (${REMOVED_COSMETICS.map((k) => `'${k}'`).join(', ')})`,
  `DELETE FROM cosmetic_owned WHERE cosmetic_id IN (${REMOVED_COSMETICS.map((k) => `'${k}'`).join(', ')})`,
];

/** Colunas novas em tabelas antigas (aplicadas só se faltarem). */
export const PREMIUM_COLUMNS: [table: string, column: string, ddl: string][] = [
  ['payment_order', 'currency', `ALTER TABLE payment_order ADD COLUMN currency TEXT NOT NULL DEFAULT 'BRL'`],
  ['payment_order', 'checkout_url', 'ALTER TABLE payment_order ADD COLUMN checkout_url TEXT'],
  ['payment_order', 'net_cents', 'ALTER TABLE payment_order ADD COLUMN net_cents INTEGER'],
  // prêmio extra da primeira compra (JSON) e quando caiu na ficha (null = esperando a ficha)
  ['payment_order', 'first_extra', 'ALTER TABLE payment_order ADD COLUMN first_extra TEXT'],
  ['payment_order', 'first_extra_at', 'ALTER TABLE payment_order ADD COLUMN first_extra_at INTEGER'],
];

export interface CatalogEntry {
  def: CosmeticDef;
  /** Preço-base em Ego Shards (null = a definir). */
  price: number | null;
  /** Publicado na loja semanal (preço definido, publicação ligada, visual pronto): entra no sorteio. */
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
  currency: string;
  /** Link do checkout do provedor (para continuar um pedido pendente). */
  checkoutUrl: string | null;
  createdAt: number;
  updatedAt: number;
  creditedAt: number | null;
  /** Moedas e baú da primeira compra; `delivered` false = guardado até a pessoa ter ficha. */
  firstExtra: (FirstPurchaseExtra & { delivered: boolean }) | null;
}

export interface PremiumView {
  balance: number;
  history: { delta: number; balance: number; reason: string; createdAt: number }[];
  /** Visuais da conta (coleção), na ordem do catálogo. */
  collection: { def: CosmeticDef; equipped: boolean }[];
  equipped: Partial<Record<CosmeticKind, string>>;
  /** Pacotes ligados (com quantidade e preço), na ordem de exibição. */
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
  /** O que sobra depois da taxa do provedor, em centavos. */
  netCents?: number;
  /** Moeda confirmada pelo provedor (confere com o pedido). */
  currency?: string;
  /** Id do pagamento no provedor. */
  providerRef?: string;
}

export interface PremiumStore {
  config(): PremiumConfig;
  /** [Staff] Preço-base e publicação de um visual na loja semanal. Só publica item com visual pronto e preço > 0. */
  setItem(id: string, change: { price?: number | null; enabled?: boolean }): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  /** [Staff] Cria ou altera um pacote de Shards (quantidade, preço em centavos, ordem, disponibilidade). */
  setPack(pack: Partial<ShardPack> & { id: string }): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  removePack(id: string): { ok: true; config: PremiumConfig } | { ok: false; error: string };
  setSource(id: ShardSourceId, on: boolean): PremiumConfig;
  setFirstPurchase(enabled: boolean, percent?: number): PremiumConfig;
  /** [Staff] Liga a compra de saldo. Recusado enquanto a integração com o provedor não estiver pronta. */
  setPayments(enabled: boolean): { ok: true; config: PremiumConfig } | { ok: false; error: string };

  view(discordId: string, historyLimit?: number): PremiumView;
  /** Catálogo completo com preço-base, publicação e posse (staff, dev e sorteio da loja semanal). */
  catalog(discordId: string): CatalogEntry[];
  /**
   * Entrega um visual pago: grava a posse, lança o débito e equipa se for o primeiro do tipo. CHAMAR DENTRO DE
   * TRANSAÇÃO com o saldo já conferido. Devolve null se a conta já tinha o item (nada é cobrado).
   */
  deliverPaid(discordId: string, cosmeticId: string, price: number, source: string, reason: string): { balance: number; equipped: boolean } | null;
  equip(discordId: string, cosmeticId: string): PremiumResult<{ item: CosmeticDef }>;
  unequip(discordId: string, kind: CosmeticKind): PremiumResult;
  equipped(discordId: string): Partial<Record<CosmeticKind, string>>;
  owned(discordId: string): { id: string; source: string; createdAt: number }[];
  /** [Staff/modo teste] Dá um visual sem cobrar. */
  grant(discordId: string, cosmeticId: string, source: string): { ok: true; added: boolean } | { ok: false; error: string };
  /** [Modo teste] Tira os visuais que não estão em `keep` (e desequipa). */
  removeExcept(discordId: string, keep: string[]): void;

  /**
   * Cria um pedido de compra de saldo (pendente). Recusado com a compra de saldo desligada. `expect` (o que a página
   * mostrou) é conferido com o catálogo do servidor: preço ou quantidade diferente = recusado.
   */
  createOrder(discordId: string, packId: string, method: PaymentMethod, provider?: string, expect?: { priceCents?: number; shards?: number }): { ok: true; order: PaymentOrder } | { ok: false; error: string };
  /** Guarda o link do checkout ou cancela o pedido se o provedor falhou ao criar. */
  attachCheckout(orderId: string, r: { url: string; ref?: string } | { failed: true }): void;
  /** Aplica um aviso do provedor. Idempotente: o mesmo aviso ou o mesmo pagamento nunca credita duas vezes. */
  applyPayment(u: PaymentUpdate): { ok: true; order: PaymentOrder; credited: number; duplicate: boolean } | { ok: false; error: string };
  /** Entrega Moedas e baú de primeira compra que esperavam a ficha. Devolve quantos caíram. */
  deliverExtras(): number;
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
  /** Moedas e materiais na ficha (negativo = tira só o que houver). false = sem ficha. Chamar dentro de transação. */
  goods(discordId: string, g: { coins: number; materials: Partial<Record<MaterialId, number>> }, reason: string): boolean;
  /** Shards da recompensa do tutorial (fonte ativa se > 0). */
  tutorialShards(): number;
  /** A integração com o provedor de pagamento está pronta (variáveis de ambiente/credenciais)? */
  paymentsReady(): boolean;
}

const CONFIG_KEY = 'premium.config';
const KINDS = new Set<string>(COSMETIC_KINDS.map((k) => k.id));
const SOURCE_IDS = new Set<string>(SHARD_SOURCES.map((s) => s.id));
const METHODS: PaymentMethod[] = ['pix', 'cartao'];
/** Pedido fechado: não muda mais (pago ou em análise). Recusado/cancelado/expirado ainda aceitam uma aprovação
 * posterior do provedor (nova tentativa no mesmo checkout): o dinheiro entrou, então credita uma vez. */
const FINAL: OrderStatus[] = ['aprovado', 'divergente', 'estornado'];
const CLOSED: OrderStatus[] = ['recusado', 'cancelado', 'expirado'];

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
  // visual sem configuração da staff: preço-base padrão do catálogo, publicado (se pronto) na loja semanal
  for (const def of COSMETICS) if (!items[def.id]) items[def.id] = { price: def.price, enabled: def.live };
  const packs: ShardPack[] = [];
  // catálogo salvo antes dos pacotes iniciais (sem packsVersion e vazio): recebe os pacotes iniciais
  const rawPacks = r.packsVersion === undefined && !(r.packs ?? []).length ? DEFAULT_SHARD_PACKS : r.packs ?? [];
  let idx = 0;
  for (const p of rawPacks) {
    idx++;
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9-]{1,30}$/.test(p.id) || packs.some((x) => x.id === p.id)) continue;
    const base = int(p.base, 0, PREMIUM_LIMITS.packShards) ?? 0;
    const priceCents = int(p.priceCents, 0, PREMIUM_LIMITS.packPriceCents) ?? 0;
    packs.push({
      id: p.id,
      name: packName(p.id, String(p.name ?? p.id)).slice(0, 40),
      base,
      bonus: int(p.bonus, 0, PREMIUM_LIMITS.packShards) ?? 0,
      priceCents,
      order: int(p.order, 0, 1000) ?? idx,
      enabled: !!p.enabled && base > 0 && priceCents > 0,
    });
  }
  packs.sort((a, b) => a.order - b.order);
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
    packsVersion: 1,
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
  currency?: string;
  checkout_url?: string | null;
  created_at: number;
  updated_at: number;
  credited_at: number | null;
  provider_ref: string | null;
  first_extra?: string | null;
  first_extra_at?: number | null;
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
  currency: r.currency ?? SHARD_CURRENCY,
  checkoutUrl: r.status === 'pendente' ? r.checkout_url ?? null : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  creditedAt: r.credited_at,
  firstExtra: r.first_extra ? { ...(JSON.parse(r.first_extra) as FirstPurchaseExtra), delivered: r.first_extra_at != null } : null,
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

  /** Tenta pôr o prêmio extra na ficha. Sem ficha, continua guardado no pedido. Dentro de transação. */
  const giveExtra = (id: string, uid: string, x: FirstPurchaseExtra) => {
    if (!d.goods(uid, { coins: x.coins, materials: x.chest.materials }, `primeira compra (pedido ${id})`)) return false;
    db.prepare('UPDATE payment_order SET first_extra_at = ? WHERE id = ?').run(d.now(), id);
    return true;
  };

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
      if (next.enabled && !def.live) return { ok: false, error: `${def.name}: o visual ainda está em produção e não pode ser publicado.` };
      if (next.enabled && !next.price) return { ok: false, error: `${def.name}: defina um preço-base maior que zero antes de publicar.` };
      c.items[id] = next;
      save(c);
      return { ok: true, config: store.config() };
    },

    setPack(p) {
      if (!/^[a-z0-9-]{1,30}$/.test(p.id)) return { ok: false, error: 'Id do pacote: letras minúsculas, números e hífen (até 30).' };
      const c = store.config();
      const cur = c.packs.find((x) => x.id === p.id);
      if (!cur && c.packs.length >= PREMIUM_LIMITS.packs) return { ok: false, error: `Máximo de ${PREMIUM_LIMITS.packs} pacotes.` };
      const next: ShardPack = { id: p.id, name: p.name ?? cur?.name ?? p.id, base: p.base ?? cur?.base ?? 0, bonus: p.bonus ?? cur?.bonus ?? 0, priceCents: p.priceCents ?? cur?.priceCents ?? 0, order: p.order ?? cur?.order ?? c.packs.length + 1, enabled: p.enabled ?? cur?.enabled ?? false };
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
        return { def, price, onSale: !!cfg?.enabled && price !== null && def.live && !def.exclusive, owned: own.has(def.id), equipped: eq.has(def.id) };
      });
    },

    view(uid, historyLimit = 30) {
      const c = store.config();
      const tut = d.tutorialShards();
      return {
        balance: d.balance(uid),
        history: d.history(uid, historyLimit),
        collection: (() => {
          const own = new Set(store.owned(uid).map((r) => r.id));
          const eq = new Set(Object.values(store.equipped(uid)));
          return COSMETICS.filter((d) => own.has(d.id)).map((def) => ({ def, equipped: eq.has(def.id) }));
        })(),
        equipped: store.equipped(uid),
        packs: c.packs.filter((p) => p.enabled),
        firstPurchase: { ...c.firstPurchase, used: !!creditedStmt.get(uid) },
        sources: SHARD_SOURCES.map((s) => ({ id: s.id, active: s.id === 'tutorial' ? sourceOn(c, s.id) && tut > 0 : sourceOn(c, s.id), ...(s.id === 'tutorial' && tut > 0 ? { amount: tut } : {}) })),
        payments: { enabled: c.payments.enabled && d.paymentsReady(), methods: c.payments.methods },
        orders: store.orders(uid, 10),
      };
    },

    deliverPaid(uid, id, price, source, reason) {
      const def = getCosmetic(id);
      if (!def) throw new Error('Item não encontrado.');
      const bal = d.balance(uid);
      if (bal < price) throw new Error('Saldo insuficiente.');
      // item que já entrou (pedido duplicado no mesmo instante, ou ganho de outra forma): não cobra
      if (!insOwned.run(uid, id, source, price, d.now()).changes) return null;
      d.ledger(uid, -price, bal - price, reason);
      const autoEquip = !store.equipped(uid)[def.kind];
      if (autoEquip) setEq.run(uid, def.kind, id);
      return { balance: bal - price, equipped: autoEquip };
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

    createOrder(uid, packId, method, provider = 'mercadopago', expect) {
      return d.tx(() => {
        const c = store.config();
        if (!c.payments.enabled || !d.paymentsReady()) return { ok: false as const, error: 'A compra de saldo ainda não está disponível.' };
        if (!c.payments.methods.includes(method)) return { ok: false as const, error: 'Forma de pagamento indisponível.' };
        const p = c.packs.find((x) => x.id === packId && x.enabled);
        if (!p) return { ok: false as const, error: 'Pacote indisponível.' };
        if (expect?.priceCents !== undefined && expect.priceCents !== p.priceCents) return { ok: false as const, error: 'O preço do pacote mudou. Recarregue a página.' };
        if (expect?.shards !== undefined && expect.shards !== packTotal(p)) return { ok: false as const, error: 'A quantidade do pacote mudou. Recarregue a página.' };
        const t = d.now();
        const id = `ord_${randomBytes(9).toString('base64url')}`;
        db.prepare(
          'INSERT INTO payment_order (id, discord_id, pack_id, pack_name, shards_base, shards_bonus, amount_cents, currency, method, provider, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(id, uid, p.id, p.name, p.base, p.bonus, p.priceCents, SHARD_CURRENCY, method, provider, 'pendente', t, t);
        return { ok: true as const, order: toOrder(orderStmt.get(id) as OrderRow) };
      });
    },

    attachCheckout(orderId, r) {
      const t = d.now();
      if ('failed' in r) db.prepare("UPDATE payment_order SET status = 'cancelado', updated_at = ? WHERE id = ? AND status = 'pendente' AND credited_at IS NULL").run(t, orderId);
      else db.prepare('UPDATE payment_order SET checkout_url = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?').run(r.url, r.ref ?? null, t, orderId);
    },

    applyPayment(u) {
      return d.tx(() => {
        const row = orderStmt.get(u.orderId) as (OrderRow & { provider: string }) | undefined;
        if (!row) return { ok: false as const, error: 'Pedido não encontrado.' };
        if (row.provider !== u.provider) return { ok: false as const, error: 'Provedor diferente do pedido.' };
        const t = d.now();
        // o mesmo aviso de novo: não faz nada
        if (!insEvent.run(u.provider, u.eventId, u.orderId, u.status, JSON.stringify(u), t).changes) return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
        if (u.status === 'estornado') {
          // o dinheiro voltou para quem pagou: só vale para o pagamento que creditou, e tira os Shards que ainda houver
          if (row.status !== 'aprovado' || !u.providerRef || row.provider_ref !== u.providerRef) return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
          db.prepare("UPDATE payment_order SET status = 'estornado', updated_at = ? WHERE id = ?").run(t, row.id);
          const bal = d.balance(row.discord_id);
          const back = Math.min(Math.max(0, bal), packTotal({ base: row.shards_base, bonus: row.shards_bonus }) + row.first_bonus);
          if (back) d.ledger(row.discord_id, -back, bal - back, `estorno do pacote ${row.pack_name} (pedido ${row.id})`);
          // o prêmio extra também volta (o que ainda houver); o que esperava a ficha não é mais entregue
          if (row.first_extra && row.first_extra_at != null) {
            const x = JSON.parse(row.first_extra) as FirstPurchaseExtra;
            const minus = Object.fromEntries(Object.entries(x.chest.materials).map(([m, q]) => [m, -q])) as FirstPurchaseExtra['chest']['materials'];
            d.goods(row.discord_id, { coins: -x.coins, materials: minus }, `estorno da primeira compra (pedido ${row.id})`);
          }
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: -back, duplicate: false };
        }
        // pedido já fechado (pago, recusado...): registra o aviso e não muda nada
        if (FINAL.includes(row.status as OrderStatus)) return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
        // recusado/cancelado/expirado: só uma aprovação reabre (nova tentativa paga no mesmo checkout)
        if (CLOSED.includes(row.status as OrderStatus) && u.status !== 'aprovado') return { ok: true as const, order: toOrder(row), credited: 0, duplicate: true };
        if (u.status === 'pendente') {
          db.prepare('UPDATE payment_order SET provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?').run(u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        if (u.status !== 'aprovado') {
          db.prepare('UPDATE payment_order SET status = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?').run(u.status, u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        // sem valor/moeda confirmados, ou diferentes do pedido: não credita, staff confere
        if (u.amountCents !== row.amount_cents || u.currency !== (row.currency ?? SHARD_CURRENCY)) {
          db.prepare("UPDATE payment_order SET status = 'divergente', provider_ref = COALESCE(?, provider_ref), updated_at = ? WHERE id = ?").run(u.providerRef ?? null, t, row.id);
          return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: false };
        }
        const c = store.config();
        const isFirst = c.firstPurchase.enabled && !creditedStmt.get(row.discord_id);
        const first = isFirst ? Math.floor((row.shards_base * c.firstPurchase.percent) / 100) : 0;
        const extra = isFirst ? firstPurchaseExtra(row.amount_cents) : null;
        // só um aviso passa daqui por pedido
        const done = db
          .prepare("UPDATE payment_order SET status = 'aprovado', first_bonus = ?, provider_ref = COALESCE(?, provider_ref), net_cents = ?, credited_at = ?, updated_at = ? WHERE id = ? AND credited_at IS NULL")
          .run(first, u.providerRef ?? null, u.netCents ?? null, t, t, row.id);
        if (!done.changes) return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: 0, duplicate: true };
        const total = packTotal({ base: row.shards_base, bonus: row.shards_bonus }) + first;
        const bal = d.balance(row.discord_id);
        d.ledger(row.discord_id, total, bal + total, `pacote ${row.pack_name} (pedido ${row.id})`);
        if (extra) {
          db.prepare('UPDATE payment_order SET first_extra = ? WHERE id = ?').run(JSON.stringify(extra), row.id);
          giveExtra(row.id, row.discord_id, extra);
        }
        return { ok: true as const, order: toOrder(orderStmt.get(row.id) as OrderRow), credited: total, duplicate: false };
      });
    },

    deliverExtras() {
      const waiting = "SELECT id, discord_id, first_extra FROM payment_order WHERE status = 'aprovado' AND first_extra IS NOT NULL AND first_extra_at IS NULL";
      if (!db.prepare(`${waiting} LIMIT 1`).get()) return 0;
      return d.tx(() => (db.prepare(waiting).all() as { id: string; discord_id: string; first_extra: string }[]).filter((r) => giveExtra(r.id, r.discord_id, JSON.parse(r.first_extra) as FirstPurchaseExtra)).length);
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
