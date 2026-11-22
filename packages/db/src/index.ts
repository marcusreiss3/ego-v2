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
  type Attrs,
  type AttrKey,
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
];

export interface Repo {
  getCharacter(discordId: string): CharacterRow | null;
  createCharacter(input: { discordId: string; name: string; position?: 'linha' | 'goleiro'; lineage?: string; rng?: () => number }): CharacterRow;
  saveCharacter(c: CharacterRow): void;
  /** Soma XP, sobe de nível e gasta os pontos novos (temporário até existir a tela de atributos). */
  grantXp(discordId: string, gained: number): { before: CharacterRow; after: CharacterRow; levelsUp: number } | null;
  recordMatch(m: MatchRecord): number;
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

  const repo: Repo = {
    getCharacter(discordId) {
      const row = getStmt.get(discordId) as { data: string } | undefined;
      return row ? (JSON.parse(row.data) as CharacterRow) : null;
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

    close() {
      db.close();
    },
  };
  return repo;
}
