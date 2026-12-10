// Passe de Batalha (temporadas, XP do passe, trilha premium e resgates). Mesmo estado no site e no bot (/passe).
//
// - Temporada fica em RASCUNHO até estar completa (passSeasonProblems vazio) e a staff publicar. Duas temporadas
//   publicadas não podem se sobrepor. Publicada não muda mais (só despublica antes de começar).
// - XP do passe vem dos eventos de progressão (missions.applyEvent, missão concluída, bloco de RP): onEvent grava
//   (discord_id, ref) em pass_xp_event com a temporada ATIVA no momento. O mesmo evento reprocessado não soma de
//   novo, e o XP para no nível 50. XP de personagem é outro sistema (xp_ledger) e não muda aqui.
// - Premium: débito no currency_ledger + premium_at na mesma transação (BEGIN IMMEDIATE). O UPDATE só passa com
//   premium_at nulo: clique duplo ou compra simultânea pelo Perfil e pela loja nunca cobra duas vezes. A compra
//   libera de uma vez as recompensas premium dos níveis já alcançados.
// - Resgate: (temporada, conta, nível, trilha) é chave primária de pass_claim; a gravação e a entrega acontecem na
//   mesma transação (se a entrega falhar, o resgate não fica marcado). Depois do fim, os níveis já desbloqueados
//   continuam resgatáveis por `claimDays` dias.

import type { DatabaseSync } from 'node:sqlite';
import {
  GEAR_SLOTS,
  PASS_DEFAULT_BANDS,
  PASS_DEFAULT_CLAIM_DAYS,
  PASS_DEFAULT_PRICE,
  PASS_LEVELS,
  PASS_LIMITS,
  PASS_XP_DEFAULT,
  passLevelOf,
  passRewardLabel,
  passRewardProblem,
  passSeasonProblems,
  passXpFor,
  passXpForLevel,
  type PassReward,
  type PassSeasonData,
  type PassSeasonStatus,
  type PassTrack,
  type PassXpConfig,
} from '@ego/content';

export const PASS_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS pass_season (
     id TEXT PRIMARY KEY,
     status TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     published_at INTEGER,
     published_by TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS pass_progress (
     season_id TEXT NOT NULL,
     discord_id TEXT NOT NULL,
     xp INTEGER NOT NULL DEFAULT 0,
     premium_at INTEGER,
     premium_price INTEGER,
     premium_source TEXT,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (season_id, discord_id)
   )`,
  // um evento de progressão só dá XP de passe uma vez (e fica na temporada em que aconteceu)
  `CREATE TABLE IF NOT EXISTS pass_xp_event (
     discord_id TEXT NOT NULL,
     ref TEXT NOT NULL,
     season_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     xp INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, ref)
   )`,
  `CREATE TABLE IF NOT EXISTS pass_claim (
     season_id TEXT NOT NULL,
     discord_id TEXT NOT NULL,
     level INTEGER NOT NULL,
     track TEXT NOT NULL,
     reward TEXT NOT NULL,
     claimed_at INTEGER NOT NULL,
     PRIMARY KEY (season_id, discord_id, level, track)
   )`,
];

export type PassRewardState = 'resgatado' | 'disponivel' | 'bloqueado' | 'premium' | 'vazio' | 'expirado';

export interface PassLevelView {
  level: number;
  free: { reward: PassReward | null; label: string; state: PassRewardState };
  premium: { reward: PassReward | null; label: string; state: PassRewardState };
}

export interface PassSeasonInfo {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  claimUntil: number;
  premiumPrice: number;
  /** ativa = soma XP e vende premium · resgate = acabou, só resgata o que já foi desbloqueado. */
  phase: 'ativa' | 'resgate';
}

export interface PassView {
  season: PassSeasonInfo | null;
  /** Próxima temporada publicada (quando não há uma ativa). */
  next: { id: string; name: string; startsAt: number } | null;
  level: number;
  xp: number;
  into: number;
  need: number;
  max: boolean;
  premium: boolean;
  premiumAt: number | null;
  /** Premium à venda agora (temporada ativa e conta ainda sem premium). */
  canBuy: boolean;
  levels: PassLevelView[];
  claimable: { free: number; premium: number };
  /** Recompensas premium que seriam liberadas na hora pela compra (níveis já alcançados). */
  premiumUnlockNow: number;
  balance: number;
  /** A conta tem ficha (sem ficha não progride nem resgata). */
  hasChar: boolean;
}

export interface SeasonRow {
  id: string;
  status: PassSeasonStatus;
  data: PassSeasonData;
  problems: string[];
  publishedAt: number | null;
  publishedBy: string | null;
}

type Fail = { ok: false; error: string };

export interface PassStore {
  // ---------- staff ----------
  seasons(): SeasonRow[];
  season(id: string): SeasonRow | null;
  /** Cria (rascunho, com os padrões) ou altera um rascunho. */
  saveSeason(id: string, patch: Partial<PassSeasonData>): { ok: true; season: SeasonRow } | Fail;
  setReward(id: string, track: PassTrack, level: number, reward: PassReward | null): { ok: true; season: SeasonRow } | Fail;
  /** Importa uma temporada inteira (JSON) como rascunho. */
  importSeason(id: string, raw: unknown): { ok: true; season: SeasonRow } | Fail;
  publish(id: string, staffId: string): { ok: true; season: SeasonRow } | Fail;
  /** Volta para rascunho (só antes de começar). */
  unpublish(id: string): { ok: true; season: SeasonRow } | Fail;
  deleteDraft(id: string): { ok: true } | Fail;
  xpConfig(): PassXpConfig;
  setXp(key: keyof PassXpConfig, value: number): PassXpConfig;

  // ---------- jogo ----------
  /** Temporada que soma XP agora (publicada, início ≤ agora < fim). */
  active(now?: number): SeasonRow | null;
  /** Evento de progressão (chamado pelo serviço de progressão). Idempotente por (conta, ref). */
  onEvent(discordId: string, ref: string, kind: string, stats?: Record<string, number | undefined>): number;
  view(discordId: string): PassView;
  /** Compra a trilha premium da temporada ativa com Ego Shards. `seasonId` = a temporada que a página mostrou. */
  buyPremium(discordId: string, seasonId?: string): { ok: true; balance: number; unlocked: number; season: string } | Fail;
  claim(discordId: string, level: number, track: PassTrack): { ok: true; reward: PassReward; label: string; note?: string } | Fail;
  claimAll(discordId: string): { ok: true; claimed: { level: number; track: PassTrack; label: string }[] } | Fail;
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  hasChar(discordId: string): boolean;
  balance(discordId: string): number;
  /** Débito/crédito de Shards no currency_ledger (dentro da transação; saldo já conferido). */
  ledger(discordId: string, delta: number, balance: number, reason: string): void;
  /** Entrega a recompensa (dentro da transação). Lança erro se não der: o resgate é desfeito. Devolve uma nota opcional. */
  deliver(discordId: string, reward: PassReward, ref: string, reason: string): string | undefined;
}

const XP_KEY = 'pass.xp';
const ID_RE = /^[a-z0-9-]{1,30}$/;
const DAY = 86_400_000;

function blankSeason(now: number): PassSeasonData {
  return { name: '', startsAt: now, endsAt: now + 56 * DAY, premiumPrice: PASS_DEFAULT_PRICE, xpBands: PASS_DEFAULT_BANDS.map((b) => ({ ...b })), rewards: { free: {}, premium: {} }, claimDays: PASS_DEFAULT_CLAIM_DAYS };
}

const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : NaN);

/** Normaliza o que veio de fora (JSON importado ou banco): mantém só campos conhecidos. */
function cleanSeason(raw: unknown, base: PassSeasonData): PassSeasonData | string {
  const r = (raw ?? {}) as Partial<PassSeasonData> & { startsAt?: unknown; endsAt?: unknown };
  const out: PassSeasonData = { ...base, rewards: { free: { ...base.rewards.free }, premium: { ...base.rewards.premium } }, xpBands: base.xpBands.map((b) => ({ ...b })) };
  if (r.name !== undefined) out.name = String(r.name).slice(0, 60);
  const date = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : int(v));
  if (r.startsAt !== undefined) out.startsAt = date(r.startsAt);
  if (r.endsAt !== undefined) out.endsAt = date(r.endsAt);
  if (r.premiumPrice !== undefined) out.premiumPrice = int(r.premiumPrice);
  if (r.claimDays !== undefined) out.claimDays = int(r.claimDays);
  if (r.xpBands !== undefined) {
    if (!Array.isArray(r.xpBands)) return 'xpBands precisa ser uma lista';
    out.xpBands = r.xpBands.map((b) => ({ upTo: int((b as { upTo?: unknown })?.upTo), xp: int((b as { xp?: unknown })?.xp) }));
  }
  if (r.rewards !== undefined) {
    for (const track of ['free', 'premium'] as PassTrack[]) {
      const src: unknown = (r.rewards as Record<string, unknown>)?.[track];
      if (src === undefined) continue;
      if (typeof src !== 'object' || src === null) return `rewards.${track} precisa ser um objeto { "nível": recompensa }`;
      out.rewards[track] = {};
      for (const [k, v] of Object.entries(src as Record<string, unknown>) as [string, unknown][]) {
        const lv = Number(k);
        if (!Number.isInteger(lv) || lv < 1 || lv > PASS_LEVELS) return `rewards.${track}: nível "${k}" fora de 1–${PASS_LEVELS}`;
        if (v === null) continue;
        const e = passRewardProblem(v);
        if (e) return `rewards.${track}.${lv}: ${e}`;
        out.rewards[track][lv] = v as PassReward;
      }
    }
  }
  return out;
}

export function createPassStore(d: Deps): PassStore {
  const { db } = d;
  const seasonStmt = db.prepare('SELECT id, status, data, published_at AS publishedAt, published_by AS publishedBy FROM pass_season WHERE id = ?');
  const seasonsStmt = db.prepare('SELECT id, status, data, published_at AS publishedAt, published_by AS publishedBy FROM pass_season ORDER BY created_at DESC');
  const progStmt = db.prepare('SELECT xp, premium_at AS premiumAt FROM pass_progress WHERE season_id = ? AND discord_id = ?');
  const claimsStmt = db.prepare('SELECT level, track FROM pass_claim WHERE season_id = ? AND discord_id = ?');
  const insClaim = db.prepare('INSERT OR IGNORE INTO pass_claim (season_id, discord_id, level, track, reward, claimed_at) VALUES (?, ?, ?, ?, ?, ?)');
  const insXpEvent = db.prepare('INSERT OR IGNORE INTO pass_xp_event (discord_id, ref, season_id, kind, xp, created_at) VALUES (?, ?, ?, ?, ?, ?)');

  type Raw = { id: string; status: string; data: string; publishedAt: number | null; publishedBy: string | null };
  const toRow = (r: Raw): SeasonRow => {
    const parsed = cleanSeason(JSON.parse(r.data), blankSeason(0));
    const data = typeof parsed === 'string' ? blankSeason(0) : parsed;
    return { id: r.id, status: r.status as PassSeasonStatus, data, problems: passSeasonProblems(data), publishedAt: r.publishedAt, publishedBy: r.publishedBy };
  };
  const get = (id: string) => {
    const r = seasonStmt.get(id) as Raw | undefined;
    return r ? toRow(r) : null;
  };
  const all = () => (seasonsStmt.all() as Raw[]).map(toRow);
  const claimUntil = (s: SeasonRow) => s.data.endsAt + s.data.claimDays * DAY;

  const writeData = (id: string, data: PassSeasonData) => {
    const t = d.now();
    db.prepare('INSERT INTO pass_season (id, status, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(id, 'rascunho', JSON.stringify(data), t, t);
  };

  const editable = (id: string): SeasonRow | Fail | null => {
    if (!ID_RE.test(id)) return { ok: false, error: 'Id da temporada: letras minúsculas, números e hífen (até 30).' };
    const cur = get(id);
    if (cur && cur.status === 'publicada') return { ok: false, error: 'Temporada publicada não muda. Despublique antes de começar, se precisar.' };
    return cur;
  };

  const levelOf = (s: SeasonRow, xp: number) => passLevelOf(s.data.xpBands, xp);
  const cap = (s: SeasonRow) => passXpForLevel(s.data.xpBands, PASS_LEVELS);

  /** Temporada que o jogador vê: a ativa ou, depois do fim, a que ainda está no período de resgate. */
  const current = (now: number): (SeasonRow & { phase: 'ativa' | 'resgate' }) | null => {
    const pub = all().filter((s) => s.status === 'publicada');
    const act = pub.find((s) => s.data.startsAt <= now && now < s.data.endsAt);
    if (act) return { ...act, phase: 'ativa' };
    const grace = pub.filter((s) => s.data.endsAt <= now && now < claimUntil(s)).sort((a, b) => b.data.endsAt - a.data.endsAt)[0];
    return grace ? { ...grace, phase: 'resgate' } : null;
  };

  const progress = (sid: string, uid: string) => (progStmt.get(sid, uid) as { xp: number; premiumAt: number | null } | undefined) ?? { xp: 0, premiumAt: null };

  /** Estado de cada recompensa para a conta. */
  function levels(s: SeasonRow, uid: string, level: number, premium: boolean, open: boolean): PassLevelView[] {
    const claimed = new Set((claimsStmt.all(s.id, uid) as { level: number; track: string }[]).map((c) => `${c.level}:${c.track}`));
    const state = (lv: number, track: PassTrack, r: PassReward | null): PassRewardState => {
      if (!r) return 'vazio';
      if (claimed.has(`${lv}:${track}`)) return 'resgatado';
      if (lv > level) return 'bloqueado';
      if (track === 'premium' && !premium) return 'premium';
      return open ? 'disponivel' : 'expirado';
    };
    const out: PassLevelView[] = [];
    for (let lv = 1; lv <= PASS_LEVELS; lv++) {
      const f = s.data.rewards.free[lv] ?? null;
      const p = s.data.rewards.premium[lv] ?? null;
      out.push({ level: lv, free: { reward: f, label: passRewardLabel(f), state: state(lv, 'free', f) }, premium: { reward: p, label: passRewardLabel(p), state: state(lv, 'premium', p) } });
    }
    return out;
  }

  function claimOne(uid: string, s: SeasonRow, lv: number, track: PassTrack): { ok: true; reward: PassReward; label: string; note?: string } | Fail {
    const reward = s.data.rewards[track][lv];
    if (!reward) return { ok: false, error: `O nível ${lv} não tem recompensa nessa trilha.` };
    const p = progress(s.id, uid);
    if (levelOf(s, p.xp).level < lv) return { ok: false, error: `Chegue ao nível ${lv} do passe para resgatar.` };
    if (track === 'premium' && !p.premiumAt) return { ok: false, error: 'Recompensa da trilha premium: ative o Passe Premium para resgatar.' };
    if (!insClaim.run(s.id, uid, lv, track, JSON.stringify(reward), d.now()).changes) return { ok: false, error: 'Essa recompensa já foi resgatada.' };
    const label = passRewardLabel(reward);
    const note = d.deliver(uid, reward, `passe:${s.id}:${lv}:${track}`, `passe ${s.data.name} · nível ${lv} (${track === 'premium' ? 'premium' : 'gratuita'})`);
    return { ok: true, reward, label, note };
  }

  const store: PassStore = {
    seasons: all,
    season: get,

    saveSeason(id, patch) {
      return d.tx(() => {
        const cur = editable(id);
        if (cur && 'ok' in cur) return cur;
        const next = cleanSeason(patch, cur?.data ?? blankSeason(d.now()));
        if (typeof next === 'string') return { ok: false as const, error: next };
        writeData(id, next);
        return { ok: true as const, season: get(id)! };
      });
    },

    setReward(id, track, level, reward) {
      return d.tx(() => {
        const cur = editable(id);
        if (cur && 'ok' in cur) return cur;
        if (!cur) return { ok: false as const, error: 'Temporada não existe. Crie com /admin passe-temporada.' };
        if (!Number.isInteger(level) || level < 1 || level > PASS_LEVELS) return { ok: false as const, error: `Nível de 1 a ${PASS_LEVELS}.` };
        if (reward) {
          const e = passRewardProblem(reward);
          if (e) return { ok: false as const, error: e };
          cur.data.rewards[track][level] = reward;
        } else delete cur.data.rewards[track][level];
        writeData(id, cur.data);
        return { ok: true as const, season: get(id)! };
      });
    },

    importSeason(id, raw) {
      return d.tx(() => {
        const cur = editable(id);
        if (cur && 'ok' in cur) return cur;
        const next = cleanSeason(raw, blankSeason(d.now()));
        if (typeof next === 'string') return { ok: false as const, error: next };
        writeData(id, next);
        return { ok: true as const, season: get(id)! };
      });
    },

    publish(id, staffId) {
      return d.tx(() => {
        const s = get(id);
        if (!s) return { ok: false as const, error: 'Temporada não existe.' };
        if (s.status === 'publicada') return { ok: false as const, error: 'Já está publicada.' };
        if (s.problems.length) return { ok: false as const, error: `Temporada incompleta (fica em rascunho):\n• ${s.problems.slice(0, 8).join('\n• ')}` };
        if (s.data.endsAt <= d.now()) return { ok: false as const, error: 'O fim da temporada já passou.' };
        const clash = all().find((o) => o.status === 'publicada' && o.data.startsAt < s.data.endsAt && s.data.startsAt < o.data.endsAt);
        if (clash) return { ok: false as const, error: `Conflita com a temporada publicada "${clash.data.name}" (${clash.id}).` };
        db.prepare("UPDATE pass_season SET status = 'publicada', published_at = ?, published_by = ?, updated_at = ? WHERE id = ?").run(d.now(), staffId, d.now(), id);
        return { ok: true as const, season: get(id)! };
      });
    },

    unpublish(id) {
      return d.tx(() => {
        const s = get(id);
        if (!s) return { ok: false as const, error: 'Temporada não existe.' };
        if (s.status !== 'publicada') return { ok: false as const, error: 'Já está em rascunho.' };
        if (s.data.startsAt <= d.now()) return { ok: false as const, error: 'A temporada já começou: não dá para voltar para rascunho.' };
        db.prepare("UPDATE pass_season SET status = 'rascunho', published_at = NULL, published_by = NULL, updated_at = ? WHERE id = ?").run(d.now(), id);
        return { ok: true as const, season: get(id)! };
      });
    },

    deleteDraft(id) {
      const s = get(id);
      if (!s) return { ok: false, error: 'Temporada não existe.' };
      if (s.status !== 'rascunho') return { ok: false, error: 'Só rascunho pode ser apagado.' };
      db.prepare("DELETE FROM pass_season WHERE id = ? AND status = 'rascunho'").run(id);
      return { ok: true };
    },

    xpConfig() {
      const raw = d.getSetting(XP_KEY);
      const out: PassXpConfig = { ...PASS_XP_DEFAULT };
      if (raw)
        try {
          const j = JSON.parse(raw) as Record<string, unknown>;
          for (const k of Object.keys(PASS_XP_DEFAULT) as (keyof PassXpConfig)[]) {
            const v = int(j[k]);
            if (Number.isFinite(v)) out[k] = Math.max(0, Math.min(PASS_LIMITS.bandXp, v));
          }
        } catch {
          /* padrão */
        }
      return out;
    },

    setXp(key, value) {
      const c = store.xpConfig();
      if (key in c) c[key] = Math.max(0, Math.min(PASS_LIMITS.bandXp, Math.trunc(value)));
      d.setSetting(XP_KEY, JSON.stringify(c));
      return c;
    },

    active(now = d.now()) {
      return all().find((s) => s.status === 'publicada' && s.data.startsAt <= now && now < s.data.endsAt) ?? null;
    },

    onEvent(uid, ref, kind, stats = {}) {
      return d.tx(() => {
        const now = d.now();
        const s = store.active(now);
        if (!s) return 0;
        const gain = passXpFor(store.xpConfig(), kind, stats);
        if (gain <= 0) return 0;
        if (!insXpEvent.run(uid, ref, s.id, kind, gain, now).changes) return 0;
        const max = cap(s);
        db.prepare(
          'INSERT INTO pass_progress (season_id, discord_id, xp, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(season_id, discord_id) DO UPDATE SET xp = MIN(?, pass_progress.xp + ?), updated_at = excluded.updated_at',
        ).run(s.id, uid, Math.min(max, gain), now, max, gain);
        return gain;
      });
    },

    view(uid) {
      const now = d.now();
      const s = current(now);
      const hasChar = d.hasChar(uid);
      const balance = d.balance(uid);
      if (!s) {
        const next = all()
          .filter((x) => x.status === 'publicada' && x.data.startsAt > now)
          .sort((a, b) => a.data.startsAt - b.data.startsAt)[0];
        return { season: null, next: next ? { id: next.id, name: next.data.name, startsAt: next.data.startsAt } : null, level: 1, xp: 0, into: 0, need: 0, max: false, premium: false, premiumAt: null, canBuy: false, levels: [], claimable: { free: 0, premium: 0 }, premiumUnlockNow: 0, balance, hasChar };
      }
      const p = progress(s.id, uid);
      const lv = levelOf(s, p.xp);
      const open = hasChar && now < claimUntil(s);
      const ls = levels(s, uid, lv.level, !!p.premiumAt, open);
      const claimable = { free: ls.filter((x) => x.free.state === 'disponivel').length, premium: ls.filter((x) => x.premium.state === 'disponivel').length };
      return {
        season: { id: s.id, name: s.data.name, startsAt: s.data.startsAt, endsAt: s.data.endsAt, claimUntil: claimUntil(s), premiumPrice: s.data.premiumPrice, phase: s.phase },
        next: null,
        level: lv.level,
        xp: p.xp,
        into: lv.into,
        need: lv.need,
        max: lv.max,
        premium: !!p.premiumAt,
        premiumAt: p.premiumAt,
        canBuy: s.phase === 'ativa' && !p.premiumAt && hasChar,
        levels: ls,
        claimable,
        premiumUnlockNow: p.premiumAt ? 0 : ls.filter((x) => x.premium.state === 'premium').length,
        balance,
        hasChar,
      };
    },

    buyPremium(uid, seasonId) {
      return d.tx(() => {
        const now = d.now();
        const s = store.active(now);
        if (!s) return { ok: false as const, error: 'Não há temporada ativa do Passe de Batalha agora.' };
        if (seasonId && seasonId !== s.id) return { ok: false as const, error: 'A temporada mudou. Recarregue a página.' };
        if (!d.hasChar(uid)) return { ok: false as const, error: 'Crie sua ficha (/ficha) antes de ativar o passe.' };
        const p = progress(s.id, uid);
        if (p.premiumAt) return { ok: false as const, error: 'O Passe Premium desta temporada já está ativo.' };
        const price = s.data.premiumPrice;
        const bal = d.balance(uid);
        if (bal < price) return { ok: false as const, error: `O Passe Premium custa ${price} Ego Shards (você tem ${bal}).` };
        // só passa com premium_at nulo: a segunda compra (clique duplo, Perfil + loja ao mesmo tempo) não cobra
        db.prepare('INSERT OR IGNORE INTO pass_progress (season_id, discord_id, xp, updated_at) VALUES (?, ?, 0, ?)').run(s.id, uid, now);
        const upd = db.prepare('UPDATE pass_progress SET premium_at = ?, premium_price = ?, premium_source = ?, updated_at = ? WHERE season_id = ? AND discord_id = ? AND premium_at IS NULL').run(now, price, 'shards', now, s.id, uid);
        if (!upd.changes) return { ok: false as const, error: 'O Passe Premium desta temporada já está ativo.' };
        d.ledger(uid, -price, bal - price, `Passe de Batalha Premium: ${s.data.name}`);
        const lv = levelOf(s, p.xp).level;
        let unlocked = 0;
        for (let l = 1; l <= lv; l++) if (s.data.rewards.premium[l]) unlocked++;
        return { ok: true as const, balance: bal - price, unlocked, season: s.id };
      });
    },

    claim(uid, level, track) {
      return d.tx(() => {
        const s = current(d.now());
        if (!s) return { ok: false as const, error: 'Não há temporada do passe para resgatar agora.' };
        if (!d.hasChar(uid)) return { ok: false as const, error: 'Crie sua ficha (/ficha) para resgatar.' };
        if (track !== 'free' && track !== 'premium') return { ok: false as const, error: 'Trilha inválida.' };
        return claimOne(uid, s, Math.trunc(level), track);
      });
    },

    claimAll(uid) {
      return d.tx(() => {
        const s = current(d.now());
        if (!s) return { ok: false as const, error: 'Não há temporada do passe para resgatar agora.' };
        if (!d.hasChar(uid)) return { ok: false as const, error: 'Crie sua ficha (/ficha) para resgatar.' };
        const v = store.view(uid);
        const claimed: { level: number; track: PassTrack; label: string }[] = [];
        for (const l of v.levels)
          for (const track of ['free', 'premium'] as PassTrack[])
            if (l[track].state === 'disponivel') {
              const r = claimOne(uid, s, l.level, track);
              if (r.ok) claimed.push({ level: l.level, track, label: r.label + (r.note ? ` (${r.note})` : '') });
            }
        if (!claimed.length) return { ok: false as const, error: 'Nenhuma recompensa disponível para resgatar.' };
        return { ok: true as const, claimed };
      });
    },
  };
  return store;
}

/** Espaço sorteado para recompensa de equipamento sem espaço fixo (goleiro pode receber luvas). */
export function passItemSlot(rng: () => number, keeper: boolean) {
  const slots = GEAR_SLOTS.filter((s) => keeper || s !== 'luvas');
  return slots[Math.floor(rng() * slots.length)];
}
