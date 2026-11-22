// Banco de dados (docs/PLANO.md seção 13, fase 6): ficha do jogador e histórico de partidas.
// Usa o SQLite embutido do Node (node:sqlite), sem dependência nativa. A interface `Repo` é o que o resto
// do projeto usa — trocar por Postgres no lançamento é reimplementar estas funções.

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
  type Area,
  type Attrs,
  type AttrKey,
  type GearSlot,
  type GearSummary,
  type Item,
  type MaterialId,
  type PityState,
} from '@ego/content';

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
  return c;
}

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
  createCharacter(input: { discordId: string; name: string; position?: 'linha' | 'goleiro'; lineage?: string; rng?: () => number }): CharacterRow;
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
  matchesOf(discordId: string, limit?: number): { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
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
  const order = spendOrder(main.id).slice(0, 6);
  while (c.freePoints > 0) {
    let moved = false;
    for (let i = 0; i < order.length && c.freePoints > 0; i++) {
      const k = order[i];
      const rounds = i < 2 ? 2 : 1;
      for (let r = 0; r < rounds && c.freePoints > 0; r++) {
        if (c.attrs[k] >= main.caps[k]) break;
        c.attrs[k]++;
        c.freePoints--;
        moved = true;
      }
    }
    if (!moved) break; // o que não cabe nos tetos fica guardado
  }
}

/** Monta a montagem de técnicas pelo nível (temporário até existir a árvore no site). */
export function autoLoadout(c: CharacterRow): void {
  const ids = c.lineages.flatMap((id) => getLineage(id)?.techniques ?? []);
  const actives = ids.filter((t) => t.kind !== 'despertar').slice(0, activeSlotsAt(c.level)).map((t) => t.id);
  const aw = c.level >= AWAKENING_LEVEL ? ids.find((t) => t.kind === 'despertar')?.id : undefined;
  c.loadout = aw ? [...actives, aw] : actives;
  for (const id of c.loadout) if (c.techs[id] === undefined) c.techs[id] = 0;
}

export function openDb(file: string): Repo {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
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

    createCharacter({ discordId, name, position = 'linha', lineage, rng = Math.random }) {
      const existing = repo.getCharacter(discordId);
      if (existing) return existing;
      let lin = lineage ? getLineage(lineage) : undefined;
      let pity: PityState = { sinceLegendary: 0, sinceMythic: 0 };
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
      autoSpend(c);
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

    close() {
      db.close();
    },
  };
  return repo;
}
