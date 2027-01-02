// Banco de dados (docs/PLANO.md seção 13, fase 6): ficha do jogador, histórico de partidas, grind e progressão.
// Na hospedagem é Postgres; no PC, o SQLite embutido do Node (banco.ts). O SQL é escrito uma vez, em SQLite, e
// postgres/dialeto.ts traduz. A interface `Repo` é o que o resto do projeto usa.
//
// Progressão (XP de personagem, RP, missões, treinamento especializado, maestria e builds) fica em
// `repo.progress` (src/progress/). Toda recompensa de XP passa por lá e fica no xp_ledger.

import { comLeitura } from './leitura';
import { createHash, randomBytes } from 'node:crypto';
import {
  getLineage,
  rollLineage,
  applyPolish,
  applyUpgrade,
  areaReached,
  canPolish,
  canUseCrystal,
  dismantleYield,
  FUSE_COST,
  fuseInto,
  gearSummary,
  itemScore,
  polishCost,
  reforge,
  reforgeCost,
  upgradeChance,
  upgradeCost,
  MAX_PLUS,
  SLOTS,
  CHECKIN_REWARD,
  MAX_RESONANCE,
  SPIN_COST,
  SPIN10_COST,
  FLOW_DUPLICATE_REFUND,
  FLOW_ROLL_COST,
  FLOW_ROLL10_COST,
  FLOW_UNLOCK_LEVEL,
  MAX_TRAIT_SLOTS,
  traitSlotCost,
  TRAIT_REROLL_COST,
  getFlow,
  getTrait,
  rollFlow,
  allLineages,
  rollItem,
  FLOWS,
  AREAS,
  GEAR_SLOTS,
  MATERIAL_LABEL,
  MAX_LEVEL,
  MASTERY_MAX,
  masteryForLevel,
  masteryRewardsUpTo,
  xpForLevel,
  rollTrait,
  type FlowDef,
  type TraitRoll,
  rollLineage as rollLineageGiro,
  buyProblem,
  loadoutProblem,
  treeResetCost,
  type Area,
  type LineageDef,
  type Rarity,
  type AttrKey,
  type GearSlot,
  type GearSummary,
  type Item,
  type MaterialId,
  type PityState,
  COSMETICS,
  COSMETIC_KINDS,
  type CosmeticKind,
  type FieldCosmetics,
  type PassReward,
  FREE_ROLL_KINDS,
  emptyFreeRolls,
  findCode,
  type RedeemCode,
} from '@ego/content';
import {
  autoLoadout,
  autoSpend,
  capsOf,
  lineageSlotsAt,
  normalize,
  refreshTree,
  refundSpent,
  respecCost,
  roomOf,
  spendOrder,
  syncDerived,
  totalPoints,
  zeroAttrs,
  talentFx,
  type CharacterProfile,
  type CharacterRow,
} from './character';
import { abrirBanco } from './banco';
import { createFichaStore, FICHA_COLUMNS, FICHA_MIGRATIONS, type FichaStore } from './ficha';
import { createProgress, PROGRESS_MIGRATIONS, type ProgressService } from './progress/index';
import { MASTERY_COLUMNS } from './progress/mastery';
import type { Ctx } from './progress/ctx';
import { dayKey } from './time';
import { createEventStore, EVENT_MIGRATIONS, type EventStore } from './events';
import { BLUELOCK_MIGRATIONS, createBlueLockStore, type BlueLockStore } from './bluelock';
import { createTutorialStore, TUTORIAL_MIGRATIONS, type TutorialStore } from './tutorial';
import { BOOST_MIGRATIONS, createBoostStore, type BoostStore } from './boost';
import { TAG_MIGRATIONS, createTagStore, type TagStore } from './tag';
import { createPremiumStore, PREMIUM_COLUMNS, PREMIUM_MIGRATIONS, type PremiumStore } from './premium';
import { createPassStore, PASS_MIGRATIONS, passItemSlot, type PassStore } from './pass';
import { createSalesStore, SALES_MIGRATIONS, type SalesStore } from './sales';
import { createWeeklyStore, WEEKLY_MIGRATIONS, type WeeklyStore } from './weekly';

export { abrirBanco, nomeDoBanco } from './banco';
export { lerMedidaDoBanco } from './postgres';
export * from './ficha';
export * from './tutorial';
export * from './boost';
export * from './tag';
export * from './premium';
export * from './pass';
export * from './sales';
export * from './weekly';
export * from './character';
export { aplicarLancamentos, BOOST_TRANSFER_NOTICE, LANCAMENTOS } from './lancamentos';
export * from './time';
export * from './progress/index';
export * from './events';
export * from './bluelock';

/** O que a ficha leva para o campo (mesmo formato do RosterData do motor). */
export interface RosterData {
  name: string;
  attrs: Record<AttrKey, number>;
  lineages: string[];
  loadout: string[];
  techs: Record<string, number>;
  variants: Record<string, 'A' | 'B'>;
  gear: Partial<Record<AttrKey, number>>;
  gearFx: { folegoRegen: number; fluxoGanho: number; sprintCusto: number; cdReduce: number; uniques: string[] };
  traits: string[];
  flow: string | null;
  rarity: Rarity | null;
  /** Retrato na Activity: a foto da ficha aprovada (servida por /api/portrait/<id>) ou null. */
  portrait?: string | null;
  /** Visuais equipados (só aparência; não mudam nada em campo). */
  cosmetics?: FieldCosmetics;
}

export interface MatchRecord {
  mode: string;
  scoreA: number;
  scoreB: number;
  winner: 'A' | 'B' | 'draw';
  players: { discordId: string; team: 'A' | 'B'; stats: object; xp: number }[];
}

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS account (
     discord_id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS character (
     discord_id TEXT PRIMARY KEY REFERENCES account(discord_id),
     data TEXT NOT NULL,
     level INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS match (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     mode TEXT NOT NULL,
     score_a INTEGER NOT NULL,
     score_b INTEGER NOT NULL,
     winner TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS match_player (
     match_id INTEGER NOT NULL REFERENCES match(id),
     discord_id TEXT NOT NULL,
     team TEXT NOT NULL,
     stats TEXT NOT NULL,
     xp INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS match_player_discord ON match_player(discord_id)`,
  `CREATE TABLE IF NOT EXISTS item (
     id TEXT PRIMARY KEY,
     discord_id TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS item_discord ON item(discord_id)`,
  `CREATE TABLE IF NOT EXISTS currency_ledger (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     currency TEXT NOT NULL,
     delta INTEGER NOT NULL,
     balance INTEGER NOT NULL,
     reason TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS login_token (
     token TEXT PRIMARY KEY,
     discord_id TEXT NOT NULL,
     expires INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS site_session (
     id TEXT PRIMARY KEY,
     discord_id TEXT NOT NULL,
     expires INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS setting (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS drop_log (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     source TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  ...PROGRESS_MIGRATIONS,
  ...EVENT_MIGRATIONS,
  ...BLUELOCK_MIGRATIONS,
  ...TUTORIAL_MIGRATIONS,
  ...PREMIUM_MIGRATIONS,
  ...PASS_MIGRATIONS,
  ...WEEKLY_MIGRATIONS,
  ...SALES_MIGRATIONS,
  ...BOOST_MIGRATIONS,
  ...TAG_MIGRATIONS,
  // códigos de resgate: por conta (não some ao resetar a ficha)
  `CREATE TABLE IF NOT EXISTS code_redeem (
     discord_id TEXT NOT NULL,
     code TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, code)
   )`,
];

/** Colunas novas em tabelas que já existem nos bancos antigos (ALTER só se faltar). */
const COLUMNS: [table: string, column: string, ddl: string][] = [...PREMIUM_COLUMNS, ...MASTERY_COLUMNS, ...FICHA_COLUMNS];

export type RankKind = 'nivel' | 'vitorias' | 'gols' | 'assistencias';

export type SpinResult = { lineage: LineageDef; rarity: Rarity; isNew: boolean; copies: number; essence: MaterialId | null };

export interface Grant {
  coins?: number;
  materials?: Partial<Record<MaterialId, number>>;
  items?: Item[];
}

export type ForgeResult =
  | { ok: true; item: Item | null; success?: boolean; chance?: number; character: CharacterRow; gained?: Partial<Record<MaterialId, number>> }
  | { ok: false; error: string };

export interface Repo {
  getCharacter(discordId: string): CharacterRow | null;
  /** Monta uma tela sem repetir consulta igual (só para `fn` síncrona). */
  leitura<T>(fn: () => T): T;
  createCharacter(input: { discordId: string; name: string; position?: 'linha' | 'goleiro'; lineage?: string; rng?: () => number; pity?: PityState; profile?: CharacterProfile; traits?: string[] }): CharacterRow;
  saveCharacter(c: CharacterRow): void;
  /**
   * Soma XP de personagem pelo xp_ledger (sobe de nível, libera pontos e técnicas). `ref` torna o pagamento
   * idempotente; sem `ref`, cada chamada é um pagamento novo (testes e ferramentas antigas).
   */
  grantXp(discordId: string, gained: number, opts?: { ref?: string; reason?: string; source?: 'admin' | 'evento' | 'legado' }): { before: CharacterRow; after: CharacterRow; levelsUp: number } | null;
  recordMatch(m: MatchRecord): number;
  /** Itens do jogador. */
  items(discordId: string): Item[];
  /** Itens equipados (na ordem dos espaços). */
  equippedItems(discordId: string): Item[];
  /** Resumo do equipamento para a partida. */
  gearOf(discordId: string): GearSummary;
  /** Dá moedas, materiais e itens (registra no ledger e no drop_log). Item novo só se equipa sozinho em espaço vazio. */
  grant(discordId: string, g: Grant, source: string): CharacterRow | null;
  /** Conta uma partida do dia e a sequência de vitórias. Devolve partidas do dia ANTES desta e a sequência DEPOIS. */
  countMatch(discordId: string, result: 'win' | 'draw' | 'loss', vsBots: boolean): { matchesToday: number; streak: number } | null;
  equip(discordId: string, itemId: string): ForgeResult;
  unequip(discordId: string, slot: GearSlot): ForgeResult;
  /** Aprimora a peça. `crystal` gasta 1 Cristal de ascensão e garante o sucesso (só quando o nível pode falhar). */
  upgrade(discordId: string, itemId: string, rng?: () => number, crystal?: boolean): ForgeResult;
  /** Lapida: gasta essência da raridade da peça (+qualidade) ou a mítica (direto a 100%). */
  polish(discordId: string, itemId: string, mythic?: boolean): ForgeResult;
  /** Funde essências de uma raridade em 1 da seguinte. */
  fuseEssence(discordId: string, from: MaterialId): ForgeResult;
  reforge(discordId: string, itemId: string, index: number, rng?: () => number): ForgeResult;
  dismantle(discordId: string, itemId: string): ForgeResult;
  /** Desmonta várias peças de uma vez; se alguma não existe ou está em uso, nada é desmontado. */
  dismantleMany(discordId: string, itemIds: string[]): ForgeResult;
  ledger(discordId: string, limit?: number): { delta: number; balance: number; reason: string; createdAt: number }[];
  /** Shards (moeda paga): saldo e últimas movimentações do currency_ledger (currency = 'shards'). Só leitura por enquanto. */
  shards(discordId: string, limit?: number): { balance: number; history: { delta: number; balance: number; reason: string; createdAt: number }[] };
  /** Dá ou tira Ego Shards (staff, compras, passe). Nunca deixa o saldo negativo. */
  grantShards(discordId: string, delta: number, reason: string): { ok: true; balance: number } | { ok: false; error: string };
  /** Sorteia o traço de um espaço vazio (fichas sem traço ganham o giro inicial de graça). Mítica fica pendente. */
  rollTrait(discordId: string, rng?: () => number): TraitResult;
  /** Regira o traço do espaço `slot`: o novo entra no lugar (Mítico: no lugar dele, depois da escolha).
   *  Gasta um giro grátis, ou `TRAIT_REROLL_COST` Ego Shards com `paid`. */
  rerollTrait(discordId: string, slot: number, rng?: () => number, paid?: boolean): TraitResult;
  /** Resgata um código (/codigo): uma vez por conta, ficha aprovada, só o último lançado. */
  redeemCode(discordId: string, input: string): { ok: true; code: RedeemCode; character: CharacterRow } | { ok: false; error: string };
  /** Escolhe o Traço Mítico entre as três opções pendentes. */
  chooseTrait(discordId: string, traitId: string): TraitResult;
  /** Compra um espaço de traço (Ego Shards) e já sorteia o traço dele. */
  buyTraitSlot(discordId: string): ForgeResult;
  /** Escolhe o Flow inicial (grátis, nível 15). */
  chooseStarterFlow(discordId: string, flowId: string): ForgeResult;
  /** Giro de Flow com Ego Shards (1× ou 10×). Repetido devolve parte do preço. */
  rollFlow(discordId: string, count: 1 | 10, rng?: () => number, free?: boolean): { ok: true; results: { flow: FlowDef; duplicate: boolean }[]; character: CharacterRow; shards: number } | { ok: false; error: string };
  /** Equipa um Flow da coleção (null tira). */
  equipFlow(discordId: string, flowId: string | null): ForgeResult;
  /** Gasta pontos livres num atributo (respeitando o teto; pontos treinados ocupam espaço do teto). */
  spendPoints(discordId: string, attr: AttrKey, n: number): ForgeResult;
  /** Devolve os pontos distribuídos (grátis até o nível 10). Pontos treinados ficam. */
  resetAttrs(discordId: string): ForgeResult;
  setAutoAttrs(discordId: string, on: boolean): ForgeResult;
  /** Giro de linhagem (1 ou 10) com garantia. */
  spin(discordId: string, count: 1 | 10, rng?: () => number, free?: boolean): { ok: true; results: SpinResult[]; character: CharacterRow } | { ok: false; error: string };
  /** Põe uma linhagem num espaço (0 = principal). Trocar devolve os pontos distribuídos (os treinados ficam). */
  setLineage(discordId: string, slot: number, lineageId: string | null): ForgeResult;
  checkin(discordId: string): ForgeResult;
  ranking(kind: RankKind, limit?: number): { discordId: string; name: string; value: number; level: number; lineage: string }[];
  /** Todos que têm ficha de jogo. */
  playerIds(): string[];
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  /** Drops gravados depois do id (para anúncios). */
  dropsSince(id: number): { id: number; discordId: string; source: string; data: string; createdAt: number }[];
  lastDropId(): number;
  deleteCharacter(discordId: string): void;
  /** Copia tudo do jogador para outra conta sem ficha; a de origem fica como está. Não copia pagamentos, boosts nem o histórico de partidas. */
  copyAccount(from: string, to: string): { ok: true; character: CharacterRow; shards: number; items: number } | { ok: false; error: string };
  /**
   * A volta de copyAccount: a conta de origem fica com tudo que a cópia tem agora, por cima do que tinha. O que ela mesma ganhou
   * depois da cópia (peças, visuais, moedas, Ego Shards, materiais e giros grátis) soma. A vaga e os números nos Regionais e no
   * Blue Lock passam (uma pessoa só tem uma vaga); o resto continua também na cópia. O estado anterior fica em `volta:<conta>`.
   */
  returnAccount(from: string, to: string): { ok: true; character: CharacterRow; shards: number; items: number; matches: number; teams: string[] } | { ok: false; error: string };
  /** [Testes] Libera tudo (nível máximo, linhagens, Flows, itens, materiais, Ego Shards). Guarda antes uma cópia para testReset. */
  testUnlock(discordId: string): ForgeResult;
  /** [Testes] Volta ao estado de antes do testUnlock (ficha, itens, maestria, moedas e Ego Shards). */
  testReset(discordId: string): ForgeResult;
  /** [Testes] Põe qualquer traço num espaço (só no modo teste; null tira). */
  testSetTrait(discordId: string, slot: number, traitId: string | null): ForgeResult;
  setArea(discordId: string, area: Area): ForgeResult;
  /** Sobe a área (nunca desce). Devolve true se mudou. */
  reachArea(discordId: string, area: Area): boolean;
  /** Compra um nó da árvore (desliga a compra automática). */
  buyNode(discordId: string, nodeId: string): ForgeResult;
  /** Devolve todos os pontos de técnica (grátis até o nível 10). */
  resetTree(discordId: string): ForgeResult;
  setAutoTree(discordId: string, on: boolean): ForgeResult;
  /** Escolhe as técnicas da partida (até N ativas + 1 Despertar). */
  setLoadout(discordId: string, ids: string[]): ForgeResult;
  /** Link de login do site (uso único, 10 minutos). */
  createLoginToken(discordId: string): string;
  /** Troca o token por uma sessão (7 dias). */
  consumeLoginToken(token: string): { session: string; discordId: string } | null;
  createSession(discordId: string): string;
  sessionUser(session: string): string | null;
  deleteSession(session: string): void;
  /** Carimbo do que o portal mostra, numa consulta só: muda quando a ficha, o saldo, o XP, as missões ou a mochila mudam. */
  siteStamp(discordId: string): string;
  matchesOf(discordId: string, limit?: number): { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
  /** Criação de ficha guiada (rascunho, giros iniciais, análise). */
  fichas: FichaStore;
  /** XP, RP, missões, treinamento especializado, maestria e builds. */
  progress: ProgressService;
  /** Eventos competitivos (Jogos Regionais): inscrições, escalação, partidas, tabela e prêmios. */
  events: EventStore;
  bluelock: BlueLockStore;
  /** Tutorial de jogador novo (/tutorial): etapas, exercícios e recompensa inicial (uma vez por conta). */
  tutorial: TutorialStore;
  /** Boost do servidor: contagem, recompensas pagas e bônus mensal. */
  boost: BoostStore;
  /** Tag do servidor: dias seguidos de uso e recompensas pagas. */
  tag: TagStore;
  /** Loja de Ego Shards: visuais (coleção, equipados, preço-base e publicação), pacotes e pedidos de compra de saldo. Por conta. */
  premium: PremiumStore;
  /** Vendas de Shards: avisos aos sócios e ao comprador, fechamento da semana, pedidos em aberto. */
  sales: SalesStore;
  /** Passe de Batalha: temporadas, XP do passe, premium e resgates (mesmo estado no site e no /passe). */
  pass: PassStore;
  /** Loja semanal personalizada por conta: rotação, ofertas, compra e reset do dev. */
  weekly: WeeklyStore;
  /** O que a ficha leva para o campo (atributos, linhagens, técnicas, equipamento, traços, Flow). */
  rosterOf(discordId: string): RosterData | null;
  close(): void;
}

export type TraitResult = { ok: true; roll: TraitRoll; character: CharacterRow } | { ok: false; error: string };

export interface OpenDbOptions {
  /** Relógio (testes). */
  now?: () => number;
  /**
   * A integração de pagamento (Mercado Pago) está pronta? Enquanto ela não existir, fica false e a compra de saldo
   * com dinheiro real não liga (nem pela staff).
   */
  paymentsReady?: () => boolean;
  /** Conta(s) de dev (reset da loja semanal, vitrine com a loja desligada). Padrão: EGO_DEV_ID. */
  devIds?: string[];
}

/** Ids de dev: EGO_DEV_ID (vírgula) ou o dono padrão do projeto (o mesmo padrão de STAFF_IDS). */
export function devIdsFromEnv(): string[] {
  const raw = (typeof process !== 'undefined' && process.env?.EGO_DEV_ID) || '935974318523961354';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Checkout de produção (Mercado Pago) configurado no ambiente? */
export function paymentsConfigured(): boolean {
  const env = typeof process !== 'undefined' ? process.env ?? {} : {};
  return !!env.MP_ACCESS_TOKEN && !!env.MP_WEBHOOK_SECRET;
}

export function openDb(file: string, opts: OpenDbOptions = {}): Repo {
  const { db, leitura } = comLeitura(abrirBanco(file));
  const now = opts.now ?? Date.now;
  // numa transação só: o bot e a Activity sobem juntos, e um espera o outro criar as tabelas
  db.exec('BEGIN IMMEDIATE');
  for (const sql of [...MIGRATIONS, ...FICHA_MIGRATIONS]) db.exec(sql);
  for (const [table, column, ddl] of COLUMNS) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === column)) db.exec(ddl);
  }
  db.exec('COMMIT');

  /** Retrato da ficha aprovada na Activity (o número da ficha e a versão da foto trocam o cache). */
  const portraitOf = (discordId: string): string | null => {
    const r = db.prepare("SELECT id, recorte_v AS v FROM ficha WHERE discord_id = ? AND status = 'aprovada' AND image IS NOT NULL ORDER BY id DESC LIMIT 1").get(discordId) as { id: number; v: number } | undefined;
    return r ? `/api/portrait/${encodeURIComponent(discordId)}?v=${r.id}-${r.v}` : null;
  };

  /**
   * Transação de escrita. BEGIN IMMEDIATE pega a trava de escrita na hora: a Activity e o bot (processos
   * diferentes) nunca leem-alteram-gravam a mesma ficha ao mesmo tempo. Aninhada: vira parte da de fora.
   */
  let depth = 0;
  const inTx = () => depth > 0 || (db as unknown as { isTransaction?: boolean }).isTransaction === true;
  function tx<T>(fn: () => T): T {
    if (inTx()) {
      depth++;
      try {
        return fn();
      } finally {
        depth--;
      }
    }
    db.exec('BEGIN IMMEDIATE');
    depth = 1;
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    } finally {
      depth = 0;
    }
  }

  const getStmt = db.prepare('SELECT data FROM character WHERE discord_id = ?');
  const upsertAccount = db.prepare('INSERT INTO account (discord_id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(discord_id) DO UPDATE SET name = excluded.name');
  const upsertChar = db.prepare(
    'INSERT INTO character (discord_id, data, level, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(discord_id) DO UPDATE SET data = excluded.data, level = excluded.level, updated_at = excluded.updated_at',
  );

  const itemsStmt = db.prepare('SELECT data FROM item WHERE discord_id = ? ORDER BY created_at DESC');
  const itemStmt = db.prepare('SELECT data FROM item WHERE id = ? AND discord_id = ?');
  const insItem = db.prepare('INSERT INTO item (id, discord_id, data, created_at) VALUES (?, ?, ?, ?)');
  const updItem = db.prepare('UPDATE item SET data = ? WHERE id = ? AND discord_id = ?');
  const delItem = db.prepare('DELETE FROM item WHERE id = ? AND discord_id = ?');
  const ledgerStmt = db.prepare('INSERT INTO currency_ledger (discord_id, currency, delta, balance, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  const dropStmt = db.prepare('INSERT INTO drop_log (discord_id, source, data, created_at) VALUES (?, ?, ?, ?)');

  const getItem = (discordId: string, id: string): Item | null => {
    const r = itemStmt.get(id, discordId) as { data: string } | undefined;
    return r ? (JSON.parse(r.data) as Item) : null;
  };
  const saveItem = (discordId: string, it: Item) => updItem.run(JSON.stringify(it), it.id, discordId);

  /** Toda moeda passa pelo ledger (seção 13). */
  const addCoins = (c: CharacterRow, delta: number, reason: string) => {
    c.coins += delta;
    ledgerStmt.run(c.discordId, 'coins', delta, c.coins, reason, Date.now());
  };

  /** Item novo só veste um espaço vazio: o que o jogador já usa nunca é trocado sozinho. */
  const autoEquip = (c: CharacterRow, it: Item) => {
    if (SLOTS[it.slot].keeperOnly && c.position !== 'goleiro') return;
    const curId = c.equipped[it.slot];
    if (!curId || !getItem(c.discordId, curId)) c.equipped[it.slot] = it.id;
  };

  const shardBalance = (discordId: string): number =>
    (db.prepare("SELECT balance FROM currency_ledger WHERE discord_id = ? AND currency = 'shards' ORDER BY id DESC LIMIT 1").get(discordId) as { balance: number } | undefined)?.balance ?? 0;

  /** Sorteia e entrega um traço (mítica fica pendente). Chamar dentro de transação. */
  const giveTrait = (c: CharacterRow, rng: () => number): TraitResult => {
    const roll = rollTrait(rng, c.traits);
    if (roll.rarity === 'mitica') c.traitPending = { choices: roll.choices };
    else c.traits.push(roll.trait);
    repo.saveCharacter(c);
    return { ok: true, roll, character: c };
  };

  /** Lê, altera e grava a ficha dentro de uma transação. */
  function mutate(discordId: string, fn: (c: CharacterRow) => ForgeResult): ForgeResult {
    return tx(() => {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      return fn(c);
    });
  }

  /** Várias fichas numa consulta só. */
  const getChars = (ids: string[]): Map<string, CharacterRow> => {
    if (!ids.length) return new Map();
    const rows = db.prepare(`SELECT discord_id AS id, data FROM character WHERE discord_id IN (${ids.map(() => '?').join(',')})`).all(...ids) as { id: string; data: string }[];
    return new Map(rows.map((r) => [r.id, normalize(JSON.parse(r.data) as CharacterRow)]));
  };

  const repo: Repo = {
    leitura,

    getCharacter(discordId) {
      const row = getStmt.get(discordId) as { data: string } | undefined;
      return row ? normalize(JSON.parse(row.data) as CharacterRow) : null;
    },

    createCharacter({ discordId, name, position = 'linha', lineage, rng = Math.random, pity: pity0, profile, traits }) {
      return tx(() => {
        const existing = repo.getCharacter(discordId);
        if (existing) return existing;
        let lin = lineage ? getLineage(lineage) : undefined;
        let pity: PityState = pity0 ?? { sinceLegendary: 0, sinceMythic: 0 };
        if (!lin) {
          const r = rollLineage(rng, position, pity);
          lin = r.lineage;
          pity = r.pity;
        }
        const t = now();
        const c: CharacterRow = {
          discordId,
          name,
          position: lin.position,
          level: 1,
          xp: 0,
          xpTotal: 0,
          attrs: { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 },
          spent: zeroAttrs(),
          trained: zeroAttrs(),
          freePoints: 0,
          lineages: [lin.id],
          techs: {},
          loadout: [],
          variants: {},
          pity,
          coins: 0,
          area: 'regional',
          team: null,
          streak: 0,
          daily: { day: dayKey(t), matches: 0 },
          equipped: {},
          materials: {},
          autoAttrs: true,
          tree: [],
          autoTree: true,
          owned: { [lin.id]: 1 },
          missions: { day: dayKey(t), stats: {}, claimed: [], checkin: false },
          builds: { active: 0, slots: [null, null], lastSwapDay: null },
          traits: (traits ?? []).filter((id) => getTrait(id)).slice(0, 1),
          traitSlots: 1,
          traitPending: null,
          freeRolls: emptyFreeRolls(),
          flows: { owned: {}, equipped: null },
          ...(profile ? { profile } : {}),
          createdAt: t,
          updatedAt: t,
        };
        syncDerived(c);
        autoSpend(c);
        autoLoadout(c);
        upsertAccount.run(discordId, name, t);
        repo.saveCharacter(c);
        return c;
      });
    },

    saveCharacter(c) {
      syncDerived(c);
      c.updatedAt = Date.now();
      upsertChar.run(c.discordId, JSON.stringify(c), c.level, c.updatedAt);
    },

    grantXp(discordId, gained, opts = {}) {
      const before = repo.getCharacter(discordId);
      if (!before) return null;
      const ref = opts.ref ?? `legado:${randomBytes(9).toString('base64url')}`;
      const r = repo.progress.xp.award(discordId, gained, opts.source ?? 'legado', ref, opts.reason ?? 'XP');
      return { before, after: repo.getCharacter(discordId)!, levelsUp: r.levelsUp };
    },

    recordMatch(m) {
      return tx(() => {
        const res = db.prepare('INSERT INTO match (mode, score_a, score_b, winner, created_at) VALUES (?, ?, ?, ?, ?)').run(m.mode, m.scoreA, m.scoreB, m.winner, now());
        const id = Number(res.lastInsertRowid);
        const ins = db.prepare('INSERT INTO match_player (match_id, discord_id, team, stats, xp) VALUES (?, ?, ?, ?, ?)');
        for (const p of m.players) ins.run(id, p.discordId, p.team, JSON.stringify(p.stats), p.xp);
        return id;
      });
    },

    matchesOf(discordId, limit = 20) {
      return db
        .prepare(
          'SELECT m.id, m.mode, mp.team, mp.xp, m.winner, m.created_at AS createdAt FROM match_player mp JOIN match m ON m.id = mp.match_id WHERE mp.discord_id = ? ORDER BY m.id DESC LIMIT ?',
        )
        .all(discordId, limit) as { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
    },

    items(discordId) {
      return (itemsStmt.all(discordId) as { data: string }[]).map((r) => JSON.parse(r.data) as Item);
    },

    equippedItems(discordId) {
      const c = repo.getCharacter(discordId);
      if (!c) return [];
      const out: Item[] = [];
      for (const slot of Object.keys(SLOTS) as GearSlot[]) {
        const id = c.equipped[slot];
        const it = id ? getItem(discordId, id) : null;
        if (it) out.push(it);
      }
      return out;
    },

    gearOf(discordId) {
      return gearSummary(repo.equippedItems(discordId));
    },

    grant(discordId, g, source) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return null;
        const t = Date.now();
        if (g.coins) addCoins(c, g.coins, source);
        for (const [m, q] of Object.entries(g.materials ?? {}) as [MaterialId, number][]) c.materials[m] = (c.materials[m] ?? 0) + q;
        for (const it of g.items ?? []) {
          insItem.run(it.id, discordId, JSON.stringify(it), t);
          autoEquip(c, it);
        }
        repo.saveCharacter(c);
        dropStmt.run(discordId, source, JSON.stringify(g), t);
        return c;
      });
    },

    countMatch(discordId, result, vsBots) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return null;
        const today = dayKey(now());
        if (c.daily.day !== today) c.daily = { day: today, matches: 0 };
        const matchesToday = c.daily.matches;
        c.daily.matches++;
        if (vsBots) c.streak = result === 'win' ? c.streak + 1 : 0;
        repo.saveCharacter(c);
        return { matchesToday, streak: c.streak };
      });
    },

    equip(discordId, itemId) {
      return mutate(discordId, (c) => {
        const it = getItem(discordId, itemId);
        if (!it) return { ok: false, error: 'Item não encontrado' };
        if (SLOTS[it.slot].keeperOnly && c.position !== 'goleiro') return { ok: false, error: 'Só goleiro usa luvas' };
        c.equipped[it.slot] = it.id;
        repo.saveCharacter(c);
        return { ok: true, item: it, character: c };
      });
    },

    unequip(discordId, slot) {
      return mutate(discordId, (c) => {
        delete c.equipped[slot];
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    upgrade(discordId, itemId, rng = Math.random, crystal = false) {
      return mutate(discordId, (c) => {
        const it = getItem(discordId, itemId);
        if (!it) return { ok: false, error: 'Item não encontrado' };
        if (it.plus >= MAX_PLUS) return { ok: false, error: 'Já está no máximo' };
        const cost = upgradeCost(it);
        if (c.coins < cost.coins) return { ok: false, error: 'Moedas insuficientes' };
        if ((c.materials[cost.material] ?? 0) < cost.qty) return { ok: false, error: 'Material insuficiente' };
        if (crystal) {
          if (!canUseCrystal(it)) return { ok: false, error: 'Este nível já é garantido: guarde o cristal' };
          if ((c.materials.ascensao ?? 0) < 1) return { ok: false, error: 'Você não tem Cristal de ascensão' };
          c.materials.ascensao = c.materials.ascensao! - 1;
        }
        const chance = crystal ? 1 : upgradeChance(it);
        const success = rng() < chance;
        // falha gasta só o material; as moedas são cobradas apenas no sucesso
        c.materials[cost.material] = (c.materials[cost.material] ?? 0) - cost.qty;
        if (success) addCoins(c, -cost.coins, `aprimorar ${it.id} +${it.plus + 1}`);
        const next = applyUpgrade(it, success);
        saveItem(discordId, next);
        repo.saveCharacter(c);
        return { ok: true, item: next, success, chance, character: c };
      });
    },

    polish(discordId, itemId, mythic = false) {
      return mutate(discordId, (c) => {
        const it = getItem(discordId, itemId);
        if (!it) return { ok: false, error: 'Item não encontrado' };
        if (it.quality >= 100) return { ok: false, error: 'A qualidade já está em 100%' };
        if (!canPolish(it)) return { ok: false, error: 'Esta peça não tem efeito que melhora com a qualidade' };
        const cost = polishCost(it, mythic);
        if (c.coins < cost.coins) return { ok: false, error: 'Moedas insuficientes' };
        if ((c.materials[cost.material] ?? 0) < cost.qty) return { ok: false, error: `Falta ${MATERIAL_LABEL[cost.material].toLowerCase()}` };
        c.materials[cost.material] = c.materials[cost.material]! - cost.qty;
        addCoins(c, -cost.coins, `lapidar ${it.id}`);
        const next = applyPolish(it, mythic);
        saveItem(discordId, next);
        repo.saveCharacter(c);
        return { ok: true, item: next, character: c };
      });
    },

    fuseEssence(discordId, from) {
      return mutate(discordId, (c) => {
        const to = fuseInto(from);
        if (!to) return { ok: false, error: 'Esse material não funde' };
        if ((c.materials[from] ?? 0) < FUSE_COST) return { ok: false, error: `A fusão pede ${FUSE_COST} iguais` };
        c.materials[from] = c.materials[from]! - FUSE_COST;
        c.materials[to] = (c.materials[to] ?? 0) + 1;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c, gained: { [to]: 1 } };
      });
    },

    reforge(discordId, itemId, index, rng = Math.random) {
      return mutate(discordId, (c) => {
        const it = getItem(discordId, itemId);
        if (!it) return { ok: false, error: 'Item não encontrado' };
        if (!it.secondaries[index]) return { ok: false, error: 'Esse efeito não existe' };
        const cost = reforgeCost(it);
        if (c.coins < cost.coins) return { ok: false, error: 'Moedas insuficientes' };
        if ((c.materials[cost.material] ?? 0) < cost.qty) return { ok: false, error: 'Material insuficiente' };
        c.materials[cost.material] = (c.materials[cost.material] ?? 0) - cost.qty;
        addCoins(c, -cost.coins, `reforjar ${it.id}`);
        const next = reforge(it, index, rng);
        saveItem(discordId, next);
        repo.saveCharacter(c);
        return { ok: true, item: next, character: c };
      });
    },

    dismantle(discordId, itemId) {
      return mutate(discordId, (c) => {
        const it = getItem(discordId, itemId);
        if (!it) return { ok: false, error: 'Item não encontrado' };
        const gained = dismantleYield(it);
        for (const [m, q] of Object.entries(gained) as [MaterialId, number][]) c.materials[m] = (c.materials[m] ?? 0) + q;
        if (c.equipped[it.slot] === it.id) delete c.equipped[it.slot];
        delItem.run(it.id, discordId);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c, gained };
      });
    },

    dismantleMany(discordId, itemIds) {
      return mutate(discordId, (c) => {
        const inUse = new Set(Object.values(c.equipped));
        const items: Item[] = [];
        for (const id of new Set(itemIds)) {
          const it = getItem(discordId, id);
          if (!it) return { ok: false, error: 'Item não encontrado' };
          if (inUse.has(it.id)) return { ok: false, error: 'Peça em uso não entra no desmonte em massa' };
          items.push(it);
        }
        if (!items.length) return { ok: false, error: 'Escolha pelo menos uma peça' };
        const gained: Partial<Record<MaterialId, number>> = {};
        for (const it of items) {
          for (const [m, q] of Object.entries(dismantleYield(it)) as [MaterialId, number][]) {
            gained[m] = (gained[m] ?? 0) + q;
            c.materials[m] = (c.materials[m] ?? 0) + q;
          }
          delItem.run(it.id, discordId);
        }
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c, gained };
      });
    },

    shards(discordId, limit = 10) {
      const history = db
        .prepare("SELECT delta, balance, reason, created_at AS createdAt FROM currency_ledger WHERE discord_id = ? AND currency = 'shards' ORDER BY id DESC LIMIT ?")
        .all(discordId, limit) as { delta: number; balance: number; reason: string; createdAt: number }[];
      return { balance: history[0]?.balance ?? 0, history };
    },

    grantShards(discordId, delta, reason) {
      return tx(() => {
        const bal = shardBalance(discordId);
        const d = Math.trunc(delta);
        if (!d) return { ok: false as const, error: 'Quantidade inválida' };
        if (bal + d < 0) return { ok: false as const, error: `Saldo insuficiente (${bal} Ego Shards)` };
        ledgerStmt.run(discordId, 'shards', d, bal + d, reason, Date.now());
        return { ok: true as const, balance: bal + d };
      });
    },

    rollTrait(discordId, rng = Math.random) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (c.traitPending) return { ok: false as const, error: 'Escolha primeiro o seu Traço Mítico.' };
        if (c.traits.length >= c.traitSlots) return { ok: false as const, error: 'Sem espaço de traço livre. Compre um espaço no site.' };
        return giveTrait(c, rng);
      });
    },

    rerollTrait(discordId, slot, rng = Math.random, paid = false) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (!paid && c.freeRolls.traco <= 0) return { ok: false as const, error: 'Você não tem giro de traço grátis.' };
        if (c.traitPending) return { ok: false as const, error: 'Escolha primeiro o seu Traço Mítico.' };
        if (!Number.isInteger(slot) || !c.traits[slot]) return { ok: false as const, error: 'Esse espaço não tem traço para girar de novo.' };
        if (paid) {
          const bal = shardBalance(discordId);
          if (bal < TRAIT_REROLL_COST) return { ok: false as const, error: `Custa ${TRAIT_REROLL_COST} Ego Shards (você tem ${bal}).` };
          ledgerStmt.run(discordId, 'shards', -TRAIT_REROLL_COST, bal - TRAIT_REROLL_COST, `regiro de traço (espaço ${slot + 1})`, Date.now());
        } else c.freeRolls.traco--;
        const old = c.traits[slot];
        const roll = rollTrait(rng, c.traits);
        if (roll.rarity === 'mitica') c.traitPending = { choices: roll.choices, slot };
        else c.traits[slot] = roll.trait;
        repo.saveCharacter(c);
        dropStmt.run(discordId, paid ? 'regiro de traço (Shards)' : 'giro de traço grátis', JSON.stringify({ slot, old, roll }), Date.now());
        return { ok: true as const, roll, character: c };
      });
    },

    redeemCode(discordId, input) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Você precisa da ficha criada e aprovada para resgatar códigos.' };
        const found = findCode(input);
        if (!found) return { ok: false as const, error: 'Código inválido.' };
        if (!found.active) return { ok: false as const, error: `O código **${found.code.label}** expirou e não pode mais ser resgatado.` };
        const { code } = found;
        const r = db.prepare('INSERT OR IGNORE INTO code_redeem (discord_id, code, created_at) VALUES (?, ?, ?)').run(discordId, code.id, Date.now());
        if (!Number(r.changes)) return { ok: false as const, error: `Você já resgatou o código **${code.label}**.` };
        for (const k of FREE_ROLL_KINDS) c.freeRolls[k] += code.rewards[k];
        repo.saveCharacter(c);
        dropStmt.run(discordId, `código ${code.id}`, JSON.stringify({ freeRolls: code.rewards }), Date.now());
        return { ok: true as const, code, character: c };
      });
    },

    chooseTrait(discordId, traitId) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (!c.traitPending) return { ok: false as const, error: 'Nenhum Traço Mítico para escolher.' };
        if (!c.traitPending.choices.includes(traitId) || !getTrait(traitId)) return { ok: false as const, error: 'Esse traço não está entre as opções.' };
        const roll: TraitRoll = { rarity: 'mitica', choices: c.traitPending.choices };
        const slot = c.traitPending.slot;
        if (slot !== undefined && c.traits[slot]) c.traits[slot] = traitId;
        else c.traits.push(traitId);
        c.traitPending = null;
        repo.saveCharacter(c);
        return { ok: true as const, roll, character: c };
      });
    },

    buyTraitSlot(discordId) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (c.traitPending) return { ok: false as const, error: 'Escolha primeiro o seu Traço Mítico.' };
        if (c.traits.length < c.traitSlots) return { ok: false as const, error: 'Você já tem um espaço livre: gire o traço dele no Discord, em /perfil.' };
        if (c.traitSlots >= MAX_TRAIT_SLOTS) return { ok: false as const, error: `Máximo de ${MAX_TRAIT_SLOTS} espaços de traço.` };
        const bal = shardBalance(discordId);
        const custo = traitSlotCost(c.traitSlots + 1);
        if (bal < custo) return { ok: false as const, error: `Custa ${custo} Ego Shards (você tem ${bal}).` };
        ledgerStmt.run(discordId, 'shards', -custo, bal - custo, `espaço de traço ${c.traitSlots + 1}`, Date.now());
        c.traitSlots++;
        repo.saveCharacter(c);
        return { ok: true as const, item: null, character: c };
      });
    },

    chooseStarterFlow(discordId, flowId) {
      return mutate(discordId, (c) => {
        if (c.level < FLOW_UNLOCK_LEVEL) return { ok: false, error: `O Flow libera no nível ${FLOW_UNLOCK_LEVEL}.` };
        const f = getFlow(flowId);
        if (!f || f.source !== 'inicial') return { ok: false, error: 'Flow inicial inválido.' };
        if (Object.keys(c.flows.owned).some((id) => getFlow(id)?.source === 'inicial')) return { ok: false, error: 'Você já escolheu o seu Flow inicial.' };
        c.flows.owned[f.id] = 1;
        c.flows.equipped = f.id;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    rollFlow(discordId, count, rng = Math.random, free = false) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (c.level < FLOW_UNLOCK_LEVEL) return { ok: false as const, error: `O Flow libera no nível ${FLOW_UNLOCK_LEVEL}.` };
        let bal = shardBalance(discordId);
        if (free) {
          if (count !== 1 || c.freeRolls.flow <= 0) return { ok: false as const, error: 'Você não tem giro de Flow grátis.' };
          c.freeRolls.flow--;
        } else {
          const cost = count === 10 ? FLOW_ROLL10_COST : FLOW_ROLL_COST;
          if (bal < cost) return { ok: false as const, error: `Custa ${cost} Ego Shards (você tem ${bal}).` };
          bal -= cost;
          ledgerStmt.run(discordId, 'shards', -cost, bal, `giro de Flow ${count}×`, Date.now());
        }
        const results: { flow: FlowDef; duplicate: boolean }[] = [];
        for (let i = 0; i < count; i++) {
          const flow = rollFlow(rng);
          const duplicate = (c.flows.owned[flow.id] ?? 0) > 0;
          c.flows.owned[flow.id] = (c.flows.owned[flow.id] ?? 0) + 1;
          if (duplicate) {
            bal += FLOW_DUPLICATE_REFUND;
            ledgerStmt.run(discordId, 'shards', FLOW_DUPLICATE_REFUND, bal, `Flow repetido (${flow.name})`, Date.now());
          }
          results.push({ flow, duplicate });
        }
        c.flows.equipped ??= results[0].flow.id;
        repo.saveCharacter(c);
        return { ok: true as const, results, character: c, shards: bal };
      });
    },

    equipFlow(discordId, flowId) {
      return mutate(discordId, (c) => {
        if (flowId !== null && !(c.flows.owned[flowId] > 0)) return { ok: false, error: 'Esse Flow não é seu.' };
        c.flows.equipped = flowId;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    ledger(discordId, limit = 20) {
      return db
        .prepare('SELECT delta, balance, reason, created_at AS createdAt FROM currency_ledger WHERE discord_id = ? ORDER BY id DESC LIMIT ?')
        .all(discordId, limit) as { delta: number; balance: number; reason: string; createdAt: number }[];
    },

    spendPoints(discordId, attr, n) {
      return mutate(discordId, (c) => {
        const room = roomOf(c, capsOf(c), attr);
        const k = Math.min(Math.trunc(n), c.freePoints, room);
        if (!(k > 0)) return { ok: false, error: c.freePoints <= 0 ? 'Sem pontos livres' : 'Atributo no teto' };
        c.spent[attr] += k;
        c.autoAttrs = false;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    resetAttrs(discordId) {
      return mutate(discordId, (c) => {
        const cost = respecCost(c.level);
        if (c.coins < cost) return { ok: false, error: `Redistribuir custa ${cost} moedas` };
        if (cost) addCoins(c, -cost, 'redistribuir atributos');
        refundSpent(c);
        c.autoAttrs = false;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    setAutoAttrs(discordId, on) {
      return mutate(discordId, (c) => {
        c.autoAttrs = on;
        if (on) autoSpend(c);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    spin(discordId, count, rng = Math.random, free = false) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (free) {
          if (count !== 1 || c.freeRolls.linhagem <= 0) return { ok: false as const, error: 'Você não tem giro de linhagem grátis.' };
          c.freeRolls.linhagem--;
        } else {
          const cost = count === 10 ? SPIN10_COST : SPIN_COST;
          if (c.coins < cost) return { ok: false as const, error: `Faltam ${cost - c.coins} moedas` };
          addCoins(c, -cost, `giro x${count}`);
        }
        const results: SpinResult[] = [];
        for (let i = 0; i < count; i++) {
          const r = rollLineageGiro(rng, c.position, c.pity);
          c.pity = r.pity;
          const had = c.owned[r.lineage.id] ?? 0;
          c.owned[r.lineage.id] = Math.min(1 + MAX_RESONANCE, had + 1);
          // repetida: Ressonância (maestria mais rápida) e 1 essência da raridade, mesmo com a Ressonância cheia
          const essence: MaterialId | null = had ? `essencia_${r.rarity}` : null;
          if (essence) c.materials[essence] = (c.materials[essence] ?? 0) + 1;
          results.push({ lineage: r.lineage, rarity: r.rarity, isNew: had === 0, copies: c.owned[r.lineage.id], essence });
        }
        repo.saveCharacter(c);
        dropStmt.run(discordId, free ? 'giro grátis' : `giro x${count}`, JSON.stringify({ lineages: results.map((x) => ({ id: x.lineage.id, rarity: x.rarity })) }), Date.now());
        return { ok: true as const, results, character: c };
      });
    },

    setLineage(discordId, slot, lineageId) {
      const r = mutate(discordId, (c) => {
        if (slot < 0 || slot >= lineageSlotsAt(c.level)) return { ok: false, error: slot === 1 ? 'A 2ª linhagem libera no nível 10' : 'A 3ª linhagem libera no nível 30' };
        if (lineageId === null) {
          if (slot === 0) return { ok: false, error: 'A principal não pode ficar vazia' };
          c.lineages = c.lineages.filter((_, i) => i !== slot);
        } else {
          const l = getLineage(lineageId);
          if (!l || !c.owned[lineageId]) return { ok: false, error: 'Você não tem essa linhagem' };
          if (slot === 0 && l.position !== c.position) return { ok: false, error: c.position === 'goleiro' ? 'A principal de goleiro precisa ser de goleiro' : 'A principal precisa ser de linha' };
          const next = c.lineages.filter((id) => id !== lineageId);
          next.splice(Math.min(slot, next.length), slot < next.length ? 1 : 0, lineageId);
          c.lineages = next.slice(0, lineageSlotsAt(c.level));
        }
        // tetos mudaram: devolve os pontos distribuídos (de graça) e redistribui se estiver no automático.
        // Pontos treinados e a maestria (guardada pelo id da linhagem) não mudam.
        refundSpent(c);
        if (c.autoAttrs) autoSpend(c);
        // a montagem escolhida fica: só sai técnica de linhagem que deixou os espaços, e as vagas são completadas
        autoLoadout(c);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
      // teto maior pode liberar um ponto de treino pendente
      if (r.ok) {
        repo.progress.training.settle(discordId);
        return { ...r, character: repo.getCharacter(discordId)! };
      }
      return r;
    },

    checkin(discordId) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (c.missions.checkin) return { ok: false as const, error: 'Check-in de hoje já feito' };
        c.missions.checkin = true;
        repo.saveCharacter(c);
        repo.grant(discordId, { coins: CHECKIN_REWARD.coins, materials: CHECKIN_REWARD.materials }, 'check-in');
        return { ok: true as const, item: null, character: repo.getCharacter(discordId)! };
      });
    },

    playerIds: () => (db.prepare('SELECT discord_id AS id FROM character').all() as { id: string }[]).map((r) => r.id),

    ranking(kind, limit = 10) {
      const chars = (db.prepare('SELECT data FROM character').all() as { data: string }[]).map((r) => normalize(JSON.parse(r.data) as CharacterRow));
      const extra = new Map<string, number>();
      if (kind !== 'nivel') {
        const rows = db.prepare('SELECT mp.discord_id AS id, mp.team, mp.stats, m.winner FROM match_player mp JOIN match m ON m.id = mp.match_id').all() as { id: string; team: string; stats: string; winner: string }[];
        for (const r of rows) {
          const v = kind === 'vitorias' ? (r.winner === r.team ? 1 : 0) : (JSON.parse(r.stats)[kind === 'gols' ? 'goals' : 'assists'] ?? 0);
          extra.set(r.id, (extra.get(r.id) ?? 0) + v);
        }
      }
      return chars
        .map((c) => ({ discordId: c.discordId, name: c.name, level: c.level, lineage: c.lineages[0], value: kind === 'nivel' ? c.level : extra.get(c.discordId) ?? 0, xp: c.xpTotal }))
        .sort((a, b) => b.value - a.value || b.level - a.level || b.xp - a.xp)
        .slice(0, limit)
        .map(({ xp: _x, ...rest }) => rest);
    },

    getSetting(key) {
      const r = db.prepare('SELECT value FROM setting WHERE key = ?').get(key) as { value: string } | undefined;
      return r?.value ?? null;
    },

    setSetting(key, value) {
      db.prepare('INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
    },

    dropsSince(id) {
      return db.prepare('SELECT id, discord_id AS discordId, source, data, created_at AS createdAt FROM drop_log WHERE id > ? ORDER BY id').all(id) as { id: number; discordId: string; source: string; data: string; createdAt: number }[];
    },

    lastDropId() {
      const r = db.prepare('SELECT MAX(id) AS id FROM drop_log').get() as { id: number | null };
      return r.id ?? 0;
    },

    testUnlock(discordId) {
      return tx(() => {
        const c = repo.getCharacter(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        const key = `test:${discordId}`;
        if (!repo.getSetting(key)) {
          const snap = {
            char: (getStmt.get(discordId) as { data: string }).data,
            shards: shardBalance(discordId),
            items: (db.prepare('SELECT id FROM item WHERE discord_id = ?').all(discordId) as { id: string }[]).map((r) => r.id),
            mastery: db.prepare('SELECT lineage, xp, updated_at FROM lineage_mastery WHERE discord_id = ?').all(discordId),
            rewards: db.prepare('SELECT lineage, reward_id, unlocked_at FROM mastery_reward WHERE discord_id = ?').all(discordId),
            cosmetics: repo.premium.owned(discordId).map((r) => r.id),
            equippedCosmetics: repo.premium.equipped(discordId),
          };
          repo.setSetting(key, JSON.stringify(snap));
        }
        const t = Date.now();
        c.testMode = true;
        c.xpTotal = Math.max(c.xpTotal, xpForLevel(MAX_LEVEL));
        c.autoAttrs = false;
        c.autoTree = false;
        for (const l of allLineages()) c.owned[l.id] = Math.max(1, c.owned[l.id] ?? 0);
        for (const f of FLOWS) c.flows.owned[f.id] = Math.max(1, c.flows.owned[f.id] ?? 0);
        c.traitSlots = MAX_TRAIT_SLOTS;
        c.traitPending = null;
        c.area = AREAS[AREAS.length - 1];
        for (const m of Object.keys(MATERIAL_LABEL) as MaterialId[]) c.materials[m] = Math.max(9999, c.materials[m] ?? 0);
        if (c.coins < 999999) addCoins(c, 999999 - c.coins, 'modo teste');
        const bal = shardBalance(discordId);
        if (bal < 99999) ledgerStmt.run(discordId, 'shards', 99999 - bal, 99999, 'modo teste', t);
        // um item Lendário +10 (qualidade 100) de cada espaço para cada efeito único
        const have = new Set(repo.items(discordId).map((it) => `${it.slot}:${it.unique ?? ''}:${it.plus}`));
        for (const slot of GEAR_SLOTS)
          for (const u of SLOTS[slot].uniques) {
            if (have.has(`${slot}:${u}:${MAX_PLUS}`)) continue;
            const it = rollItem(Math.random, slot, 'lendaria', t);
            it.unique = u;
            it.quality = 100;
            it.plus = MAX_PLUS;
            insItem.run(it.id, discordId, JSON.stringify(it), t);
          }
        const mxp = masteryForLevel(MASTERY_MAX);
        const insM = db.prepare('INSERT INTO lineage_mastery (discord_id, lineage, xp, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(discord_id, lineage) DO UPDATE SET xp = excluded.xp');
        const insR = db.prepare('INSERT OR IGNORE INTO mastery_reward (discord_id, lineage, reward_id, unlocked_at) VALUES (?, ?, ?, ?)');
        for (const l of allLineages()) {
          insM.run(discordId, l.id, mxp, t);
          for (const r of masteryRewardsUpTo(MASTERY_MAX)) insR.run(discordId, l.id, r.id, t);
        }
        // todos os visuais (os de antes do modo teste ficam guardados na cópia)
        for (const v of COSMETICS) repo.premium.grant(discordId, v.id, 'modo teste');
        refreshTree(c);
        repo.saveCharacter(c);
        return { ok: true as const, item: null, character: c };
      });
    },

    testReset(discordId) {
      return tx(() => {
        const key = `test:${discordId}`;
        const raw = repo.getSetting(key);
        if (!raw) return { ok: false as const, error: 'O modo teste não está ligado (nada para desfazer).' };
        const snap = JSON.parse(raw) as {
          char: string;
          shards: number;
          items: string[];
          mastery: { lineage: string; xp: number; updated_at: number }[];
          rewards: { lineage: string; reward_id: string; unlocked_at: number }[];
          cosmetics?: string[];
          equippedCosmetics?: Partial<Record<CosmeticKind, string>>;
        };
        const t = Date.now();
        const keep = new Set(snap.items);
        for (const it of repo.items(discordId)) if (!keep.has(it.id)) delItem.run(it.id, discordId);
        db.prepare('DELETE FROM lineage_mastery WHERE discord_id = ?').run(discordId);
        db.prepare('DELETE FROM mastery_reward WHERE discord_id = ?').run(discordId);
        const insM = db.prepare('INSERT INTO lineage_mastery (discord_id, lineage, xp, updated_at) VALUES (?, ?, ?, ?)');
        const insR = db.prepare('INSERT INTO mastery_reward (discord_id, lineage, reward_id, unlocked_at) VALUES (?, ?, ?, ?)');
        for (const m of snap.mastery) insM.run(discordId, m.lineage, m.xp, m.updated_at);
        for (const r of snap.rewards) insR.run(discordId, r.lineage, r.reward_id, r.unlocked_at);
        const bal = shardBalance(discordId);
        if (bal !== snap.shards) ledgerStmt.run(discordId, 'shards', snap.shards - bal, snap.shards, 'fim do modo teste', t);
        // visuais ganhos ou comprados com os Shards de teste saem; os equipados voltam a ser os de antes
        repo.premium.removeExcept(discordId, snap.cosmetics ?? []);
        for (const k of COSMETIC_KINDS) repo.premium.unequip(discordId, k.id);
        for (const id of Object.values(snap.equippedCosmetics ?? {})) if (id) repo.premium.equip(discordId, id);
        const c = normalize(JSON.parse(snap.char) as CharacterRow);
        const cur = repo.getCharacter(discordId);
        if (cur && cur.coins !== c.coins) ledgerStmt.run(discordId, 'coins', c.coins - cur.coins, c.coins, 'fim do modo teste', t);
        repo.saveCharacter(c);
        db.prepare('DELETE FROM setting WHERE key = ?').run(key);
        return { ok: true as const, item: null, character: c };
      });
    },

    testSetTrait(discordId, slot, traitId) {
      return mutate(discordId, (c) => {
        if (!c.testMode) return { ok: false, error: 'Só no modo teste.' };
        if (!(slot >= 0 && slot < c.traitSlots)) return { ok: false, error: 'Espaço inválido' };
        if (traitId !== null && !getTrait(traitId)) return { ok: false, error: 'Traço inválido' };
        const next = c.traits.filter((id) => id !== traitId);
        if (traitId === null) next.splice(slot, 1);
        else if (slot < next.length) next[slot] = traitId;
        else next.push(traitId);
        c.traits = next.slice(0, c.traitSlots);
        c.traitPending = null;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    deleteCharacter(discordId) {
      // a ficha recomeça do zero: itens, ficha e progressão (o xp_ledger e o admin_audit ficam como histórico)
      tx(() => {
        db.prepare('DELETE FROM item WHERE discord_id = ?').run(discordId);
        db.prepare('DELETE FROM character WHERE discord_id = ?').run(discordId);
        for (const t of ['lineage_mastery', 'mastery_daily', 'mastery_reward', 'mission_progress', 'progress_event', 'training_session', 'rp_daily', 'active_match'])
          db.prepare(`DELETE FROM ${t} WHERE discord_id = ?`).run(discordId);
        db.prepare("UPDATE training_cycle SET status = 'abandoned', ended_at = ?, end_reason = 'ficha resetada' WHERE discord_id = ? AND status IN ('active', 'pending')").run(now(), discordId);
      });
    },

    copyAccount(from, to) {
      return tx(() => {
        const origem = getStmt.get(from) as { data: string } | undefined;
        if (!origem) return { ok: false as const, error: 'A conta de origem não tem ficha de jogo.' };
        if (from === to || repo.getCharacter(to) || repo.fichas.pendingOf(to)) return { ok: false as const, error: 'A conta de destino já tem ficha.' };
        const t = now();
        const linhas = (table: string, extra = '') => db.prepare(`SELECT * FROM ${table} WHERE discord_id = ?${extra}`).all(from) as Record<string, never>[];
        const inserir = (table: string, row: Record<string, unknown>) => {
          const cols = Object.keys(row);
          return db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...(Object.values(row) as never[]));
        };
        // cada peça ganha um id novo; a ficha (equipamento e builds) passa a apontar para ele
        const itens = linhas('item') as unknown as { id: string; data: string; created_at: number }[];
        const idsNovos: Record<string, string> = {};
        let data = origem.data;
        for (const it of itens) {
          const id = crypto.randomUUID();
          idsNovos[it.id] = id;
          data = data.replaceAll(JSON.stringify(it.id), JSON.stringify(id));
          insItem.run(id, to, JSON.stringify({ ...JSON.parse(it.data), id }), it.created_at);
        }
        const c = normalize({ ...(JSON.parse(data) as CharacterRow), discordId: to });
        upsertAccount.run(to, c.name, t);
        repo.saveCharacter(c);
        const motivo = `cópia da conta ${from}`;
        if (c.coins) ledgerStmt.run(to, 'coins', c.coins, c.coins, motivo, t);
        const shards = shardBalance(from);
        const tinha = shardBalance(to);
        if (shards) ledgerStmt.run(to, 'shards', shards, tinha + shards, motivo, t);
        // inclui o que já foi resgatado ou pago, para nada render de novo na conta nova
        for (const table of ['lineage_mastery', 'mastery_daily', 'mastery_reward', 'mission_progress', 'progress_event', 'rp_daily', 'tutorial', 'code_redeem', 'cosmetic_owned', 'cosmetic_equipped', 'pass_progress', 'pass_xp_event', 'pass_claim', 'ficha_trait']) {
          const rows = linhas(table);
          db.prepare(`DELETE FROM ${table} WHERE discord_id = ?`).run(to);
          for (const r of rows) inserir(table, { ...r, discord_id: to });
        }
        for (const { id: _id, ...r } of linhas('ficha_roll')) inserir('ficha_roll', { ...r, discord_id: to });
        for (const { id, ...r } of linhas('training_cycle', " AND status IN ('active', 'pending')")) {
          const novo = Number(inserir('training_cycle', { ...r, discord_id: to }).lastInsertRowid);
          for (const s of linhas('training_session').filter((x) => x.cycle_id === id)) inserir('training_session', { ...s, cycle_id: novo, discord_id: to });
        }
        // a aparência só pode ter uma dona: a chave da cópia leva a conta junto
        const f = repo.fichas.approvedOf(from);
        repo.fichas.deleteDraft(to);
        if (f) {
          const { id: _id, ...r } = linhas('ficha').find((x) => Number(x.id) === f.id)!;
          inserir('ficha', { ...r, discord_id: to, appearance_key: `${f.appearanceKey}#${to}`, review_channel: null, review_message: null });
        }
        // ponto de partida para o acerto na volta: o que mudou na cópia desde aqui vai para a conta de origem
        repo.setSetting(`copia:${to}`, JSON.stringify({ from, at: t, char: origem.data, shards, items: itens, idsNovos, mastery: linhas('lineage_mastery'), cosmetics: linhas('cosmetic_owned'), pass: linhas('pass_progress') }));
        return { ok: true as const, character: repo.getCharacter(to)!, shards, items: itens.length };
      });
    },

    returnAccount(from, to) {
      return tx(() => {
        const [copia, antes] = [repo.getCharacter(from), repo.getCharacter(to)];
        if (!copia || !antes) return { ok: false as const, error: 'As duas contas precisam ter ficha de jogo.' };
        const raw = repo.getSetting(`copia:${from}`);
        const foto = raw ? (JSON.parse(raw) as { from: string; at: number; char: string; shards: number; items: { id: string }[]; idsNovos: Record<string, string> }) : null;
        if (foto?.from !== to) return { ok: false as const, error: 'A conta não é cópia da outra.' };
        const t = now();
        const linhas = (table: string, uid: string) => db.prepare(`SELECT * FROM ${table} WHERE discord_id = ?`).all(uid) as Record<string, unknown>[];
        const limpar = (table: string) => db.prepare(`DELETE FROM ${table} WHERE discord_id = ?`).run(to);
        const inserir = (table: string, row: Record<string, unknown>, ignora = false) => {
          const cols = Object.keys(row);
          return db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})${ignora ? ' ON CONFLICT DO NOTHING' : ''}`).run(...(Object.values(row) as never[]));
        };
        // estado: vale o da cópia. Já resgatado ou possuído: junta os dois lados, para nada render de novo nem sumir
        const ESTADO = ['lineage_mastery', 'mastery_daily', 'mastery_reward', 'mission_progress', 'rp_daily', 'tutorial', 'cosmetic_equipped', 'pass_progress', 'ficha_trait'];
        const JUNTA = ['progress_event', 'code_redeem', 'cosmetic_owned', 'pass_xp_event', 'pass_claim'];
        const saldo = shardBalance(to);
        repo.setSetting(`volta:${to}`, JSON.stringify({ from, at: t, char: antes, shards: saldo, items: linhas('item', to), tabelas: Object.fromEntries([...ESTADO, 'cosmetic_owned'].map((x) => [x, linhas(x, to)])) }));

        // peças: as da foto voltam ao id antigo; as ganhas na cópia recebem um novo; as que a origem ganhou depois ficam
        for (const it of foto.items) delItem.run(it.id, to);
        const idAntigo = new Map(Object.entries(foto.idsNovos).map(([velho, novo]) => [novo, velho]));
        let data = JSON.stringify(copia);
        const itens = linhas('item', from) as { id: string; data: string; created_at: number }[];
        for (const it of itens) {
          const id = idAntigo.get(it.id) ?? crypto.randomUUID();
          data = data.replaceAll(JSON.stringify(it.id), JSON.stringify(id));
          insItem.run(id, to, JSON.stringify({ ...JSON.parse(it.data), id }), it.created_at);
        }
        const c = normalize({ ...(JSON.parse(data) as CharacterRow), discordId: to });
        const base = normalize(JSON.parse(foto.char) as CharacterRow);
        const ganhou = (depois = 0, na = 0) => Math.max(0, depois - na);
        c.coins += ganhou(antes.coins, base.coins);
        for (const [k, n] of Object.entries(antes.materials) as [MaterialId, number][]) if (n > (base.materials[k] ?? 0)) c.materials[k] = (c.materials[k] ?? 0) + n - (base.materials[k] ?? 0);
        for (const k of Object.keys(antes.freeRolls) as (keyof typeof antes.freeRolls)[]) c.freeRolls[k] += ganhou(antes.freeRolls[k], base.freeRolls[k]);
        upsertAccount.run(to, c.name, t);
        repo.saveCharacter(c);
        const motivo = `volta da conta ${from}`;
        if (c.coins !== antes.coins) ledgerStmt.run(to, 'coins', c.coins - antes.coins, c.coins, motivo, t);
        const shards = shardBalance(from) + ganhou(saldo, foto.shards);
        if (shards !== saldo) ledgerStmt.run(to, 'shards', shards - saldo, shards, motivo, t);

        // Passe Premium comprado na própria conta depois da cópia continua valendo
        const premium = linhas('pass_progress', to).filter((x) => x.premium_at != null);
        for (const table of ESTADO) {
          limpar(table);
          for (const r of linhas(table, from)) inserir(table, { ...r, discord_id: to });
        }
        for (const p of premium)
          db.prepare('UPDATE pass_progress SET premium_at = ?, premium_price = ?, premium_source = ? WHERE season_id = ? AND discord_id = ? AND premium_at IS NULL').run(...([p.premium_at, p.premium_price, p.premium_source, p.season_id, to] as never[]));
        for (const table of JUNTA) for (const r of linhas(table, from)) inserir(table, { ...r, discord_id: to }, true);
        for (const { id: _id, ...r } of linhas('ficha_roll', from)) if (Number(r.created_at) > foto.at) inserir('ficha_roll', { ...r, discord_id: to });

        // treinos: o ciclo aberto da origem é o mesmo que a cópia levou; volta o da cópia, com o histórico dela
        const aberto = "SELECT id FROM training_cycle WHERE discord_id = ? AND status IN ('active', 'pending')";
        db.prepare(`DELETE FROM training_session WHERE cycle_id IN (${aberto})`).run(to);
        db.prepare("DELETE FROM training_cycle WHERE discord_id = ? AND status IN ('active', 'pending')").run(to);
        const sessoes = linhas('training_session', from);
        for (const { id, ...r } of linhas('training_cycle', from)) {
          const novo = Number(inserir('training_cycle', { ...r, discord_id: to }).lastInsertRowid);
          for (const s of sessoes) if (s.cycle_id === id) inserir('training_session', { ...s, cycle_id: novo, discord_id: to });
        }

        // ficha e foto. A aparência só pode ter uma dona: a chave só muda se a cópia trocou de aparência
        const [fc, fo] = [repo.fichas.approvedOf(from), repo.fichas.approvedOf(to)];
        if (fc) {
          const { id: _id, discord_id: _d, review_channel: _c, review_message: _m, ...r } = linhas('ficha', from).find((x) => Number(x.id) === fc.id)!;
          r.appearance_key = fo && fc.appearanceKey === `${fo.appearanceKey}#${from}` ? fo.appearanceKey : `${fc.appearanceKey}#${to}`;
          if (fo) db.prepare(`UPDATE ficha SET ${Object.keys(r).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...([...Object.values(r), fo.id] as never[]));
          else inserir('ficha', { ...r, discord_id: to });
        }
        for (const { id: _id, ...r } of linhas('ficha_swap', from)) if (r.status === 'aprovada') inserir('ficha_swap', { ...r, discord_id: to, review_channel: null, review_message: null });

        // partidas jogadas na cópia (perfil e ranking)
        const partidas = linhas('match_player', from);
        for (const r of partidas) inserir('match_player', { ...r, discord_id: to });

        // competições: vaga, escalação, números e prêmios trocam de conta (o id também aparece dentro dos JSON)
        const [de, para] = [JSON.stringify(from), JSON.stringify(to)];
        const trocar = (table: string, col: string, onde: string, id: unknown) =>
          db.prepare(`UPDATE ${table} SET ${col} = REPLACE(${col}, ?, ?) WHERE ${onde} = ?`).run(de, para, id as never);
        const times: string[] = [];
        for (const e of linhas('event_entry', from)) {
          const ev = Number(e.event_id);
          if (repo.events.entryOf(ev, to)) continue;
          db.prepare('UPDATE event_entry SET discord_id = ? WHERE event_id = ? AND discord_id = ?').run(to, ev, from);
          trocar('event_lineup', 'data', 'event_id', ev);
          trocar('event_match', 'lines', 'event_id', ev);
          trocar('event', 'data', 'id', ev);
          times.push(String(e.team));
        }
        for (const p of linhas('bl_player', from)) {
          const ed = Number(p.edition_id);
          if (db.prepare('SELECT 1 FROM bl_player WHERE edition_id = ? AND discord_id = ?').get(ed, to)) continue;
          db.prepare('UPDATE bl_player SET discord_id = ? WHERE edition_id = ? AND discord_id = ?').run(to, ed, from);
          trocar('bl_player', 'data', 'edition_id', ed);
          trocar('bl_edition', 'data', 'id', ed);
          for (const col of ['rosters', 'lines']) trocar('bl_match', col, 'edition_id', ed);
          times.push('Blue Lock');
        }
        for (const table of ['event_award', 'event_interest', 'bl_award']) {
          for (const r of linhas(table, from)) inserir(table, { ...r, discord_id: to }, true);
          db.prepare(`DELETE FROM ${table} WHERE discord_id = ?`).run(from);
        }
        // boost da conta antiga que ia para a cópia volta a ficar nela
        db.prepare("UPDATE boost_ligacao SET para = '' WHERE discord_id = ? AND para = ?").run(to, from);
        return { ok: true as const, character: repo.getCharacter(to)!, shards, items: itens.length, matches: partidas.length, teams: times };
      });
    },

    setArea(discordId, area) {
      return mutate(discordId, (c) => {
        c.area = area;
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    reachArea(discordId, area) {
      const c = repo.getCharacter(discordId);
      if (!c || areaReached(c.area, area)) return false;
      return repo.setArea(discordId, area).ok;
    },

    buyNode(discordId, nodeId) {
      return mutate(discordId, (c) => {
        const prob = buyProblem(c, nodeId);
        if (prob) return { ok: false, error: prob };
        c.tree.push(nodeId);
        c.autoTree = false;
        refreshTree(c);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    resetTree(discordId) {
      return mutate(discordId, (c) => {
        const cost = treeResetCost(c.level);
        if (c.coins < cost) return { ok: false, error: `Refazer a árvore custa ${cost} moedas` };
        if (cost) addCoins(c, -cost, 'refazer árvore');
        c.tree = [];
        c.loadout = [];
        c.autoTree = false;
        refreshTree(c);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    setAutoTree(discordId, on) {
      return mutate(discordId, (c) => {
        c.autoTree = on;
        refreshTree(c);
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    setLoadout(discordId, ids) {
      return mutate(discordId, (c) => {
        const prob = loadoutProblem(c, ids);
        if (prob) return { ok: false, error: prob };
        c.loadout = [...ids];
        repo.saveCharacter(c);
        return { ok: true, item: null, character: c };
      });
    },

    createLoginToken(discordId) {
      const token = randomBytes(24).toString('base64url');
      db.prepare('DELETE FROM login_token WHERE expires < ?').run(Date.now());
      db.prepare('INSERT INTO login_token (token, discord_id, expires) VALUES (?, ?, ?)').run(token, discordId, Date.now() + 10 * 60_000);
      return token;
    },

    consumeLoginToken(token) {
      const r = db.prepare('SELECT discord_id AS id, expires FROM login_token WHERE token = ?').get(token) as { id: string; expires: number } | undefined;
      db.prepare('DELETE FROM login_token WHERE token = ?').run(token);
      if (!r || r.expires < Date.now()) return null;
      return { session: repo.createSession(r.id), discordId: r.id };
    },

    createSession(discordId) {
      const id = randomBytes(32).toString('base64url');
      db.prepare('DELETE FROM site_session WHERE expires < ?').run(Date.now());
      db.prepare('INSERT INTO site_session (id, discord_id, expires) VALUES (?, ?, ?)').run(id, discordId, Date.now() + 7 * 86_400_000);
      return id;
    },

    sessionUser(session) {
      const r = db.prepare('SELECT discord_id AS id, expires FROM site_session WHERE id = ?').get(session) as { id: string; expires: number } | undefined;
      return r && r.expires > Date.now() ? r.id : null;
    },

    siteStamp(discordId) {
      const partes = [
        'SELECT data FROM character WHERE discord_id = ?',
        'SELECT MAX(id) FROM currency_ledger WHERE discord_id = ?',
        'SELECT MAX(id) FROM xp_ledger WHERE discord_id = ?',
        'SELECT SUM(progress) + COUNT(completed_at) + COUNT(rewarded_at) FROM mission_progress WHERE discord_id = ?',
        'SELECT SUM(blocks) + SUM(xp) FROM rp_daily WHERE discord_id = ?',
        'SELECT COUNT(*) FROM training_session WHERE discord_id = ?',
        'SELECT SUM(xp) FROM lineage_mastery WHERE discord_id = ?',
        'SELECT COUNT(*) FROM item WHERE discord_id = ?',
        'SELECT SUM(xp) + COUNT(premium_at) FROM pass_progress WHERE discord_id = ?',
        'SELECT COUNT(*) FROM pass_claim WHERE discord_id = ?',
        'SELECT COUNT(*) FROM cosmetic_owned WHERE discord_id = ?',
      ];
      const linha = db.prepare(`SELECT ${partes.map((p, k) => `(${p}) AS p${k}`).join(', ')}`).get(...partes.map(() => discordId)) as Record<string, unknown>;
      return createHash('sha1').update(partes.map((_, k) => String(linha[`p${k}`] ?? '')).join('|')).digest('base64url');
    },

    deleteSession(session) {
      db.prepare('DELETE FROM site_session WHERE id = ?').run(session);
    },

    fichas: null as unknown as FichaStore,
    progress: null as unknown as ProgressService,
    events: null as unknown as EventStore,
    bluelock: null as unknown as BlueLockStore,
    tutorial: null as unknown as TutorialStore,
    boost: null as unknown as BoostStore,
    tag: null as unknown as TagStore,
    premium: null as unknown as PremiumStore,
    sales: null as unknown as SalesStore,
    pass: null as unknown as PassStore,
    weekly: null as unknown as WeeklyStore,

    rosterOf(discordId) {
      const c = repo.getCharacter(discordId);
      if (!c) return null;
      const g = repo.gearOf(discordId);
      const tal = talentFx(c);
      return {
        name: c.name,
        attrs: { ...c.attrs },
        lineages: [...c.lineages],
        loadout: [...c.loadout],
        techs: { ...c.techs },
        variants: { ...c.variants },
        gear: { ...g.gear },
        gearFx: { folegoRegen: g.folegoRegen + tal.folegoRegen, fluxoGanho: g.fluxoGanho, sprintCusto: g.sprintCusto, cdReduce: tal.cdReduce, uniques: [...g.uniques] },
        traits: [...(c.traits ?? [])],
        flow: c.flows?.equipped ?? null,
        rarity: getLineage(c.lineages[0])?.rarity ?? null,
        portrait: portraitOf(discordId),
        cosmetics: (() => {
          const eq = repo.premium.equipped(discordId);
          return { aura: eq.aura ?? null, trilha: eq.trilha ?? null, entrada: eq.entrada ?? null, comemoracao: eq.comemoracao ?? null };
        })(),
      };
    },

    close() {
      db.close();
    },
  };

  const ctx: Ctx = {
    db,
    tx,
    now,
    getChar: (id) => repo.getCharacter(id),
    saveChar: (c) => repo.saveCharacter(c),
    grantGoods: (id, g, reason) => void repo.grant(id, { coins: g.coins, materials: g.materials }, reason),
    notify: (id, kind, data) => void db.prepare('INSERT INTO notification (discord_id, kind, data, created_at) VALUES (?, ?, ?, ?)').run(id, kind, JSON.stringify(data), now()),
    setting: (key) => repo.getSetting(key),
    // XP do Passe de Batalha: todo evento de progressão novo passa aqui (o passe nasce depois, ver abaixo)
    progressEvent: (id, ref, kind, stats) => void repo.pass?.onEvent(id, ref, kind, stats),
  };
  repo.progress = createProgress(ctx);

  repo.events = createEventStore({
    db,
    tx,
    now,
    getChar: (id) => repo.getCharacter(id),
    getChars,
    grantGoods: (id, g, reason) => void repo.grant(id, { coins: g.coins, items: g.items }, reason),
    grantXp: (id, xp, ref, reason) => void repo.grantXp(id, xp, { ref, reason, source: 'evento' }),
    grantShards: (id, n, reason) => void repo.grantShards(id, n, reason),
    countOfficial: (id, ev) => void repo.progress.recordOfficialEvent(id, ev, 'sistema'),
    reachArea: (id, area) => repo.reachArea(id, area),
    roster: (id) => repo.rosterOf(id),
    elsewhere: (id) => (repo.bluelock.playing(id) ? 'Você está inscrito no Blue Lock desta semana. Cada pessoa disputa uma competição por vez.' : null),
  });

  repo.bluelock = createBlueLockStore({
    db,
    tx,
    now,
    getChar: (id) => repo.getCharacter(id),
    roster: (id) => repo.rosterOf(id),
    grantGoods: (id, g, reason) => void repo.grant(id, { coins: g.coins, items: g.items, ...(g.ascensao ? { materials: { ascensao: g.ascensao } } : {}) }, reason),
    grantXp: (id, xp, ref, reason) => void repo.grantXp(id, xp, { ref, reason, source: 'evento' }),
    grantShards: (id, n, reason) => void repo.grantShards(id, n, reason),
    countOfficial: (id, ref) => void repo.progress.recordOfficialEvent(id, ref, 'sistema'),
    reachArea: (id, area) => repo.reachArea(id, area),
    inRegionais: (id) => {
      const ev = repo.events.active();
      return !!ev && !!repo.events.entryOf(ev.id, id);
    },
  });

  const recompensas: Parameters<typeof createBoostStore>[0] = {
    db,
    tx,
    now,
    getChar: (id) => repo.getCharacter(id),
    saveChar: (c) => repo.saveCharacter(c),
    payShards: (id, n, reason) => {
      const r = repo.grantShards(id, n, reason);
      if (!r.ok) throw new Error(r.error);
    },
  };
  repo.boost = createBoostStore(recompensas);
  repo.tag = createTagStore(recompensas);

  repo.tutorial = createTutorialStore({
    db,
    tx,
    now,
    getChar: (id) => repo.getCharacter(id),
    getSetting: (k) => repo.getSetting(k),
    setSetting: (k, v) => repo.setSetting(k, v),
    payCoins: (id, coins, reason) => void repo.grant(id, { coins }, reason),
    payXp: (id, xp, ref, reason) => void repo.progress.xp.award(id, xp, 'tutorial', ref, reason),
    payShards: (id, n, reason) => {
      // dentro da transação do resgate: erro desfaz tudo (nada pago, resgate não marcado)
      const r = repo.grantShards(id, n, reason);
      if (!r.ok) throw new Error(r.error);
    },
  });

  repo.premium = createPremiumStore({
    db,
    tx,
    now,
    balance: (id) => shardBalance(id),
    ledger: (id, delta, balance, reason) => void ledgerStmt.run(id, 'shards', delta, balance, reason, Date.now()),
    history: (id, limit) => repo.shards(id, limit).history,
    getSetting: (k) => repo.getSetting(k),
    setSetting: (k, v) => repo.setSetting(k, v),
    goods: (id, g, reason) => {
      const c = repo.getCharacter(id);
      if (!c) return false;
      const fit = (have: number, delta: number) => Math.max(delta, -Math.max(0, have));
      const materials = Object.fromEntries((Object.entries(g.materials) as [MaterialId, number][]).map(([m, q]) => [m, fit(c.materials[m] ?? 0, q)]));
      return !!repo.grant(id, { coins: fit(c.coins, g.coins), materials }, reason);
    },
    tutorialShards: () => repo.tutorial.reward().shards,
    paymentsReady: opts.paymentsReady ?? (() => false),
  });
  repo.sales = createSalesStore(db, now);

  const ledgerShards = (id: string, delta: number, balance: number, reason: string) => void ledgerStmt.run(id, 'shards', delta, balance, reason, Date.now());

  repo.pass = createPassStore({
    db,
    tx,
    now,
    getSetting: (k) => repo.getSetting(k),
    setSetting: (k, v) => repo.setSetting(k, v),
    hasChar: (id) => !!repo.getCharacter(id),
    balance: (id) => shardBalance(id),
    ledger: ledgerShards,
    deliver: (id, r: PassReward, ref, reason) => deliverReward(id, r, ref, reason),
  });

  const devIds = new Set(opts.devIds ?? devIdsFromEnv());
  repo.weekly = createWeeklyStore({
    db,
    tx,
    now,
    getSetting: (k) => repo.getSetting(k),
    setSetting: (k, v) => repo.setSetting(k, v),
    balance: (id) => shardBalance(id),
    premium: repo.premium,
    isDev: (id) => devIds.has(id),
    audit: (actor, action, data) => repo.progress.audit(actor, action, null, data),
  });

  /** Entrega uma recompensa do passe (dentro da transação do resgate: erro desfaz o resgate). */
  function deliverReward(id: string, r: PassReward, ref: string, reason: string): string | undefined {
    const fail = (msg: string): never => {
      throw new Error(msg);
    };
    switch (r.type) {
      case 'moedas':
        if (!repo.grant(id, { coins: r.amount }, reason)) fail('Sem ficha');
        return;
      case 'material':
        if (!repo.grant(id, { materials: { [r.material]: r.amount } }, reason)) fail('Sem ficha');
        return;
      case 'item': {
        const c = repo.getCharacter(id) ?? fail('Sem ficha');
        const it = rollItem(Math.random, r.slot ?? passItemSlot(Math.random, c.position === 'goleiro'), r.rarity, now());
        repo.grant(id, { items: [it] }, reason);
        return;
      }
      case 'giro': {
        const c = repo.getCharacter(id) ?? fail('Sem ficha');
        c.freeRolls[r.kind] += r.amount;
        repo.saveCharacter(c);
        return;
      }
      case 'shards': {
        const g = repo.grantShards(id, r.amount, reason);
        if (!g.ok) fail(g.error);
        return;
      }
      case 'xp': {
        const a = repo.progress.xp.award(id, r.amount, 'passe', ref, reason);
        if (!a.character) fail('Sem ficha');
        return;
      }
      case 'flow': {
        const c = repo.getCharacter(id) ?? fail('Sem ficha');
        if (c.flows.owned[r.id]) {
          const g = repo.grantShards(id, FLOW_DUPLICATE_REFUND, `${reason} (Flow repetido)`);
          if (!g.ok) fail(g.error);
          return `já tinha: +${FLOW_DUPLICATE_REFUND} Ego Shards`;
        }
        c.flows.owned[r.id] = 1;
        repo.saveCharacter(c);
        return;
      }
      case 'cosmetico': {
        const g = repo.premium.grant(id, r.id, 'passe');
        if (!g.ok) return fail(g.error);
        if (!g.added) return 'já estava na coleção';
        if (!repo.premium.equipped(id)[getCosmeticKind(r.id)]) repo.premium.equip(id, r.id);
        return;
      }
    }
  }
  const getCosmeticKind = (cid: string) => COSMETICS.find((c) => c.id === cid)!.kind;

  repo.fichas = createFichaStore(db, {
    onApprove(discordId, data, pity) {
      const profile: CharacterProfile = { age: data.age, sex: data.sex, appearance: data.appearance };
      const existing = repo.getCharacter(discordId);
      if (existing) {
        // já tinha ficha de jogo (de antes do /ficha guiado): ganha só o nome e os dados de roleplay
        existing.name = data.name;
        existing.profile = profile;
        if (data.trait && !existing.traits.length) existing.traits = [data.trait];
        repo.saveCharacter(existing);
        return;
      }
      repo.createCharacter({ discordId, name: data.name, lineage: data.lineage, pity, profile, traits: data.trait ? [data.trait] : [] });
    },
    current(discordId) {
      const c = repo.getCharacter(discordId);
      return c ? { name: c.name, appearance: c.profile?.appearance ?? null } : null;
    },
    onSwap(discordId, to) {
      const c = repo.getCharacter(discordId);
      if (!c) return;
      if (to.name) c.name = to.name;
      if (to.appearance && c.profile) c.profile.appearance = to.appearance;
      repo.saveCharacter(c);
    },
  });
  return repo;
}
