// Banco de dados (docs/PLANO.md seção 13, fase 6): ficha do jogador e histórico de partidas.
// Usa o SQLite embutido do Node (node:sqlite), sem dependência nativa. A interface `Repo` é o que o resto
// do projeto usa — trocar por Postgres no lançamento é reimplementar estas funções.

import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  activeSlotsAt,
  addXp,
  attrPointsAt,
  AWAKENING_LEVEL,
  getLineage,
  rarityPointsAt,
  rollLineage,
  applyUpgrade,
  dismantleYield,
  gearSummary,
  itemScore,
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
  dailyMissions,
  rollLineage as rollLineageGiro,
  autoBuy,
  buyProblem,
  fillLoadout,
  loadoutProblem,
  nodesForTechs,
  talentBonuses,
  techsFromTree,
  treeResetCost,
  type Area,
  type LineageDef,
  type MissionStat,
  type Rarity,
  type Attrs,
  type AttrKey,
  type GearSlot,
  type GearSummary,
  type Item,
  type MaterialId,
  type PityState,
} from '@ego/content';
import { createFichaStore, type FichaStore, type Sex } from './ficha';

export * from './ficha';

/** Dados de roleplay vindos da ficha aprovada. */
export interface CharacterProfile {
  age: number;
  sex: Sex;
  appearance: { character: string; work: string };
}

export interface CharacterRow {
  discordId: string;
  name: string;
  position: 'linha' | 'goleiro';
  level: number;
  xp: number;
  attrs: Attrs;
  /** Pontos de atributo ainda não gastos. */
  freePoints: number;
  /** Linhagens, a primeira é a principal. */
  lineages: string[];
  techs: Record<string, number>;
  loadout: string[];
  variants: Record<string, 'A' | 'B'>;
  pity: PityState;
  /** Moeda de jogo (toda mudança passa pelo currency_ledger). */
  coins: number;
  /** Maior área alcançada (libera dificuldades e treinos). */
  area: Area;
  /** Vitórias seguidas contra bots. */
  streak: number;
  /** Partidas do dia (horário de Brasília) para o bônus de foco. */
  daily: { day: string; matches: number };
  /** Item equipado por espaço. */
  equipped: Partial<Record<GearSlot, string>>;
  materials: Partial<Record<MaterialId, number>>;
  /** Gasta pontos sozinho ao subir de nível (desliga quando o jogador distribui na mão). */
  autoAttrs: boolean;
  /** Nós da árvore comprados (técnicas, evoluções, talentos, Despertar). */
  tree: string[];
  /** Compra nós sozinho ao subir de nível (desliga quando o jogador compra na mão). */
  autoTree: boolean;
  /** Linhagens que o jogador tem (cópias; acima de 1 vira Ressonância). */
  owned: Record<string, number>;
  /** Missões do dia: contadores, missões resgatadas e check-in. */
  missions: { day: string; stats: Partial<Record<MissionStat, number>>; claimed: string[]; checkin: boolean };
  /** Idade, sexo e aparência (fichas criadas pelo /ficha guiado). */
  profile?: CharacterProfile;
  createdAt: number;
  updatedAt: number;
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
];

/** Dia no horário de Brasília (UTC−3), para o bônus de foco. */
export function dayKey(now = Date.now()): string {
  return new Date(now - 3 * 3600_000).toISOString().slice(0, 10);
}

/** Preenche campos novos em fichas antigas. */
function normalize(c: CharacterRow): CharacterRow {
  c.coins ??= 0;
  c.area ??= 'regional';
  c.streak ??= 0;
  c.daily ??= { day: dayKey(), matches: 0 };
  c.equipped ??= {};
  c.materials ??= {};
  c.autoAttrs ??= true;
  c.autoTree ??= true;
  // fichas antigas: técnicas vinham sem árvore → vira nós comprados
  c.tree ??= nodesForTechs(c.techs ?? {});
  c.owned ??= Object.fromEntries(c.lineages.map((id) => [id, 1]));
  c.missions ??= { day: dayKey(), stats: {}, claimed: [], checkin: false };
  if (c.missions.day !== dayKey()) c.missions = { day: dayKey(), stats: {}, claimed: [], checkin: false };
  return c;
}

/** Tetos de atributo: da linhagem principal, +1 na especialidade de cada secundária (máximo 20). */
export function capsOf(c: Pick<CharacterRow, 'lineages'> & { tree?: string[] }): Attrs {
  const main = getLineage(c.lineages[0]);
  const caps = { ...(main?.caps ?? { finalizacao: 10, passe: 10, drible: 10, velocidade: 10, defesa: 10, fisico: 10, reflexo: 10 }) };
  for (const id of c.lineages.slice(1)) {
    const l = getLineage(id);
    if (l) caps[l.specialty] = Math.min(20, caps[l.specialty] + 1);
  }
  if (c.tree) for (const [k, v] of Object.entries(talentBonuses({ tree: c.tree, lineages: c.lineages }).caps) as [AttrKey, number][]) caps[k] = Math.min(20, caps[k] + v);
  return caps;
}

/** Talentos que valem na partida (fôlego por turno e recarga menor). */
export function talentFx(c: Pick<CharacterRow, 'tree' | 'lineages'>): { folegoRegen: number; cdReduce: number } {
  const b = talentBonuses(c);
  return { folegoRegen: b.folegoRegen, cdReduce: b.cdReduce };
}

/** Recalcula técnicas e montagem a partir da árvore (e compra sozinho se o automático estiver ligado). */
export function refreshTree(c: CharacterRow): void {
  if (c.autoTree) autoBuy(c);
  c.techs = techsFromTree(c.tree);
  c.loadout = fillLoadout(c, c.loadout ?? []);
}

/** Espaços de linhagem pelo nível (1ª no 1, 2ª no 10, 3ª no 30). */
export const lineageSlotsAt = (level: number) => (level >= 30 ? 3 : level >= 10 ? 2 : 1);

/** Custo de redistribuir atributos: grátis até o nível 10. */
export const respecCost = (level: number) => (level <= 10 ? 0 : 50 * level);

export type RankKind = 'nivel' | 'vitorias' | 'gols';

export type SpinResult = { lineage: LineageDef; rarity: Rarity; isNew: boolean; copies: number };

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
  createCharacter(input: { discordId: string; name: string; position?: 'linha' | 'goleiro'; lineage?: string; rng?: () => number; pity?: PityState; profile?: CharacterProfile }): CharacterRow;
  saveCharacter(c: CharacterRow): void;
  /** Soma XP, sobe de nível e gasta os pontos novos (temporário até existir a tela de atributos). */
  grantXp(discordId: string, gained: number): { before: CharacterRow; after: CharacterRow; levelsUp: number } | null;
  recordMatch(m: MatchRecord): number;
  /** Itens do jogador. */
  items(discordId: string): Item[];
  /** Itens equipados (na ordem dos espaços). */
  equippedItems(discordId: string): Item[];
  /** Resumo do equipamento para a partida. */
  gearOf(discordId: string): GearSummary;
  /** Dá moedas, materiais e itens (registra no ledger e no drop_log). Itens melhores são equipados sozinhos. */
  grant(discordId: string, g: Grant, source: string): CharacterRow | null;
  /** Conta uma partida do dia e a sequência de vitórias. Devolve partidas do dia ANTES desta e a sequência DEPOIS. */
  countMatch(discordId: string, result: 'win' | 'draw' | 'loss', vsBots: boolean): { matchesToday: number; streak: number } | null;
  equip(discordId: string, itemId: string): ForgeResult;
  unequip(discordId: string, slot: GearSlot): ForgeResult;
  upgrade(discordId: string, itemId: string, rng?: () => number): ForgeResult;
  reforge(discordId: string, itemId: string, index: number, rng?: () => number): ForgeResult;
  dismantle(discordId: string, itemId: string): ForgeResult;
  ledger(discordId: string, limit?: number): { delta: number; balance: number; reason: string; createdAt: number }[];
  /** Gasta pontos livres num atributo (respeitando o teto). */
  spendPoints(discordId: string, attr: AttrKey, n: number): ForgeResult;
  /** Devolve todos os pontos (grátis até o nível 10). */
  resetAttrs(discordId: string): ForgeResult;
  setAutoAttrs(discordId: string, on: boolean): ForgeResult;
  /** Giro de linhagem (1 ou 10) com garantia. */
  spin(discordId: string, count: 1 | 10, rng?: () => number): { ok: true; results: SpinResult[]; character: CharacterRow } | { ok: false; error: string };
  /** Põe uma linhagem num espaço (0 = principal). Trocar a principal devolve os pontos de atributo. */
  setLineage(discordId: string, slot: number, lineageId: string | null): ForgeResult;
  /** Soma contadores das missões do dia. */
  track(discordId: string, stats: Partial<Record<MissionStat, number>>): void;
  claimMission(discordId: string, missionId: string): ForgeResult;
  checkin(discordId: string): ForgeResult;
  ranking(kind: RankKind, limit?: number): { discordId: string; name: string; value: number; level: number; lineage: string }[];
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  /** Drops gravados depois do id (para anúncios). */
  dropsSince(id: number): { id: number; discordId: string; source: string; data: string; createdAt: number }[];
  lastDropId(): number;
  deleteCharacter(discordId: string): void;
  setArea(discordId: string, area: Area): ForgeResult;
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
  matchesOf(discordId: string, limit?: number): { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
  /** Criação de ficha guiada (rascunho, giros iniciais, análise). */
  fichas: FichaStore;
  close(): void;
}

/** Ordem de gasto automático dos pontos: dos tetos mais altos da linhagem principal para os mais baixos. */
function spendOrder(lineageId: string): AttrKey[] {
  const l = getLineage(lineageId);
  if (!l) return ['finalizacao', 'passe', 'drible', 'velocidade', 'defesa', 'fisico'];
  return (Object.entries(l.caps) as [AttrKey, number][]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** Pontos de atributo disponíveis no nível (nível + raridade da principal). */
export function totalPoints(c: Pick<CharacterRow, 'level' | 'lineages'>): number {
  const main = getLineage(c.lineages[0]);
  return attrPointsAt(c.level) + (main ? rarityPointsAt(main.rarity, c.level) : 0);
}

/** Gasta pontos livres até os tetos da linhagem (2 rodadas para os dois primeiros, 1 para o resto). */
export function autoSpend(c: CharacterRow): void {
  const main = getLineage(c.lineages[0]);
  if (!main) return;
  const caps = capsOf(c);
  const order = spendOrder(main.id).slice(0, 6);
  while (c.freePoints > 0) {
    let moved = false;
    for (let i = 0; i < order.length && c.freePoints > 0; i++) {
      const k = order[i];
      const rounds = i < 2 ? 2 : 1;
      for (let r = 0; r < rounds && c.freePoints > 0; r++) {
        if (c.attrs[k] >= caps[k]) break;
        c.attrs[k]++;
        c.freePoints--;
        moved = true;
      }
    }
    if (!moved) break; // o que não cabe nos tetos fica guardado
  }
}

/** Técnicas e montagem a partir da árvore (nome antigo mantido para quem já chamava). */
export function autoLoadout(c: CharacterRow): void {
  c.tree ??= [];
  c.autoTree ??= true;
  refreshTree(c);
}
void activeSlotsAt;
void AWAKENING_LEVEL;

export function openDb(file: string): Repo {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  // a Activity e o bot abrem o mesmo arquivo
  db.exec('PRAGMA busy_timeout = 5000');
  for (const sql of MIGRATIONS) db.exec(sql);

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

  /** Devolve os pontos gastos para "livres". */
  const refundAttrs = (c: CharacterRow) => {
    c.attrs = { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 };
    c.freePoints = totalPoints(c);
  };

  /** Toda moeda passa pelo ledger (seção 13). */
  const addCoins = (c: CharacterRow, delta: number, reason: string) => {
    c.coins += delta;
    ledgerStmt.run(c.discordId, 'coins', delta, c.coins, reason, Date.now());
  };

  /** Equipa o item novo se o espaço está vazio ou se ele é melhor (temporário até existir a mochila no bot/site). */
  const autoEquip = (c: CharacterRow, it: Item) => {
    if (SLOTS[it.slot].keeperOnly && c.position !== 'goleiro') return;
    const curId = c.equipped[it.slot];
    const cur = curId ? getItem(c.discordId, curId) : null;
    const main = spendOrder(c.lineages[0]).slice(0, 2);
    if (!cur || itemScore(it, main) > itemScore(cur, main)) c.equipped[it.slot] = it.id;
  };

  const repo: Repo = {
    getCharacter(discordId) {
      const row = getStmt.get(discordId) as { data: string } | undefined;
      return row ? normalize(JSON.parse(row.data) as CharacterRow) : null;
    },

    createCharacter({ discordId, name, position = 'linha', lineage, rng = Math.random, pity: pity0, profile }) {
      const existing = repo.getCharacter(discordId);
      if (existing) return existing;
      let lin = lineage ? getLineage(lineage) : undefined;
      let pity: PityState = pity0 ?? { sinceLegendary: 0, sinceMythic: 0 };
      if (!lin) {
        const r = rollLineage(rng, position, pity);
        lin = r.lineage;
        pity = r.pity;
      }
      const now = Date.now();
      const c: CharacterRow = {
        discordId,
        name,
        position: lin.position,
        level: 1,
        xp: 0,
        attrs: { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 },
        freePoints: 0,
        lineages: [lin.id],
        techs: {},
        loadout: [],
        variants: {},
        pity,
        coins: 0,
        area: 'regional',
        streak: 0,
        daily: { day: dayKey(now), matches: 0 },
        equipped: {},
        materials: {},
        autoAttrs: true,
        tree: [],
        autoTree: true,
        owned: { [lin.id]: 1 },
        missions: { day: dayKey(now), stats: {}, claimed: [], checkin: false },
        ...(profile ? { profile } : {}),
        createdAt: now,
        updatedAt: now,
      };
      c.freePoints = totalPoints(c);
      autoSpend(c);
      autoLoadout(c);
      upsertAccount.run(discordId, name, now);
      repo.saveCharacter(c);
      return c;
    },

    saveCharacter(c) {
      c.updatedAt = Date.now();
      upsertChar.run(c.discordId, JSON.stringify(c), c.level, c.updatedAt);
    },

    grantXp(discordId, gained) {
      const c = repo.getCharacter(discordId);
      if (!c) return null;
      const before = structuredClone(c);
      const pointsBefore = totalPoints(c);
      const r = addXp(c.level, c.xp, gained);
      c.level = r.level;
      c.xp = r.xp;
      c.freePoints += totalPoints(c) - pointsBefore;
      if (c.autoAttrs) autoSpend(c);
      autoLoadout(c);
      repo.saveCharacter(c);
      return { before, after: c, levelsUp: r.levelsUp };
    },

    recordMatch(m) {
      const now = Date.now();
      const res = db.prepare('INSERT INTO match (mode, score_a, score_b, winner, created_at) VALUES (?, ?, ?, ?, ?)').run(m.mode, m.scoreA, m.scoreB, m.winner, now);
      const id = Number(res.lastInsertRowid);
      const ins = db.prepare('INSERT INTO match_player (match_id, discord_id, team, stats, xp) VALUES (?, ?, ?, ?, ?)');
      for (const p of m.players) ins.run(id, p.discordId, p.team, JSON.stringify(p.stats), p.xp);
      return id;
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
      const c = repo.getCharacter(discordId);
      if (!c) return null;
      const now = Date.now();
      db.exec('BEGIN');
      try {
        if (g.coins) addCoins(c, g.coins, source);
        for (const [m, q] of Object.entries(g.materials ?? {}) as [MaterialId, number][]) c.materials[m] = (c.materials[m] ?? 0) + q;
        for (const it of g.items ?? []) {
          insItem.run(it.id, discordId, JSON.stringify(it), now);
          autoEquip(c, it);
        }
        repo.saveCharacter(c);
        dropStmt.run(discordId, source, JSON.stringify(g), now);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return c;
    },

    countMatch(discordId, result, vsBots) {
      const c = repo.getCharacter(discordId);
      if (!c) return null;
      const today = dayKey();
      if (c.daily.day !== today) c.daily = { day: today, matches: 0 };
      const matchesToday = c.daily.matches;
      c.daily.matches++;
      if (vsBots) c.streak = result === 'win' ? c.streak + 1 : 0;
      repo.saveCharacter(c);
      return { matchesToday, streak: c.streak };
    },

    equip(discordId, itemId) {
      const c = repo.getCharacter(discordId);
      const it = getItem(discordId, itemId);
      if (!c || !it) return { ok: false, error: 'Item não encontrado' };
      if (SLOTS[it.slot].keeperOnly && c.position !== 'goleiro') return { ok: false, error: 'Só goleiro usa luvas' };
      c.equipped[it.slot] = it.id;
      repo.saveCharacter(c);
      return { ok: true, item: it, character: c };
    },

    unequip(discordId, slot) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      delete c.equipped[slot];
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    upgrade(discordId, itemId, rng = Math.random) {
      const c = repo.getCharacter(discordId);
      const it = getItem(discordId, itemId);
      if (!c || !it) return { ok: false, error: 'Item não encontrado' };
      if (it.plus >= MAX_PLUS) return { ok: false, error: 'Já está no máximo' };
      const cost = upgradeCost(it);
      if (c.coins < cost.coins) return { ok: false, error: 'Moedas insuficientes' };
      if ((c.materials[cost.material] ?? 0) < cost.qty) return { ok: false, error: 'Material insuficiente' };
      const chance = upgradeChance(it);
      const success = rng() < chance;
      // falha gasta só o material; as moedas são cobradas apenas no sucesso
      c.materials[cost.material] = (c.materials[cost.material] ?? 0) - cost.qty;
      if (success) addCoins(c, -cost.coins, `aprimorar ${it.id} +${it.plus + 1}`);
      const next = applyUpgrade(it, success);
      saveItem(discordId, next);
      repo.saveCharacter(c);
      return { ok: true, item: next, success, chance, character: c };
    },

    reforge(discordId, itemId, index, rng = Math.random) {
      const c = repo.getCharacter(discordId);
      const it = getItem(discordId, itemId);
      if (!c || !it) return { ok: false, error: 'Item não encontrado' };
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
    },

    dismantle(discordId, itemId) {
      const c = repo.getCharacter(discordId);
      const it = getItem(discordId, itemId);
      if (!c || !it) return { ok: false, error: 'Item não encontrado' };
      const gained = dismantleYield(it);
      for (const [m, q] of Object.entries(gained) as [MaterialId, number][]) c.materials[m] = (c.materials[m] ?? 0) + q;
      if (c.equipped[it.slot] === it.id) delete c.equipped[it.slot];
      delItem.run(it.id, discordId);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c, gained };
    },

    ledger(discordId, limit = 20) {
      return db
        .prepare('SELECT delta, balance, reason, created_at AS createdAt FROM currency_ledger WHERE discord_id = ? ORDER BY id DESC LIMIT ?')
        .all(discordId, limit) as { delta: number; balance: number; reason: string; createdAt: number }[];
    },

    spendPoints(discordId, attr, n) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const caps = capsOf(c);
      const room = caps[attr] - c.attrs[attr];
      const k = Math.min(n, c.freePoints, room);
      if (k <= 0) return { ok: false, error: c.freePoints <= 0 ? 'Sem pontos livres' : 'Atributo no teto' };
      c.attrs[attr] += k;
      c.freePoints -= k;
      c.autoAttrs = false;
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    resetAttrs(discordId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const cost = respecCost(c.level);
      if (c.coins < cost) return { ok: false, error: `Redistribuir custa ${cost} moedas` };
      if (cost) addCoins(c, -cost, 'redistribuir atributos');
      refundAttrs(c);
      c.autoAttrs = false;
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    setAutoAttrs(discordId, on) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      c.autoAttrs = on;
      if (on) autoSpend(c);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    spin(discordId, count, rng = Math.random) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const cost = count === 10 ? SPIN10_COST : SPIN_COST;
      if (c.coins < cost) return { ok: false, error: `Faltam ${cost - c.coins} moedas` };
      addCoins(c, -cost, `giro x${count}`);
      const results: SpinResult[] = [];
      for (let i = 0; i < count; i++) {
        const r = rollLineageGiro(rng, c.position, c.pity);
        c.pity = r.pity;
        const had = c.owned[r.lineage.id] ?? 0;
        c.owned[r.lineage.id] = Math.min(1 + MAX_RESONANCE, had + 1);
        results.push({ lineage: r.lineage, rarity: r.rarity, isNew: had === 0, copies: c.owned[r.lineage.id] });
      }
      repo.saveCharacter(c);
      dropStmt.run(discordId, `giro x${count}`, JSON.stringify({ lineages: results.map((x) => ({ id: x.lineage.id, rarity: x.rarity })) }), Date.now());
      return { ok: true, results, character: c };
    },

    setLineage(discordId, slot, lineageId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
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
      // tetos mudaram: devolve os pontos (de graça) e redistribui se estiver no automático
      refundAttrs(c);
      if (c.autoAttrs) autoSpend(c);
      c.loadout = [];
      autoLoadout(c);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    track(discordId, stats) {
      const c = repo.getCharacter(discordId);
      if (!c) return;
      for (const [k, v] of Object.entries(stats) as [MissionStat, number][]) if (v) c.missions.stats[k] = (c.missions.stats[k] ?? 0) + v;
      repo.saveCharacter(c);
    },

    claimMission(discordId, missionId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const m = dailyMissions(c.missions.day, discordId, c.position).find((x) => x.id === missionId);
      if (!m) return { ok: false, error: 'Missão não é de hoje' };
      if (c.missions.claimed.includes(m.id)) return { ok: false, error: 'Já resgatada' };
      if ((c.missions.stats[m.stat] ?? 0) < m.goal) return { ok: false, error: 'Ainda não completou' };
      c.missions.claimed.push(m.id);
      repo.saveCharacter(c);
      repo.grant(discordId, { coins: m.coins, materials: m.materials }, `missão ${m.id}`);
      return { ok: true, item: null, character: repo.getCharacter(discordId)! };
    },

    checkin(discordId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      if (c.missions.checkin) return { ok: false, error: 'Check-in de hoje já feito' };
      c.missions.checkin = true;
      repo.saveCharacter(c);
      repo.grant(discordId, { coins: CHECKIN_REWARD.coins, materials: CHECKIN_REWARD.materials }, 'check-in');
      return { ok: true, item: null, character: repo.getCharacter(discordId)! };
    },

    ranking(kind, limit = 10) {
      const chars = (db.prepare('SELECT data FROM character').all() as { data: string }[]).map((r) => JSON.parse(r.data) as CharacterRow);
      const extra = new Map<string, number>();
      if (kind !== 'nivel') {
        const rows = db.prepare('SELECT mp.discord_id AS id, mp.team, mp.stats, m.winner FROM match_player mp JOIN match m ON m.id = mp.match_id').all() as { id: string; team: string; stats: string; winner: string }[];
        for (const r of rows) {
          const v = kind === 'vitorias' ? (r.winner === r.team ? 1 : 0) : (JSON.parse(r.stats).goals ?? 0);
          extra.set(r.id, (extra.get(r.id) ?? 0) + v);
        }
      }
      return chars
        .map((c) => ({ discordId: c.discordId, name: c.name, level: c.level, lineage: c.lineages[0], value: kind === 'nivel' ? c.level : extra.get(c.discordId) ?? 0, xp: c.xp }))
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

    deleteCharacter(discordId) {
      db.prepare('DELETE FROM item WHERE discord_id = ?').run(discordId);
      db.prepare('DELETE FROM character WHERE discord_id = ?').run(discordId);
    },

    setArea(discordId, area) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      c.area = area;
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    buyNode(discordId, nodeId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const prob = buyProblem(c, nodeId);
      if (prob) return { ok: false, error: prob };
      c.tree.push(nodeId);
      c.autoTree = false;
      refreshTree(c);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    resetTree(discordId) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const cost = treeResetCost(c.level);
      if (c.coins < cost) return { ok: false, error: `Refazer a árvore custa ${cost} moedas` };
      if (cost) addCoins(c, -cost, 'refazer árvore');
      c.tree = [];
      c.loadout = [];
      c.autoTree = false;
      refreshTree(c);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    setAutoTree(discordId, on) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      c.autoTree = on;
      refreshTree(c);
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
    },

    setLoadout(discordId, ids) {
      const c = repo.getCharacter(discordId);
      if (!c) return { ok: false, error: 'Sem ficha' };
      const prob = loadoutProblem(c, ids);
      if (prob) return { ok: false, error: prob };
      c.loadout = [...ids];
      repo.saveCharacter(c);
      return { ok: true, item: null, character: c };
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

    deleteSession(session) {
      db.prepare('DELETE FROM site_session WHERE id = ?').run(session);
    },

    fichas: null as unknown as FichaStore,

    close() {
      db.close();
    },
  };
  repo.fichas = createFichaStore(db, {
    onApprove(discordId, data, pity) {
      const profile: CharacterProfile = { age: data.age, sex: data.sex, appearance: data.appearance };
      const existing = repo.getCharacter(discordId);
      if (existing) {
        // já tinha ficha de jogo (de antes do /ficha guiado): ganha só o nome e os dados de roleplay
        existing.name = data.name;
        existing.profile = profile;
        repo.saveCharacter(existing);
        return;
      }
      repo.createCharacter({ discordId, name: data.name, lineage: data.lineage, pity, profile });
    },
  });
  return repo;
}
