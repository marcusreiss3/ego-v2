// Loja semanal personalizada: cada conta tem a PRÓPRIA seleção de até N visuais por rotação.
//
// - Rotação = janela do calendário (mesma para todos: padrão segunda 00:00 em America/Sao_Paulo). Uma rotação nova
//   nasce sozinha quando a anterior vence; o reset do dev fecha a atual e abre outra na hora, terminando no próximo
//   giro do calendário (o calendário não muda).
// - Seleção: sorteada no servidor na PRIMEIRA consulta da conta naquela rotação, com sorteio independente por conta
//   (crypto), só entre visuais publicados, prontos, com preço e que a conta não tem. Fica gravada (weekly_roll +
//   weekly_offer): recarregar, trocar de navegador ou voltar depois devolve a mesma lista, ordem e preço.
// - Compra: confere dono, rotação vigente, oferta não comprada, item ainda publicado e preço gravado; marca a oferta
//   e entrega o item com o débito na mesma transação (BEGIN IMMEDIATE + UPDATE ... WHERE purchased_at IS NULL).
//   Clique duplo, requisição repetida ou compra simultânea não cobram nem entregam duas vezes.
// - Desligada: a vitrine some para os jogadores e a compra é recusada no servidor; o dev vê para conferir e testar.

import { randomBytes, randomInt } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  COSMETIC_KIND_LABEL,
  WEEKLY_DEFAULT,
  WEEKLY_LIMITS,
  discounted,
  getCosmetic,
  weeklyScheduleLabel,
  weeklyWindow,
  type CosmeticDef,
  type WeeklyShopConfig,
} from '@ego/content';
import type { PremiumStore } from './premium';

export const WEEKLY_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS weekly_rotation (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     starts_at INTEGER NOT NULL,
     ends_at INTEGER NOT NULL,
     reason TEXT NOT NULL,
     prev_id INTEGER,
     created_by TEXT,
     created_at INTEGER NOT NULL,
     closed_at INTEGER,
     closed_by TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS weekly_roll (
     rotation_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (rotation_id, discord_id)
   )`,
  `CREATE TABLE IF NOT EXISTS weekly_offer (
     id TEXT PRIMARY KEY,
     rotation_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     slot INTEGER NOT NULL,
     cosmetic_id TEXT NOT NULL,
     base_price INTEGER NOT NULL,
     discount_pct INTEGER NOT NULL,
     price INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     purchased_at INTEGER,
     UNIQUE (rotation_id, discord_id, slot),
     UNIQUE (rotation_id, discord_id, cosmetic_id)
   )`,
  `CREATE INDEX IF NOT EXISTS weekly_offer_rotation ON weekly_offer(rotation_id)`,
  `CREATE TABLE IF NOT EXISTS weekly_reset_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     actor TEXT NOT NULL,
     prev_rotation INTEGER,
     new_rotation INTEGER NOT NULL,
     accounts INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
];

export interface WeeklyOffer {
  id: string;
  slot: number;
  def: CosmeticDef;
  kindLabel: string;
  basePrice: number;
  discountPct: number;
  price: number;
  purchased: boolean;
}

export interface WeeklyRotation {
  id: number;
  startsAt: number;
  endsAt: number;
  reason: string;
}

export interface WeeklyView {
  enabled: boolean;
  /** A conta vê a vitrine (ligada, ou é o dev). */
  visible: boolean;
  dev: boolean;
  rotation: WeeklyRotation | null;
  schedule: string;
  offers: WeeklyOffer[];
  /** Sem ofertas porque a conta já tem tudo o que está publicado (ou nada está publicado). */
  emptyReason: 'tudo' | 'nada-publicado' | null;
  /** Só para o dev: configuração e números da rotação. */
  admin?: {
    config: WeeklyShopConfig;
    published: number;
    /** Contas que já receberam seleção nesta rotação (afetadas por um reset). */
    accounts: number;
    lastReset: { actor: string; at: number; prev: number | null; next: number } | null;
  };
}

type Fail = { ok: false; error: string };

export interface WeeklyStore {
  config(): WeeklyShopConfig;
  setConfig(patch: Partial<Omit<WeeklyShopConfig, 'rotation' | 'discount' | 'rarity'>> & { rotation?: Partial<WeeklyShopConfig['rotation']>; discount?: Partial<WeeklyShopConfig['discount']>; rarity?: Partial<WeeklyShopConfig['rarity']> }): { ok: true; config: WeeklyShopConfig } | Fail;
  /** Rotação vigente (cria a do calendário se a anterior venceu). */
  rotation(): WeeklyRotation;
  /** Ofertas da conta na rotação vigente (sorteia e grava na primeira consulta). */
  offers(discordId: string): WeeklyOffer[];
  view(discordId: string): WeeklyView;
  buy(discordId: string, offerId: string): { ok: true; balance: number; item: CosmeticDef; equipped: boolean; kindLabel: string } | Fail;
  /** [Dev] O que o reset vai afetar. */
  resetPreview(actorId: string): { ok: true; rotationId: number; accounts: number } | Fail;
  /** [Dev] Encerra as ofertas atuais para todos e abre uma rotação nova na hora. */
  reset(actorId: string, expectedRotationId?: number): { ok: true; prev: number; next: number; accounts: number } | Fail;
  isDev(discordId: string): boolean;
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  balance(discordId: string): number;
  premium: PremiumStore;
  /** Conta(s) de dev autorizadas a resetar a rotação (validado aqui, no servidor). */
  isDev(discordId: string): boolean;
  /** Sorteio (testes); padrão crypto.randomInt. */
  randomInt?: (max: number) => number;
  audit?(actor: string, action: string, data: unknown): void;
}

const CONFIG_KEY = 'weekly.config';
const clampInt = (v: unknown, min: number, max: number, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : dflt);

function sanitize(raw: unknown): WeeklyShopConfig {
  const r = (raw ?? {}) as Partial<WeeklyShopConfig>;
  const d = WEEKLY_DEFAULT;
  let tz = typeof r.rotation?.tz === 'string' ? r.rotation.tz : d.rotation.tz;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = d.rotation.tz;
  }
  const minPct = clampInt(r.discount?.minPct, 0, WEEKLY_LIMITS.maxDiscount, d.discount.minPct);
  const maxPct = clampInt(r.discount?.maxPct, 0, WEEKLY_LIMITS.maxDiscount, d.discount.maxPct);
  return {
    enabled: !!r.enabled,
    slots: clampInt(r.slots, 1, WEEKLY_LIMITS.slots, d.slots),
    rotation: { weekday: clampInt(r.rotation?.weekday, 0, 6, d.rotation.weekday), hour: clampInt(r.rotation?.hour, 0, 23, d.rotation.hour), minute: clampInt(r.rotation?.minute, 0, 59, d.rotation.minute), tz },
    discount: { enabled: !!r.discount?.enabled, minPct: Math.min(minPct, maxPct), maxPct: Math.max(minPct, maxPct) },
    rarity: {
      guaranteeLegendary: r.rarity?.guaranteeLegendary === undefined ? d.rarity.guaranteeLegendary : !!r.rarity.guaranteeLegendary,
      mythicChancePct: clampInt(r.rarity?.mythicChancePct, 0, 100, d.rarity.mythicChancePct),
    },
  };
}

type Pickable = { def: CosmeticDef; price: number | null };

/**
 * Seleção da conta: Mítica só se o sorteio de chance sair (e nunca mais de uma), 1 Lendária garantida e o resto das
 * vagas entre Comum, Rara, Épica e Lendária. Sem candidatos de uma regra, a vaga vai para o sorteio comum.
 * A ordem final é embaralhada (a carta Lendária não fica sempre no mesmo lugar).
 */
export function pickOffers<T extends Pickable>(pool: T[], cfg: WeeklyShopConfig, rnd: (max: number) => number): T[] {
  const shuffle = (a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const mythic = shuffle(pool.filter((x) => x.def.rarity === 'mitica'));
  const rest = shuffle(pool.filter((x) => x.def.rarity !== 'mitica'));
  const out: T[] = [];
  if (cfg.slots > 1 && mythic.length && cfg.rarity.mythicChancePct > 0 && rnd(100) < cfg.rarity.mythicChancePct) out.push(mythic[0]);
  if (cfg.rarity.guaranteeLegendary) {
    const leg = rest.find((x) => x.def.rarity === 'lendaria');
    if (leg && out.length < cfg.slots) out.push(leg);
  }
  for (const x of rest) {
    if (out.length >= cfg.slots) break;
    if (!out.includes(x)) out.push(x);
  }
  return shuffle(out);
}

type RotRow = { id: number; starts_at: number; ends_at: number; reason: string; closed_at: number | null };
type OfferRow = { id: string; slot: number; cosmetic_id: string; base_price: number; discount_pct: number; price: number; purchased_at: number | null; discord_id: string; rotation_id: number };

export function createWeeklyStore(d: Deps): WeeklyStore {
  const { db } = d;
  const rnd = d.randomInt ?? ((max: number) => randomInt(max));
  const lastOpen = db.prepare('SELECT id, starts_at, ends_at, reason, closed_at FROM weekly_rotation WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1');
  const insRot = db.prepare('INSERT INTO weekly_rotation (starts_at, ends_at, reason, prev_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const closeRot = db.prepare('UPDATE weekly_rotation SET closed_at = ?, closed_by = ? WHERE id = ? AND closed_at IS NULL');
  const rollStmt = db.prepare('SELECT 1 FROM weekly_roll WHERE rotation_id = ? AND discord_id = ?');
  const insRoll = db.prepare('INSERT OR IGNORE INTO weekly_roll (rotation_id, discord_id, created_at) VALUES (?, ?, ?)');
  const offersStmt = db.prepare('SELECT * FROM weekly_offer WHERE rotation_id = ? AND discord_id = ? ORDER BY slot');
  const offerStmt = db.prepare('SELECT * FROM weekly_offer WHERE id = ?');
  const insOffer = db.prepare('INSERT INTO weekly_offer (id, rotation_id, discord_id, slot, cosmetic_id, base_price, discount_pct, price, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const accountsStmt = db.prepare('SELECT COUNT(*) AS n FROM weekly_roll WHERE rotation_id = ?');
  const lastResetStmt = db.prepare('SELECT actor, created_at AS at, prev_rotation AS prev, new_rotation AS next FROM weekly_reset_log ORDER BY id DESC LIMIT 1');

  const toRot = (r: RotRow): WeeklyRotation => ({ id: r.id, startsAt: r.starts_at, endsAt: r.ends_at, reason: r.reason });
  const toOffer = (r: OfferRow): WeeklyOffer | null => {
    const def = getCosmetic(r.cosmetic_id);
    if (!def) return null;
    return { id: r.id, slot: r.slot, def, kindLabel: COSMETIC_KIND_LABEL[def.kind], basePrice: r.base_price, discountPct: r.discount_pct, price: r.price, purchased: !!r.purchased_at };
  };

  /** Rotação vigente; dentro de transação cria a do calendário quando a anterior venceu. */
  function rotationRow(now: number): RotRow {
    const cur = lastOpen.get() as RotRow | undefined;
    if (cur && cur.starts_at <= now && now < cur.ends_at) return cur;
    if (cur) closeRot.run(now, 'calendario', cur.id);
    const w = weeklyWindow(now, store.config().rotation);
    const id = Number(insRot.run(w.start, w.end, 'calendario', cur?.id ?? null, null, now).lastInsertRowid);
    return { id, starts_at: w.start, ends_at: w.end, reason: 'calendario', closed_at: null };
  }

  const published = () => d.premium.catalog('').filter((x) => x.onSale && x.price);

  const store: WeeklyStore = {
    isDev: (id) => !!id && d.isDev(id),

    config() {
      const raw = d.getSetting(CONFIG_KEY);
      try {
        return sanitize(raw ? JSON.parse(raw) : WEEKLY_DEFAULT);
      } catch {
        return sanitize(WEEKLY_DEFAULT);
      }
    },

    setConfig(patch) {
      const c = store.config();
      if (patch.rotation?.tz)
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: patch.rotation.tz });
        } catch {
          return { ok: false, error: `Fuso "${patch.rotation.tz}" não existe.` };
        }
      const next = sanitize({ ...c, ...patch, rotation: { ...c.rotation, ...(patch.rotation ?? {}) }, discount: { ...c.discount, ...(patch.discount ?? {}) }, rarity: { ...c.rarity, ...(patch.rarity ?? {}) } });
      d.setSetting(CONFIG_KEY, JSON.stringify(next));
      return { ok: true, config: next };
    },

    rotation() {
      return d.tx(() => toRot(rotationRow(d.now())));
    },

    offers(uid) {
      return d.tx(() => {
        const now = d.now();
        const rot = rotationRow(now);
        const rolled = !!rollStmt.get(rot.id, uid);
        // seleção gravada vazia (nada publicado na hora do sorteio): sorteia de novo quando houver o que oferecer
        const emptyRoll = rolled && !(offersStmt.all(rot.id, uid) as OfferRow[]).length;
        if (!rolled || emptyRoll) {
          // primeira consulta da conta nesta rotação: sorteio próprio, independente das outras contas
          const cfg = store.config();
          const owned = new Set(d.premium.owned(uid).map((r) => r.id));
          const pick = pickOffers(published().filter((x) => !owned.has(x.def.id)), cfg, rnd);
          pick.forEach((x, slot) => {
            const base = x.price!;
            const pct = cfg.discount.enabled ? cfg.discount.minPct + rnd(cfg.discount.maxPct - cfg.discount.minPct + 1) : 0;
            insOffer.run(`wo_${randomBytes(9).toString('base64url')}`, rot.id, uid, slot, x.def.id, base, pct, pct ? discounted(base, pct) : base, now);
          });
          insRoll.run(rot.id, uid, now);
        }
        return (offersStmt.all(rot.id, uid) as OfferRow[]).map(toOffer).filter((x): x is WeeklyOffer => !!x);
      });
    },

    view(uid) {
      const cfg = store.config();
      const dev = store.isDev(uid);
      const visible = cfg.enabled || dev;
      const base: WeeklyView = { enabled: cfg.enabled, visible, dev, rotation: null, schedule: weeklyScheduleLabel(cfg.rotation), offers: [], emptyReason: null };
      if (!visible) return base;
      const offers = store.offers(uid);
      const rot = store.rotation();
      const pub = published();
      const out: WeeklyView = { ...base, rotation: rot, offers, emptyReason: offers.length ? null : pub.length ? 'tudo' : 'nada-publicado' };
      if (dev) {
        const lr = lastResetStmt.get() as { actor: string; at: number; prev: number | null; next: number } | undefined;
        out.admin = { config: cfg, published: pub.length, accounts: (accountsStmt.get(rot.id) as { n: number }).n, lastReset: lr ?? null };
      }
      return out;
    },

    buy(uid, offerId) {
      return d.tx(() => {
        const cfg = store.config();
        // desligada: só o dev compra (para testar a rotação antes de abrir)
        if (!cfg.enabled && !store.isDev(uid)) return { ok: false as const, error: 'A loja semanal ainda não está aberta.' };
        const o = offerStmt.get(String(offerId)) as OfferRow | undefined;
        if (!o || o.discord_id !== uid) return { ok: false as const, error: 'Oferta não encontrada.' };
        const rot = rotationRow(d.now());
        if (o.rotation_id !== rot.id) return { ok: false as const, error: 'Essa oferta é de uma rotação que já acabou. Recarregue a loja.' };
        if (o.purchased_at) return { ok: false as const, error: 'Você já comprou essa oferta.' };
        const def = getCosmetic(o.cosmetic_id);
        const entry = def ? d.premium.catalog(uid).find((x) => x.def.id === def.id) : undefined;
        if (!def || !entry?.onSale) return { ok: false as const, error: 'Esse visual saiu da loja. A oferta não está mais disponível.' };
        if (entry.owned) return { ok: false as const, error: `Você já tem ${def.name}.` };
        const bal = d.balance(uid);
        if (bal < o.price) return { ok: false as const, error: `Custa ${o.price} Ego Shards (você tem ${bal}).` };
        // marca a oferta antes de entregar: um segundo pedido igual para aqui e não cobra
        if (!db.prepare('UPDATE weekly_offer SET purchased_at = ? WHERE id = ? AND purchased_at IS NULL').run(d.now(), o.id).changes) return { ok: false as const, error: 'Você já comprou essa oferta.' };
        const got = d.premium.deliverPaid(uid, def.id, o.price, 'loja-semanal', `loja semanal: ${def.name}`);
        if (!got) throw new Error(`Você já tem ${def.name}.`);
        return { ok: true as const, balance: got.balance, item: def, equipped: got.equipped, kindLabel: COSMETIC_KIND_LABEL[def.kind] };
      });
    },

    resetPreview(actor) {
      if (!store.isDev(actor)) return { ok: false, error: 'Só a conta de dev pode resetar a rotação semanal.' };
      const rot = store.rotation();
      return { ok: true, rotationId: rot.id, accounts: (accountsStmt.get(rot.id) as { n: number }).n };
    },

    reset(actor, expected) {
      if (!store.isDev(actor)) return { ok: false, error: 'Só a conta de dev pode resetar a rotação semanal.' };
      return d.tx(() => {
        const now = d.now();
        const cur = rotationRow(now);
        // confirmação velha (duplo clique, duas abas): a rotação já foi trocada
        if (expected !== undefined && expected !== cur.id) return { ok: false as const, error: 'A rotação já foi trocada. Confira a loja de novo antes de resetar.' };
        const accounts = (accountsStmt.get(cur.id) as { n: number }).n;
        if (!closeRot.run(now, actor, cur.id).changes) return { ok: false as const, error: 'A rotação já foi trocada.' };
        const end = weeklyWindow(now, store.config().rotation).end;
        const next = Number(insRot.run(now, end, 'reset', cur.id, actor, now).lastInsertRowid);
        db.prepare('INSERT INTO weekly_reset_log (actor, prev_rotation, new_rotation, accounts, created_at) VALUES (?, ?, ?, ?, ?)').run(actor, cur.id, next, accounts, now);
        d.audit?.(actor, 'loja-semanal-reset', { prev: cur.id, next, accounts });
        return { ok: true as const, prev: cur.id, next, accounts };
      });
    },
  };
  return store;
}
