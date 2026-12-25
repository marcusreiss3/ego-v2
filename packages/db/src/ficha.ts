// Criação de ficha guiada (bot): rascunho salvo a cada passo, giros iniciais de linhagem, envio para análise
// e reserva de aparência (personagem + obra). O rascunho sobrevive a reinícios; os giros nunca são apagados
// pelo jogador (cancelar não devolve giro).

import type { DatabaseSync } from 'node:sqlite';
import { allLineages, getTrait, rollLineage, rollTrait, updatePity, type PityState, type Rarity } from '@ego/content';

export const FICHA_STEPS = ['nome', 'idade', 'sexo', 'linhagem', 'traco', 'aparencia'] as const;
export type FichaStep = (typeof FICHA_STEPS)[number] | 'revisao';
export type Sex = 'masculino' | 'feminino';

export const FICHA_RULES = {
  nameMin: 2,
  nameMax: 30,
  ageMin: 12,
  ageMax: 16,
  /** Giros de linhagem na criação (por jogador, para sempre: cancelar não devolve). */
  rolls: 3,
  /** Imagem da aparência: até 8 MB. */
  imageMaxBytes: 8 * 1024 * 1024,
  workMax: 60,
  characterMax: 60,
  /** Troca de nome/aparência (/personagem): dias entre uma troca aprovada e o próximo pedido. */
  swapDays: 14,
} as const;

export interface Appearance {
  character: string;
  work: string;
}

/** Dados de uma ficha completa (o que vai para análise). */
export interface FichaData {
  name: string;
  age: number;
  sex: Sex;
  lineage: string;
  appearance: Appearance;
  /** Traço sorteado na criação (fichas antigas não têm). */
  trait?: string;
}

export interface FichaDraft {
  discordId: string;
  step: FichaStep;
  /** Já chegou na revisão uma vez: editar um campo volta para a revisão. */
  reviewing: boolean;
  name: string | null;
  age: number | null;
  sex: Sex | null;
  /** Linhagem aceita. */
  lineage: string | null;
  /** Último giro ainda não aceito. */
  rolled: string | null;
  /** Traço escolhido (comum a lendária vem direto do giro; mítica, da escolha entre três). */
  trait: string | null;
  appearance: Appearance | null;
  appearanceConfirmed: boolean;
  /** Preenchido pelo banco (a imagem fica numa coluna à parte). */
  hasImage: boolean;
  threadId: string | null;
  messageId: string | null;
  /** Motivo da última recusa (a ficha voltou para ajuste). */
  rejectReason: string | null;
  rejectedBy: string | null;
  createdAt: number;
  updatedAt: number;
}

export type FichaStatus = 'pendente' | 'aprovada' | 'recusada';

export interface FichaRecord {
  id: number;
  discordId: string;
  status: FichaStatus;
  data: FichaData;
  appearanceKey: string;
  reviewChannel: string | null;
  reviewMessage: string | null;
  reviewer: string | null;
  reason: string | null;
  createdAt: number;
  decidedAt: number | null;
}

export interface FichaImage {
  data: Uint8Array;
  name: string;
}

export interface FichaRoll {
  lineage: string;
  rarity: Rarity;
  position: 'linha' | 'goleiro';
  createdAt: number;
}

export type FichaResult<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Giro inicial de traço (um por jogador, para sempre). */
export interface FichaTraitRoll {
  rarity: Rarity;
  /** Traço sorteado (comum a lendária) ou escolhido (mítica). */
  trait: string | null;
  /** Mítica: as três opções. */
  choices: string[] | null;
  createdAt: number;
}

export type SwapStatus = FichaStatus | 'cancelada';

/** Pedido de troca de nome e/ou aparência de quem já tem ficha de jogo. */
export interface SwapRecord {
  id: number;
  discordId: string;
  status: SwapStatus;
  /** Novos valores (null = não muda). */
  name: string | null;
  appearance: Appearance | null;
  /** Como estava no pedido, para a staff comparar. */
  before: { name: string; appearance: Appearance | null };
  reviewChannel: string | null;
  reviewMessage: string | null;
  reviewer: string | null;
  reason: string | null;
  createdAt: number;
  decidedAt: number | null;
}

export interface SwapInput {
  name?: string;
  appearance?: Appearance;
  /** Obrigatória junto com a aparência. */
  image?: FichaImage;
}

export interface FichaWipe {
  threadId: string | null;
  reviews: { channelId: string; messageId: string }[];
}

export interface FichaStore {
  getDraft(discordId: string): FichaDraft | null;
  /** Cria o rascunho (o último giro inicial já feito volta como opção). */
  createDraft(discordId: string): FichaDraft;
  saveDraft(d: FichaDraft): void;
  deleteDraft(discordId: string): void;
  setDraftImage(discordId: string, img: FichaImage | null): void;
  draftImage(discordId: string): FichaImage | null;
  /** Rascunhos com chat aberto (para limpar chats órfãos). */
  draftThreads(): string[];
  rolls(discordId: string): FichaRoll[];
  rollsLeft(discordId: string): number;
  /** Giro inicial de traço já feito (null = ainda não girou). */
  traitRoll(discordId: string): FichaTraitRoll | null;
  /** Faz o único giro de traço; comum a lendária já vira o traço do rascunho. */
  rollTrait(discordId: string, rng?: () => number): FichaResult<{ roll: FichaTraitRoll; draft: FichaDraft }>;
  /** Mítica: escolhe um dos três traços sorteados. */
  chooseTrait(discordId: string, traitId: string): FichaResult<{ roll: FichaTraitRoll; draft: FichaDraft }>;
  /** Gasta um giro inicial e guarda o resultado como `rolled` no rascunho. */
  roll(discordId: string, position: 'linha' | 'goleiro', rng?: () => number): FichaResult<{ roll: FichaRoll; draft: FichaDraft; left: number }>;
  /** Quem já usa essa aparência (em análise ou aprovada), fora o próprio jogador. */
  appearanceTaken(a: Appearance, exceptDiscordId?: string): { discordId: string; status: FichaStatus } | null;
  /** Rascunho completo → ficha pendente (confere a aparência de novo). O rascunho é apagado. */
  submit(discordId: string): FichaResult<{ ficha: FichaRecord }>;
  get(id: number): FichaRecord | null;
  /** A imagem enviada, inteira. */
  image(id: number): FichaImage | null;
  /** A foto que aparece: o recorte do jogador ou, sem ele, a imagem inteira. */
  photo(id: number): FichaImage | null;
  /** Recorte atual e a versão da foto. */
  crop(id: number): { pos: CropPos | null; v: number };
  /** Guarda o recorte já feito (null = volta à imagem inteira). `de` é a versão em que ele foi feito: false se a foto mudou nesse meio-tempo. */
  setCrop(id: number, crop: { data: Uint8Array; pos: CropPos } | null, de: number): boolean;
  pendingOf(discordId: string): FichaRecord | null;
  /** Fichas em análise cuja mensagem não chegou ao canal da staff. */
  pendingUnposted(): FichaRecord[];
  approvedOf(discordId: string): FichaRecord | null;
  setReviewMessage(id: number, channelId: string, messageId: string): void;
  /** Aprova (só se ainda pendente) e cria a ficha de jogo. */
  approve(id: number, reviewer: string): FichaResult<{ ficha: FichaRecord }>;
  /** Recusa (só se ainda pendente): solta a aparência e devolve um rascunho na revisão para ajustar. */
  reject(id: number, reviewer: string, reason: string): FichaResult<{ ficha: FichaRecord; draft: FichaDraft }>;
  /** Apaga rascunho e fichas do jogador (staff). Com `rolls`, zera também os giros iniciais.
   *  Devolve o chat de criação e as mensagens de análise que sobraram, para o bot apagar. */
  wipe(discordId: string, opts?: { rolls?: boolean }): FichaWipe;

  // ----- troca de nome e aparência (/personagem) -----
  /** Quando o jogador pode pedir de novo (0 = já pode). Só troca aprovada conta. */
  swapReadyAt(discordId: string, now?: number): number;
  requestSwap(discordId: string, input: SwapInput, now?: number): FichaResult<{ swap: SwapRecord }>;
  getSwap(id: number): SwapRecord | null;
  swapImage(id: number): FichaImage | null;
  /** Último pedido do jogador, em qualquer estado. */
  lastSwap(discordId: string): SwapRecord | null;
  /** Pedidos em análise cuja mensagem não chegou ao canal da staff. */
  swapsUnposted(): SwapRecord[];
  setSwapMessage(id: number, channelId: string, messageId: string): void;
  /** Aprova (só se ainda pendente) e já muda a ficha de jogo e a ficha aprovada. */
  approveSwap(id: number, reviewer: string, now?: number): FichaResult<{ swap: SwapRecord }>;
  rejectSwap(id: number, reviewer: string, reason: string, now?: number): FichaResult<{ swap: SwapRecord }>;
  /** O próprio jogador desiste do pedido em análise. */
  cancelSwap(id: number, discordId: string): FichaResult<{ swap: SwapRecord }>;
}

/** Recorte da foto: canto e largura em fração da imagem original; a altura sai da proporção. */
export interface CropPos {
  x: number;
  y: number;
  w: number;
}
/** Largura ÷ altura do recorte (a moldura do portal; a do /perfil é quase igual). */
export const CROP_RATIO = 4 / 5;
export const CROP_ZOOM_MAX = 5;

/** Recorte escolhido pelo jogador. `recorte_v` muda a cada troca de foto ou recorte (troca o cache das páginas). */
export const FICHA_COLUMNS: [table: string, column: string, ddl: string][] = [
  ['ficha', 'recorte', 'ALTER TABLE ficha ADD COLUMN recorte BLOB'],
  ['ficha', 'recorte_pos', 'ALTER TABLE ficha ADD COLUMN recorte_pos TEXT'],
  ['ficha', 'recorte_v', 'ALTER TABLE ficha ADD COLUMN recorte_v INTEGER NOT NULL DEFAULT 0'],
];

export const FICHA_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS ficha_draft (
     discord_id TEXT PRIMARY KEY,
     data TEXT NOT NULL,
     image BLOB,
     image_name TEXT,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ficha_roll (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     lineage TEXT NOT NULL,
     rarity TEXT NOT NULL,
     position TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS ficha_roll_discord ON ficha_roll(discord_id)`,
  `CREATE TABLE IF NOT EXISTS ficha (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     status TEXT NOT NULL,
     data TEXT NOT NULL,
     image BLOB,
     image_name TEXT,
     appearance_key TEXT NOT NULL,
     review_channel TEXT,
     review_message TEXT,
     reviewer TEXT,
     reason TEXT,
     created_at INTEGER NOT NULL,
     decided_at INTEGER
   )`,
  // a aparência fica presa enquanto a ficha está em análise ou aprovada; recusada solta
  `CREATE UNIQUE INDEX IF NOT EXISTS ficha_appearance_live ON ficha(appearance_key) WHERE status IN ('pendente', 'aprovada')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS ficha_one_pending ON ficha(discord_id) WHERE status = 'pendente'`,
  `CREATE TABLE IF NOT EXISTS ficha_trait (
     discord_id TEXT PRIMARY KEY,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ficha_swap (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     status TEXT NOT NULL,
     data TEXT NOT NULL,
     image BLOB,
     image_name TEXT,
     appearance_key TEXT,
     review_channel TEXT,
     review_message TEXT,
     reviewer TEXT,
     reason TEXT,
     created_at INTEGER NOT NULL,
     decided_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS ficha_swap_discord ON ficha_swap(discord_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS ficha_swap_one_pending ON ficha_swap(discord_id) WHERE status = 'pendente'`,
  // a aparência nova fica reservada durante a análise (contra as fichas, a conferência é no appearanceTaken)
  `CREATE UNIQUE INDEX IF NOT EXISTS ficha_swap_appearance ON ficha_swap(appearance_key) WHERE status = 'pendente'`,
];

/** Texto comparável: sem acento, minúsculo, espaços extras fora. */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chave da aparência: personagem + obra, ignorando caixa, acento e espaços extras. */
export function appearanceKey(a: Appearance): string {
  return `${normalizeText(a.character)}|${normalizeText(a.work)}`;
}

/** Espaços extras fora (para guardar o que o jogador digitou). */
export const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Problema no nome do personagem (null = ok). */
export function fichaNameProblem(raw: string): string | null {
  const name = tidy(raw);
  if (name.length < FICHA_RULES.nameMin || name.length > FICHA_RULES.nameMax) return `O nome precisa ter de ${FICHA_RULES.nameMin} a ${FICHA_RULES.nameMax} caracteres.`;
  if (!/\p{L}/u.test(name)) return 'O nome precisa ter letras.';
  if (/[<>]/.test(name)) return 'O nome não pode ter < nem >.';
  const words = normalizeText(name).split(/[^a-z0-9]+/).filter(Boolean);
  const hit = allLineages().find((l) => words.includes(normalizeText(l.name)));
  if (hit) return `O nome não pode ter nome de linhagem (**${hit.name}**).`;
  return null;
}

/** Problema na idade (null = ok). */
export function fichaAgeProblem(raw: string): string | null {
  const t = raw.trim();
  if (!/^\d{1,3}$/.test(t)) return 'Digite só o número da idade.';
  const n = Number(t);
  if (n < FICHA_RULES.ageMin || n > FICHA_RULES.ageMax) return `A idade precisa ser de ${FICHA_RULES.ageMin} a ${FICHA_RULES.ageMax} anos.`;
  return null;
}

/** O que falta no rascunho para ir para análise. */
export function draftMissing(d: FichaDraft): FichaStep[] {
  const out: FichaStep[] = [];
  if (!d.name) out.push('nome');
  if (d.age == null) out.push('idade');
  if (!d.sex) out.push('sexo');
  if (!d.lineage) out.push('linhagem');
  if (!d.trait) out.push('traco');
  if (!d.appearance || !d.hasImage || !d.appearanceConfirmed) out.push('aparencia');
  return out;
}

/** Garantia acumulada pelos giros iniciais (mesma regra do /giro). */
export function pityFromRolls(rolls: FichaRoll[]): PityState {
  let p: PityState = { sinceLegendary: 0, sinceMythic: 0 };
  for (const r of rolls) p = updatePity(p, r.rarity);
  return p;
}

type DraftRow = { data: string; has_image: number };
type FichaRow = {
  id: number;
  discord_id: string;
  status: FichaStatus;
  data: string;
  appearance_key: string;
  review_channel: string | null;
  review_message: string | null;
  reviewer: string | null;
  reason: string | null;
  created_at: number;
  decided_at: number | null;
};

type SwapRow = Omit<FichaRow, 'status' | 'appearance_key'> & { status: SwapStatus };

const toImage = (r: { image: Uint8Array | null; image_name: string | null } | undefined): FichaImage | null =>
  r?.image && r.image_name ? { data: r.image, name: r.image_name } : null;

/**
 * Loja das fichas. `createCharacter` é chamado na aprovação (a ficha de jogo nasce aprovada).
 */
export function createFichaStore(
  db: DatabaseSync,
  hooks: {
    onApprove(discordId: string, data: FichaData, pity: PityState): void;
    /** Nome e aparência atuais da ficha de jogo (null = não tem). */
    current(discordId: string): { name: string; appearance: Appearance | null } | null;
    onSwap(discordId: string, to: Pick<SwapRecord, 'name' | 'appearance'>): void;
  },
): FichaStore {
  for (const sql of FICHA_MIGRATIONS) db.exec(sql);

  const toRecord = (r: FichaRow): FichaRecord => ({
    id: r.id,
    discordId: r.discord_id,
    status: r.status,
    data: JSON.parse(r.data) as FichaData,
    appearanceKey: r.appearance_key,
    reviewChannel: r.review_channel,
    reviewMessage: r.review_message,
    reviewer: r.reviewer,
    reason: r.reason,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  });

  const toSwap = (r: SwapRow): SwapRecord => ({
    id: r.id,
    discordId: r.discord_id,
    status: r.status,
    ...(JSON.parse(r.data) as Pick<SwapRecord, 'name' | 'appearance' | 'before'>),
    reviewChannel: r.review_channel,
    reviewMessage: r.review_message,
    reviewer: r.reviewer,
    reason: r.reason,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  });

  /** Fecha um pedido ainda pendente; roda `then` só para quem conseguiu fechar. */
  const closeSwap = (id: number, status: SwapStatus, by: string | null, reason: string | null, now: number, then?: (s: SwapRecord) => void): FichaResult<{ swap: SwapRecord }> =>
    tx(() => {
      const res = db.prepare("UPDATE ficha_swap SET status = ?, reviewer = ?, reason = ?, decided_at = ? WHERE id = ? AND status = 'pendente'").run(status, by, reason, now, id);
      const swap = store.getSwap(id);
      if (!swap) return { ok: false as const, error: 'Pedido não encontrado.' };
      if (!res.changes) return { ok: false as const, error: `Esse pedido já foi ${swap.status === 'aprovada' ? 'aprovado' : swap.status === 'recusada' ? 'recusado' : 'cancelado'}.` };
      then?.(swap);
      return { ok: true as const, swap };
    });

  const tx = <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  const store: FichaStore = {
    getDraft(discordId) {
      const r = db.prepare('SELECT data, image IS NOT NULL AS has_image FROM ficha_draft WHERE discord_id = ?').get(discordId) as DraftRow | undefined;
      if (!r) return null;
      const d = JSON.parse(r.data) as FichaDraft;
      d.hasImage = !!r.has_image;
      // rascunhos de antes da etapa de traço: o giro já feito volta sozinho
      d.trait ??= store.traitRoll(discordId)?.trait ?? null;
      return d;
    },

    createDraft(discordId) {
      const existing = store.getDraft(discordId);
      if (existing) return existing;
      const now = Date.now();
      const last = store.rolls(discordId).at(-1);
      const d: FichaDraft = {
        discordId,
        step: 'nome',
        reviewing: false,
        name: null,
        age: null,
        sex: null,
        lineage: null,
        rolled: last?.lineage ?? null,
        trait: store.traitRoll(discordId)?.trait ?? null,
        appearance: null,
        appearanceConfirmed: false,
        hasImage: false,
        threadId: null,
        messageId: null,
        rejectReason: null,
        rejectedBy: null,
        createdAt: now,
        updatedAt: now,
      };
      store.saveDraft(d);
      return d;
    },

    saveDraft(d) {
      d.updatedAt = Date.now();
      const { hasImage: _h, ...data } = d;
      db.prepare('INSERT INTO ficha_draft (discord_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(discord_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(
        d.discordId,
        JSON.stringify(data),
        d.updatedAt,
      );
    },

    deleteDraft(discordId) {
      db.prepare('DELETE FROM ficha_draft WHERE discord_id = ?').run(discordId);
    },

    setDraftImage(discordId, img) {
      db.prepare('UPDATE ficha_draft SET image = ?, image_name = ? WHERE discord_id = ?').run(img?.data ?? null, img?.name ?? null, discordId);
    },

    draftImage(discordId) {
      return toImage(db.prepare('SELECT image, image_name FROM ficha_draft WHERE discord_id = ?').get(discordId) as { image: Uint8Array | null; image_name: string | null } | undefined);
    },

    draftThreads() {
      return (db.prepare('SELECT data FROM ficha_draft').all() as { data: string }[]).map((r) => (JSON.parse(r.data) as FichaDraft).threadId).filter((x): x is string => !!x);
    },

    rolls(discordId) {
      return (db.prepare('SELECT lineage, rarity, position, created_at AS createdAt FROM ficha_roll WHERE discord_id = ? ORDER BY id').all(discordId) as unknown as FichaRoll[]).map((r) => ({ ...r }));
    },

    rollsLeft(discordId) {
      const r = db.prepare('SELECT COUNT(*) AS n FROM ficha_roll WHERE discord_id = ?').get(discordId) as { n: number };
      return Math.max(0, FICHA_RULES.rolls - r.n);
    },

    roll(discordId, position, rng = Math.random) {
      return tx(() => {
        const d = store.getDraft(discordId);
        if (!d) return { ok: false as const, error: 'Sem ficha em criação. Use /ficha.' };
        const done = store.rolls(discordId);
        if (done.length >= FICHA_RULES.rolls) return { ok: false as const, error: 'Você já usou todos os giros iniciais.' };
        const r = rollLineage(rng, position, pityFromRolls(done));
        const roll: FichaRoll = { lineage: r.lineage.id, rarity: r.rarity, position, createdAt: Date.now() };
        db.prepare('INSERT INTO ficha_roll (discord_id, lineage, rarity, position, created_at) VALUES (?, ?, ?, ?, ?)').run(discordId, roll.lineage, roll.rarity, roll.position, roll.createdAt);
        d.rolled = roll.lineage;
        store.saveDraft(d);
        return { ok: true as const, roll, draft: d, left: FICHA_RULES.rolls - done.length - 1 };
      });
    },

    traitRoll(discordId) {
      const r = db.prepare('SELECT data FROM ficha_trait WHERE discord_id = ?').get(discordId) as { data: string } | undefined;
      return r ? (JSON.parse(r.data) as FichaTraitRoll) : null;
    },

    rollTrait(discordId, rng = Math.random) {
      return tx(() => {
        const d = store.getDraft(discordId);
        if (!d) return { ok: false as const, error: 'Sem ficha em criação. Use /ficha.' };
        if (store.traitRoll(discordId)) return { ok: false as const, error: 'Você já usou o giro de traço.' };
        const r = rollTrait(rng);
        const roll: FichaTraitRoll = r.rarity === 'mitica' ? { rarity: r.rarity, trait: null, choices: r.choices, createdAt: Date.now() } : { rarity: r.rarity, trait: r.trait, choices: null, createdAt: Date.now() };
        db.prepare('INSERT INTO ficha_trait (discord_id, data, created_at) VALUES (?, ?, ?)').run(discordId, JSON.stringify(roll), roll.createdAt);
        d.trait = roll.trait;
        store.saveDraft(d);
        return { ok: true as const, roll, draft: d };
      });
    },

    chooseTrait(discordId, traitId) {
      return tx(() => {
        const d = store.getDraft(discordId);
        if (!d) return { ok: false as const, error: 'Sem ficha em criação. Use /ficha.' };
        const roll = store.traitRoll(discordId);
        if (!roll) return { ok: false as const, error: 'Gire o traço primeiro.' };
        if (roll.trait) return { ok: false as const, error: 'Seu traço já está definido.' };
        if (!roll.choices?.includes(traitId) || !getTrait(traitId)) return { ok: false as const, error: 'Esse traço não está entre as opções.' };
        roll.trait = traitId;
        db.prepare('UPDATE ficha_trait SET data = ? WHERE discord_id = ?').run(JSON.stringify(roll), discordId);
        d.trait = traitId;
        store.saveDraft(d);
        return { ok: true as const, roll, draft: d };
      });
    },

    appearanceTaken(a, exceptDiscordId) {
      const r = db
        .prepare("SELECT discord_id AS discordId, status FROM ficha WHERE appearance_key = ? AND status IN ('pendente', 'aprovada') AND discord_id != ? LIMIT 1")
        .get(appearanceKey(a), exceptDiscordId ?? '') as { discordId: string; status: FichaStatus } | undefined;
      if (r) return { ...r };
      const s = db
        .prepare("SELECT discord_id AS discordId, status FROM ficha_swap WHERE appearance_key = ? AND status = 'pendente' AND discord_id != ? LIMIT 1")
        .get(appearanceKey(a), exceptDiscordId ?? '') as { discordId: string; status: FichaStatus } | undefined;
      return s ? { ...s } : null;
    },

    submit(discordId) {
      try {
        return tx(() => {
          const d = store.getDraft(discordId);
          if (!d) return { ok: false as const, error: 'Sem ficha em criação.' };
          const missing = draftMissing(d);
          if (missing.length) return { ok: false as const, error: `Falta preencher: ${missing.join(', ')}.` };
          if (store.pendingOf(discordId)) return { ok: false as const, error: 'Você já tem uma ficha em análise.' };
          if (store.appearanceTaken(d.appearance!, discordId)) return { ok: false as const, error: 'Essa aparência já está em uso por outra ficha. Troque a aparência.' };
          const img = store.draftImage(discordId)!;
          const data: FichaData = { name: d.name!, age: d.age!, sex: d.sex!, lineage: d.lineage!, appearance: d.appearance!, trait: d.trait! };
          const res = db
            .prepare('INSERT INTO ficha (discord_id, status, data, image, image_name, appearance_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .run(discordId, 'pendente', JSON.stringify(data), img.data, img.name, appearanceKey(data.appearance), Date.now());
          store.deleteDraft(discordId);
          return { ok: true as const, ficha: store.get(Number(res.lastInsertRowid))! };
        });
      } catch (e) {
        if (String((e as Error).message).includes('UNIQUE')) return { ok: false, error: 'Essa aparência acabou de ser registrada por outra ficha. Troque a aparência.' };
        throw e;
      }
    },

    get(id) {
      const r = db.prepare('SELECT * FROM ficha WHERE id = ?').get(id) as FichaRow | undefined;
      return r ? toRecord(r) : null;
    },

    image(id) {
      return toImage(db.prepare('SELECT image, image_name FROM ficha WHERE id = ?').get(id) as { image: Uint8Array | null; image_name: string | null } | undefined);
    },

    photo(id) {
      const r = db.prepare('SELECT recorte FROM ficha WHERE id = ?').get(id) as { recorte: Uint8Array | null } | undefined;
      return r?.recorte ? { data: r.recorte, name: 'aparencia.webp' } : store.image(id);
    },

    crop(id) {
      const r = db.prepare('SELECT recorte_pos AS pos, recorte_v AS v FROM ficha WHERE id = ?').get(id) as { pos: string | null; v: number } | undefined;
      return { pos: r?.pos ? (JSON.parse(r.pos) as CropPos) : null, v: Number(r?.v ?? 0) };
    },

    setCrop(id, crop, de) {
      const r = db
        .prepare('UPDATE ficha SET recorte = ?, recorte_pos = ?, recorte_v = recorte_v + 1 WHERE id = ? AND recorte_v = ? AND image IS NOT NULL')
        .run(crop?.data ?? null, crop ? JSON.stringify(crop.pos) : null, id, de);
      return Number(r.changes) > 0;
    },

    pendingOf(discordId) {
      const r = db.prepare("SELECT * FROM ficha WHERE discord_id = ? AND status = 'pendente' ORDER BY id DESC LIMIT 1").get(discordId) as FichaRow | undefined;
      return r ? toRecord(r) : null;
    },

    pendingUnposted() {
      return (db.prepare("SELECT * FROM ficha WHERE status = 'pendente' AND review_message IS NULL ORDER BY id").all() as FichaRow[]).map(toRecord);
    },

    approvedOf(discordId) {
      const r = db.prepare("SELECT * FROM ficha WHERE discord_id = ? AND status = 'aprovada' ORDER BY id DESC LIMIT 1").get(discordId) as FichaRow | undefined;
      return r ? toRecord(r) : null;
    },

    setReviewMessage(id, channelId, messageId) {
      db.prepare('UPDATE ficha SET review_channel = ?, review_message = ? WHERE id = ?').run(channelId, messageId, id);
    },

    approve(id, reviewer) {
      return tx(() => {
        const res = db.prepare("UPDATE ficha SET status = 'aprovada', reviewer = ?, decided_at = ? WHERE id = ? AND status = 'pendente'").run(reviewer, Date.now(), id);
        const f = store.get(id);
        if (!f) return { ok: false as const, error: 'Ficha não encontrada.' };
        if (!res.changes) return { ok: false as const, error: `Essa ficha já foi ${f.status}.` };
        hooks.onApprove(f.discordId, f.data, pityFromRolls(store.rolls(f.discordId)));
        return { ok: true as const, ficha: f };
      });
    },

    reject(id, reviewer, reason) {
      return tx(() => {
        const res = db.prepare("UPDATE ficha SET status = 'recusada', reviewer = ?, reason = ?, decided_at = ? WHERE id = ? AND status = 'pendente'").run(reviewer, reason, Date.now(), id);
        const f = store.get(id);
        if (!f) return { ok: false as const, error: 'Ficha não encontrada.' };
        if (!res.changes) return { ok: false as const, error: `Essa ficha já foi ${f.status}.` };
        // volta para o jogador ajustar, já na revisão
        const now = Date.now();
        const d: FichaDraft = {
          discordId: f.discordId,
          step: 'revisao',
          reviewing: true,
          name: f.data.name,
          age: f.data.age,
          sex: f.data.sex,
          lineage: f.data.lineage,
          rolled: null,
          trait: f.data.trait ?? store.traitRoll(f.discordId)?.trait ?? null,
          appearance: f.data.appearance,
          appearanceConfirmed: true,
          hasImage: false,
          threadId: null,
          messageId: null,
          rejectReason: reason,
          rejectedBy: reviewer,
          createdAt: now,
          updatedAt: now,
        };
        store.saveDraft(d);
        const img = store.image(id);
        if (img) store.setDraftImage(f.discordId, img);
        return { ok: true as const, ficha: store.get(id)!, draft: store.getDraft(f.discordId)! };
      });
    },

    wipe(discordId, opts = {}) {
      const threadId = store.getDraft(discordId)?.threadId ?? null;
      const reviews = ['ficha', 'ficha_swap'].flatMap((t) =>
        (
          db
            .prepare(`SELECT review_channel AS channelId, review_message AS messageId FROM ${t} WHERE discord_id = ? AND review_channel IS NOT NULL AND review_message IS NOT NULL`)
            .all(discordId) as { channelId: string; messageId: string }[]
        ).map((r) => ({ channelId: r.channelId, messageId: r.messageId })),
      );
      db.prepare('DELETE FROM ficha_swap WHERE discord_id = ?').run(discordId);
      db.prepare('DELETE FROM ficha_draft WHERE discord_id = ?').run(discordId);
      db.prepare('DELETE FROM ficha WHERE discord_id = ?').run(discordId);
      if (opts.rolls) {
        db.prepare('DELETE FROM ficha_roll WHERE discord_id = ?').run(discordId);
        db.prepare('DELETE FROM ficha_trait WHERE discord_id = ?').run(discordId);
      }
      return { threadId, reviews };
    },

    swapReadyAt(discordId, now = Date.now()) {
      const r = db.prepare("SELECT decided_at AS at FROM ficha_swap WHERE discord_id = ? AND status = 'aprovada' ORDER BY id DESC LIMIT 1").get(discordId) as { at: number } | undefined;
      const at = r ? Number(r.at) + FICHA_RULES.swapDays * 86_400_000 : 0;
      return at > now ? at : 0;
    },

    requestSwap(discordId, input, now = Date.now()) {
      return tx(() => {
        const fail = (error: string) => ({ ok: false as const, error });
        const cur = hooks.current(discordId);
        if (!cur) return fail('Você ainda não tem ficha aprovada.');
        if (store.lastSwap(discordId)?.status === 'pendente') return fail('Você já tem um pedido em análise.');
        if (store.swapReadyAt(discordId, now)) return fail(`Só dá para trocar uma vez a cada ${FICHA_RULES.swapDays} dias.`);
        const name = input.name === undefined ? null : tidy(input.name);
        const appearance = input.appearance ? { character: tidy(input.appearance.character), work: tidy(input.appearance.work) } : null;
        if (name === null && !appearance) return fail('Nada para trocar.');
        if (name !== null) {
          const prob = fichaNameProblem(name);
          if (prob) return fail(prob);
          if (name === cur.name) return fail('Esse já é o nome do seu personagem.');
        }
        if (appearance) {
          if (appearance.character.length < 2 || appearance.work.length < 2) return fail('Preencha o personagem e a obra.');
          if (!input.image) return fail('Envie a imagem da aparência nova.');
          // a foto mora na ficha aprovada: personagem de antes do /ficha guiado não tem onde guardar
          if (!store.approvedOf(discordId)) return fail('Seu personagem é de antes das fichas com imagem, então só dá para mudar o nome por aqui. Fale com a staff.');
          if (store.appearanceTaken(appearance, discordId)) return fail('Essa aparência já está em uso por outra ficha.');
        }
        const img = appearance ? input.image! : null;
        const res = db
          .prepare('INSERT INTO ficha_swap (discord_id, status, data, image, image_name, appearance_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(discordId, 'pendente', JSON.stringify({ name, appearance, before: cur }), img?.data ?? null, img?.name ?? null, appearance ? appearanceKey(appearance) : null, now);
        return { ok: true as const, swap: store.getSwap(Number(res.lastInsertRowid))! };
      });
    },

    getSwap(id) {
      const r = db.prepare('SELECT * FROM ficha_swap WHERE id = ?').get(id) as SwapRow | undefined;
      return r ? toSwap(r) : null;
    },

    swapImage(id) {
      return toImage(db.prepare('SELECT image, image_name FROM ficha_swap WHERE id = ?').get(id) as { image: Uint8Array | null; image_name: string | null } | undefined);
    },

    lastSwap(discordId) {
      const r = db.prepare('SELECT * FROM ficha_swap WHERE discord_id = ? ORDER BY id DESC LIMIT 1').get(discordId) as SwapRow | undefined;
      return r ? toSwap(r) : null;
    },

    swapsUnposted() {
      return (db.prepare("SELECT * FROM ficha_swap WHERE status = 'pendente' AND review_message IS NULL ORDER BY id").all() as SwapRow[]).map(toSwap);
    },

    setSwapMessage(id, channelId, messageId) {
      db.prepare('UPDATE ficha_swap SET review_channel = ?, review_message = ? WHERE id = ?').run(channelId, messageId, id);
    },

    approveSwap(id, reviewer, now = Date.now()) {
      return closeSwap(id, 'aprovada', reviewer, null, now, (s) => {
        const f = store.approvedOf(s.discordId);
        if (f) {
          const data: FichaData = { ...f.data, name: s.name ?? f.data.name, appearance: s.appearance ?? f.data.appearance };
          db.prepare('UPDATE ficha SET data = ?, appearance_key = ? WHERE id = ?').run(JSON.stringify(data), appearanceKey(data.appearance), f.id);
          const img = s.appearance ? store.swapImage(id) : null;
          if (img) db.prepare('UPDATE ficha SET image = ?, image_name = ?, recorte = NULL, recorte_pos = NULL, recorte_v = recorte_v + 1 WHERE id = ?').run(img.data, img.name, f.id);
        }
        hooks.onSwap(s.discordId, s);
      });
    },

    rejectSwap: (id, reviewer, reason, now = Date.now()) => closeSwap(id, 'recusada', reviewer, reason, now),

    cancelSwap(id, discordId) {
      if (store.getSwap(id)?.discordId !== discordId) return { ok: false, error: 'Pedido não encontrado.' };
      return closeSwap(id, 'cancelada', null, null, Date.now());
    },
  };
  return store;
}

