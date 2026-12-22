// Blue Lock (etapa 2): a semana inteira, do Teste de Entrada à final contra o Sub-20. Plano em docs/blue-lock.md.
//
// Tabelas próprias: roda ao mesmo tempo que os Jogos Regionais, sem dividir nada com eles. O bot chama `advance` no
// relógio (fecha inscrições, monta times, cria partidas, corta, convoca, paga) e a Activity joga as partidas; quem não
// aparece é jogado pela IA com a própria ficha. Como nos Regionais, quem reivindica a partida primeiro fica com ela.

import type { DatabaseSync } from 'node:sqlite';
import {
  BL_AWARDS,
  BL_FINAL_REWARD,
  BL_FORMAT,
  BL_REWARD,
  BL_RULES,
  BOT_PREFIX,
  EVENT_RULES,
  GEAR_SLOTS,
  PROVA,
  PROVA_DRILLS,
  SUB20_BOTS,
  WORLD_BOTS,
  areaReached,
  blBotIds,
  blMatchNote,
  blTeamId,
  botRefId,
  eventNote,
  fitLineup,
  getBlBot,
  isBotRef,
  lineMode,
  lineSlots,
  pegaNote,
  performanceScore,
  provaNote,
  rollItem,
  slotAs6v6,
  type Area,
  type BlAwardId,
  type BlPhase,
  type BlReach,
  type BlRole,
  type BlStatus,
  type DrillId,
  type EventReward,
  type EventStatLine,
  type Item,
  type ModeId,
} from '@ego/content';
import {
  createPega,
  createProva,
  pegaPlaces,
  pegaRanking,
  provaAttempt,
  provaAuto,
  provaScore,
  rosterSetup,
  schoolBotRoster,
  shootout,
  simulateFormat,
  simulatePega,
  swapSide,
  type PegaEntry,
  type PlayerState,
  type ProvaState,
  type RollView,
} from '@ego/rules';
import type { CharacterRow } from './character';
import { emptyLine, type EvResult, type EventSide } from './events';
import type { RosterData } from './index';
import { atHourOn, dayKey } from './time';

export const BLUELOCK_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS bl_edition (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     status TEXT NOT NULL,
     channel_id TEXT,
     message_id TEXT,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     ended_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS bl_player (
     edition_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     role TEXT NOT NULL,
     name TEXT NOT NULL,
     level INTEGER NOT NULL,
     data TEXT NOT NULL DEFAULT '{}',
     joined_at INTEGER NOT NULL,
     PRIMARY KEY (edition_id, discord_id)
   )`,
  `CREATE TABLE IF NOT EXISTS bl_match (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     edition_id INTEGER NOT NULL,
     phase TEXT NOT NULL,
     round INTEGER NOT NULL,
     room INTEGER NOT NULL DEFAULT 1,
     home TEXT NOT NULL,
     away TEXT NOT NULL,
     rosters TEXT NOT NULL,
     opens_at INTEGER NOT NULL,
     deadline INTEGER NOT NULL,
     status TEXT NOT NULL,
     score_home INTEGER,
     score_away INTEGER,
     pens_home INTEGER,
     pens_away INTEGER,
     winner TEXT,
     simulated INTEGER NOT NULL DEFAULT 0,
     lines TEXT NOT NULL DEFAULT '[]',
     started_at INTEGER,
     ended_at INTEGER,
     announced INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS bl_match_edition ON bl_match(edition_id, id)`,
  `CREATE TABLE IF NOT EXISTS bl_award (
     edition_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     award TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (edition_id, discord_id, award)
   )`,
];

export type BlStage = 'entrada' | 's1a' | 's1b' | 'prova' | 'rivais' | 's3' | 'final';
export const BL_STAGES: BlStage[] = ['entrada', 's1a', 's1b', 'prova', 'rivais', 's3', 'final'];
/** Hora em que cada dia abre, fecha e publica (fuso do servidor). */
const HOURS: Record<BlStage, { open: number; close: number; publish: number }> = {
  entrada: { open: 15, close: 20, publish: 21 },
  s1a: { open: 15, close: 20, publish: 21 },
  s1b: { open: 15, close: 20, publish: 21 },
  prova: { open: 10, close: 21, publish: 21 },
  rivais: { open: 15, close: 20, publish: 20 },
  s3: { open: 15, close: 20, publish: 21 },
  final: { open: 15, close: 20, publish: 20 },
};
export interface BlTime {
  open: number;
  close: number;
  publish: number;
}

/** Alguém num time: `ref` é o id do Discord ou `bot:<id>`. */
export interface BlMember {
  ref: string;
  role: BlRole;
}
export interface BlTeamRoster {
  line: BlMember[];
  keeper: string;
}
export interface BlVote {
  matchId: number;
  room: number;
  winner: string;
  loser: string;
  until: number;
  votes: Record<string, { ref: string; keeper: boolean }>;
  /** Resultado: quem foi roubado e se os goleiros trocaram. */
  taken?: string;
  swapped?: boolean;
}
export interface BlData {
  /** Ensaio da staff: sem prêmio, sem área nova, e qualquer ficha entra. */
  test?: boolean;
  times: Record<BlStage, BlTime>;
  /** Nível dos bots (média dos inscritos). */
  level?: number;
  blocks?: number;
  /** Times de cada bloco (ids) e elencos atuais. */
  groups?: string[][];
  teams?: Record<string, BlTeamRoster>;
  /** Batalha de Rivais: rodada em que cada sala está (4 = acabou). */
  rooms?: number[];
  votes?: BlVote[];
  /** Classificados para a 3ª Seleção (id e bots que completam). */
  s3?: { line: BlMember[]; keepers: string[]; size: number; formed?: boolean };
  wildWinner?: string | null;
  squad?: { ids: string[]; first: Record<string, string>; second: Record<string, string> };
  win?: boolean;
  /** Ranking final (ordem de escolha dos clubes da próxima etapa). */
  ranking?: string[];
  posted?: Record<string, boolean>;
}
export interface BlEdition {
  id: number;
  status: BlStatus;
  channelId: string | null;
  messageId: string | null;
  data: BlData;
  createdAt: number;
  endedAt: number | null;
}
export interface BlPlayerData {
  team?: string;
  pega?: { place: number; size: number; live: boolean }[];
  /** Prova em andamento ou terminada. */
  prova?: ProvaState;
  provaLive?: boolean;
  prefs?: string[];
  s3pick?: string;
  /** Fase em que caiu; sem isso, segue vivo. */
  out?: 's1' | 'rivais';
  reach?: BlReach;
  wild?: boolean;
}
export interface BlPlayer {
  discordId: string;
  role: BlRole;
  name: string;
  level: number;
  joinedAt: number;
  data: BlPlayerData;
}
export type BlMatchPhase = BlPhase | 'wild';
export interface BlRosters {
  size: number;
  home: Record<string, string>;
  away: Record<string, string>;
  /** Final: quem entra no 2º tempo. */
  home2?: Record<string, string>;
  /** Wild Card: quem joga (ids e bots). */
  players?: string[];
}
export interface BlLine {
  ref: string;
  discordId: string | null;
  name: string;
  team: string;
  slot: string;
  stats: EventStatLine;
  live: boolean;
}
export interface BlMatch {
  id: number;
  editionId: number;
  phase: BlMatchPhase;
  round: number;
  room: number;
  home: string;
  away: string;
  rosters: BlRosters;
  opensAt: number;
  deadline: number;
  status: 'agendada' | 'jogando' | 'encerrada';
  scoreHome: number | null;
  scoreAway: number | null;
  pensHome: number | null;
  pensAway: number | null;
  /** Id do time; no Wild Card, de quem venceu. */
  winner: string | null;
  simulated: boolean;
  lines: BlLine[];
  startedAt: number | null;
  announced: boolean;
}
export interface BlRank {
  player: BlPlayer;
  rank: number;
  nota: number;
  /** Quantas notas entraram na média. */
  games: number;
}
export type BlStep = 'fechou' | 'times' | 'cortes' | 'trios' | 'roubo' | 'rivais_fim' | 's3_times' | 'wild_final' | 'convocacao' | 'encerrado';
export interface BlPayout {
  discordId: string;
  reach: BlReach;
  awards: BlAwardId[];
  coins: number;
  xp: number;
  shards: number;
  ascensao: number;
  items: Item[];
}
export interface BlDeps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  roster(discordId: string): RosterData | null;
  grantGoods(discordId: string, g: { coins: number; items: Item[]; ascensao: number }, reason: string): void;
  grantXp(discordId: string, xp: number, ref: string, reason: string): void;
  grantShards(discordId: string, n: number, reason: string): void;
  countOfficial(discordId: string, ref: string): void;
  reachArea(discordId: string, area: Area): boolean;
  /** Inscrito num Regionais em andamento. */
  inRegionais(discordId: string): boolean;
}

type Raw = Record<string, unknown>;
const num = (v: unknown) => (v == null ? null : Number(v));
const toEdition = (r: Raw): BlEdition => ({
  id: Number(r.id),
  status: r.status as BlStatus,
  channelId: (r.channel_id as string) ?? null,
  messageId: (r.message_id as string) ?? null,
  data: JSON.parse(String(r.data)),
  createdAt: Number(r.created_at),
  endedAt: num(r.ended_at),
});
const toPlayer = (r: Raw): BlPlayer => ({ discordId: String(r.discord_id), role: r.role as BlRole, name: String(r.name), level: Number(r.level), joinedAt: Number(r.joined_at), data: JSON.parse(String(r.data)) });
const toMatch = (r: Raw): BlMatch => ({
  id: Number(r.id),
  editionId: Number(r.edition_id),
  phase: r.phase as BlMatchPhase,
  round: Number(r.round),
  room: Number(r.room),
  home: String(r.home),
  away: String(r.away),
  rosters: JSON.parse(String(r.rosters)),
  opensAt: Number(r.opens_at),
  deadline: Number(r.deadline),
  status: r.status as BlMatch['status'],
  scoreHome: num(r.score_home),
  scoreAway: num(r.score_away),
  pensHome: num(r.pens_home),
  pensAway: num(r.pens_away),
  winner: (r.winner as string) ?? null,
  simulated: !!Number(r.simulated),
  lines: JSON.parse(String(r.lines)),
  startedAt: num(r.started_at),
  announced: !!Number(r.announced),
});

const ACTIVE = "('inscricoes','entrada','s1','prova','rivais','s3','final')";
const LINE: BlRole[] = ['1', '2', '3', '4', '5'];
const PAIRS5: [number, number][][] = [
  [[0, 3], [1, 2]],
  [[4, 2], [0, 1]],
  [[3, 1], [4, 0]],
  [[2, 0], [3, 4]],
  [[1, 4], [2, 3]],
];
const bot = (id: string) => BOT_PREFIX + id;
const roleOfBot = (ref: string): BlRole => getBlBot(botRefId(ref))?.slot ?? '1';

/** Os 7 dias de jogo a partir de `startDay` (AAAA-MM-DD), pulando as pausas do calendário. */
export function blTimes(startDay: string): Record<BlStage, BlTime> {
  const days: string[] = [];
  for (let at = atHourOn(startDay, 12); days.length < BL_STAGES.length; at += 24 * 3_600_000) {
    const k = dayKey(at);
    if (!EVENT_RULES.pauses.includes(k)) days.push(k);
  }
  return Object.fromEntries(BL_STAGES.map((s, i) => [s, { open: atHourOn(days[i], HOURS[s].open), close: atHourOn(days[i], HOURS[s].close), publish: atHourOn(days[i], HOURS[s].publish) }])) as Record<BlStage, BlTime>;
}

/** Próxima segunda-feira (a partir de amanhã), pulando a semana se ela cair numa pausa. */
export function nextMonday(t: number): string {
  const day = (at: number) => new Date(`${dayKey(at)}T12:00:00Z`).getUTCDay();
  let at = t + 24 * 3_600_000;
  while (day(at) !== 1 || EVENT_RULES.pauses.includes(dayKey(at))) at += 24 * 3_600_000;
  return dayKey(at);
}

export function createBlueLockStore(d: BlDeps) {
  const { db, tx, now } = d;

  const get = (id: number): BlEdition | null => {
    const r = db.prepare('SELECT * FROM bl_edition WHERE id = ?').get(id) as Raw | undefined;
    return r ? toEdition(r) : null;
  };
  const active = (): BlEdition | null => {
    const r = db.prepare(`SELECT * FROM bl_edition WHERE status IN ${ACTIVE} ORDER BY id DESC LIMIT 1`).get() as Raw | undefined;
    return r ? toEdition(r) : null;
  };
  const save = (ed: BlEdition) => db.prepare('UPDATE bl_edition SET status = ?, data = ? WHERE id = ?').run(ed.status, JSON.stringify(ed.data), ed.id);
  const players = (id: number): BlPlayer[] => (db.prepare('SELECT * FROM bl_player WHERE edition_id = ? ORDER BY joined_at, discord_id').all(id) as Raw[]).map(toPlayer);
  const player = (id: number, uid: string): BlPlayer | null => {
    const r = db.prepare('SELECT * FROM bl_player WHERE edition_id = ? AND discord_id = ?').get(id, uid) as Raw | undefined;
    return r ? toPlayer(r) : null;
  };
  const savePlayer = (id: number, p: BlPlayer) => db.prepare('UPDATE bl_player SET data = ? WHERE edition_id = ? AND discord_id = ?').run(JSON.stringify(p.data), id, p.discordId);
  const matches = (id: number): BlMatch[] => (db.prepare('SELECT * FROM bl_match WHERE edition_id = ? ORDER BY id').all(id) as Raw[]).map(toMatch);
  const match = (id: number): BlMatch | null => {
    const r = db.prepare('SELECT * FROM bl_match WHERE id = ?').get(id) as Raw | undefined;
    return r ? toMatch(r) : null;
  };

  // ---------- nota e ranking ----------

  /** Nota de cada um em cada partida encerrada (bots também servem de comparação). */
  function matchNotes(ms: BlMatch[]): { match: BlMatch; line: BlLine; note: number }[] {
    const done = ms.filter((m) => m.status === 'encerrada' && m.phase !== 'wild');
    const key = (m: BlMatch, l: BlLine) => `${m.phase}:${slotAs6v6(m.rosters.size, l.slot)}`;
    const peers: Record<string, number[]> = {};
    for (const m of done) for (const l of m.lines) (peers[key(m, l)] ??= []).push(performanceScore(l.stats));
    return done.flatMap((m) =>
      m.lines.map((line) => {
        const n = blMatchNote(m.phase as BlPhase, m.rosters.size, line.slot, line.stats, !m.winner ? 'draw' : m.winner === line.team ? 'win' : 'loss', peers[key(m, line)]);
        // quem faltou foi jogado pela IA: a nota para no teto
        return { match: m, line, note: line.discordId && !line.live ? Math.min(BL_RULES.absentCap, n) : n };
      }),
    );
  }
  const cap = (n: number, live: boolean) => (live ? n : Math.min(BL_RULES.absentCap, n));
  /** Todas as notas de cada pessoa (ou bot): teste, prova e partidas. */
  function notesBy(ps: BlPlayer[], ms: BlMatch[]): Map<string, number[]> {
    const out = new Map<string, number[]>();
    const add = (ref: string, n: number) => void (out.get(ref) ?? out.set(ref, []).get(ref)!).push(n);
    for (const p of ps) {
      const tests = p.data.pega ?? [];
      if (tests.length) add(p.discordId, tests.reduce((n, t) => n + cap(pegaNote(t.place, t.size), t.live), 0) / tests.length);
      if (p.data.prova?.finished) add(p.discordId, cap(provaNote(p.data.prova.points, p.data.prova.attempt), !!p.data.provaLive));
    }
    for (const n of matchNotes(ms)) add(n.line.ref, n.note);
    return out;
  }
  const TIER: Record<string, number> = { convocado: 4, s3: 3, s2: 2, s1: 1 };
  /** Ranking do Ego: quem foi mais longe na frente; entre iguais, a Nota. */
  function ranking(id: number, ps = players(id), ms = matches(id)): BlRank[] {
    const notes = notesBy(ps, ms);
    const tier = (p: BlPlayer) => (TIER[p.data.reach ?? 's1'] ?? 1) * 2 + (p.data.out ? 0 : 1);
    return ps
      .map((p) => ({ player: p, rank: 0, nota: eventNote(notes.get(p.discordId) ?? []), games: notes.get(p.discordId)?.length ?? 0 }))
      .sort((a, b) => tier(b.player) - tier(a.player) || b.nota - a.nota || a.player.joinedAt - b.player.joinedAt || a.player.discordId.localeCompare(b.player.discordId))
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }

  // ---------- times e partidas ----------

  /** Elenco pronto para o campo: cada um no lugar em que rende, bots nas sobras. */
  function slotsOf(t: BlTeamRoster, size: number, used = new Set<string>()): Record<string, string> {
    const out: Record<string, string> = Object.fromEntries(Object.entries(fitLineup(t.line, size)).map(([s, m]) => [s, m.ref]));
    for (const s of lineSlots(size)) out[s] ??= bot(blBotIds(slotAs6v6(size, s), 1, used)[0]);
    out.G = t.keeper || bot(blBotIds('G', 1, used)[0]);
    return out;
  }
  const insertMatch = (ed: BlEdition, m: { phase: BlMatchPhase; round: number; room?: number; home: string; away: string; rosters: BlRosters; opensAt: number; deadline: number }) =>
    void db
      .prepare("INSERT INTO bl_match (edition_id, phase, round, room, home, away, rosters, opens_at, deadline, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'agendada')")
      .run(ed.id, m.phase, m.round, m.room ?? 1, m.home, m.away, JSON.stringify(m.rosters), m.opensAt, m.deadline);
  /** Limite `h` horas depois da abertura do dia, nunca antes de meia hora a partir de agora. */
  const limit = (t: BlTime, h: number) => Math.max(now() + 30 * 60_000, t.open + h * 3_600_000);
  const special = (list: { id: string; slot: string }[]) => Object.fromEntries(list.map((b) => [b.slot, bot(b.id)]));

  /** Monta os times V a Z: funções espalhadas, ranking em zigue-zague; o último do teste vai para o Z. */
  function drawTeams(ed: BlEdition, order: BlPlayer[]): BlPlayer[] {
    const line = order.filter((p) => p.role !== 'G');
    const gks = order.filter((p) => p.role === 'G');
    const blocks = Math.max(1, Math.ceil(line.length / BL_RULES.blockLine), Math.ceil(gks.length / BL_RULES.blockKeepers));
    const groups = Array.from({ length: blocks }, (_, b) => BL_RULES.teamKeys.map((k) => blTeamId(k, b + 1)));
    const ids = groups.flat();
    const teams: Record<string, BlTeamRoster> = Object.fromEntries(ids.map((t) => [t, { line: [], keeper: '' }]));
    LINE.forEach((role, r) => {
      const seq = r % 2 ? [...ids].reverse() : ids;
      for (const p of line.filter((x) => x.role === role)) {
        const t = seq
          .filter((x) => teams[x].line.length < 5)
          .sort((a, b) => teams[a].line.filter((m) => m.role === role).length - teams[b].line.filter((m) => m.role === role).length || teams[a].line.length - teams[b].line.length)[0];
        teams[t].line.push({ ref: p.discordId, role });
      }
    });
    [...gks].reverse().forEach((p, i) => (teams[ids[i]].keeper = p.discordId));
    const last = line.at(-1);
    const from = last && ids.find((t) => teams[t].line.some((m) => m.ref === last.discordId));
    if (last && from && !/^Z/.test(from)) {
      const z = teams[blTeamId('Z', groups.findIndex((g) => g.includes(from)) + 1)];
      const k = z.line.findIndex((m) => m.role === last.role);
      const [me] = teams[from].line.splice(teams[from].line.findIndex((m) => m.ref === last.discordId), 1);
      if (k >= 0) teams[from].line.push(...z.line.splice(k, 1));
      else if (z.line.length >= 5) teams[from].line.push(z.line.pop()!);
      z.line.push(me);
    }
    const used = new Set<string>();
    for (const t of ids) {
      const slots = slotsOf(teams[t], 5, used);
      teams[t] = { line: LINE.map((s) => ({ ref: slots[s], role: isBotRef(slots[s]) ? roleOfBot(slots[s]) : teams[t].line.find((m) => m.ref === slots[s])!.role })), keeper: slots.G };
    }
    ed.data.blocks = blocks;
    ed.data.groups = groups;
    ed.data.teams = teams;
    for (const p of order) p.data.team = ids.find((t) => teams[t].keeper === p.discordId || teams[t].line.some((m) => m.ref === p.discordId));
    return order;
  }

  function createS1(ed: BlEdition) {
    const T = ed.data.times;
    ed.data.groups!.forEach((g, b) =>
      PAIRS5.forEach((pairs, r) => {
        const t = r < 3 ? T.s1a : T.s1b;
        for (const [h, a] of pairs)
          insertMatch(ed, { phase: 's1', round: r + 1, room: b + 1, home: g[h], away: g[a], opensAt: t.open, deadline: limit(t, r < 3 ? r + 3 : r + 1), rosters: { size: 5, home: slotsOf(ed.data.teams![g[h]], 5), away: slotsOf(ed.data.teams![g[a]], 5) } });
      }),
    );
  }

  /** Tabela de um bloco da 1ª Seleção. */
  function standings(id: number, block: number, ed = get(id), ms = matches(id)) {
    const rows = new Map((ed?.data.groups?.[block - 1] ?? []).map((t) => [t, { team: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 }]));
    for (const m of ms.filter((m) => m.phase === 's1' && m.room === block && m.status === 'encerrada'))
      for (const [t, f, g] of [[m.home, m.scoreHome!, m.scoreAway!], [m.away, m.scoreAway!, m.scoreHome!]] as const) {
        const r = rows.get(t)!;
        r.played++;
        r.gf += f;
        r.ga += g;
        if (f > g) (r.won++, (r.pts += 3));
        else if (f === g) (r.drawn++, r.pts++);
        else r.lost++;
      }
    return [...rows.values()].sort((a, b) => b.pts - a.pts || b.won - a.won || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.team.localeCompare(b.team));
  }

  /** Corte da 1ª Seleção: os 2 primeiros times de cada bloco e, nas vagas que sobram, as melhores Notas. */
  function cutS1(ed: BlEdition, ps: BlPlayer[], ms: BlMatch[]) {
    const blocks = ed.data.blocks!;
    const top = new Set(ed.data.groups!.flatMap((_, b) => standings(ed.id, b + 1, ed, ms).slice(0, 2).map((r) => r.team)));
    const order = ranking(ed.id, ps, ms).map((r) => r.player);
    for (const [group, spots] of [[order.filter((p) => p.role !== 'G'), BL_RULES.s1Line * blocks], [order.filter((p) => p.role === 'G'), BL_RULES.s1Keepers * blocks]] as const) {
      const pass = new Set([...group.filter((p) => top.has(p.data.team!)), ...group.filter((p) => !top.has(p.data.team!))].slice(0, spots));
      for (const p of group) if (!pass.has(p)) p.data.out = 's1';
        else p.data.reach = 's2';
    }
  }

  /** Trios: escolha mútua primeiro, depois as preferências pela ordem do ranking; as sobras completam por função. */
  function formTrios(line: { ref: string; role: BlRole; prefs: string[] }[]): BlMember[][] {
    const free = new Map(line.map((p) => [p.ref, p]));
    const max = line.length / 3;
    const groups: (typeof line)[] = [];
    const take = (xs: typeof line) => (xs.forEach((x) => free.delete(x.ref)), xs);
    const wants = (a: (typeof line)[number], b: (typeof line)[number]) => a.prefs.includes(b.ref);
    for (const mutual of [true, false])
      for (const p of line) {
        if (!free.has(p.ref)) {
          // trio incompleto de quem já fechou: completa com quem ele também marcou
          const g = groups.find((x) => x.includes(p));
          const more = p.prefs.map((r) => free.get(r)).find((q) => q && (!mutual || wants(q, p)));
          if (g && g.length < 3 && more) g.push(...take([more]));
          continue;
        }
        if (groups.length >= max) continue;
        const mates = p.prefs.map((r) => free.get(r)).filter((q): q is (typeof line)[number] => !!q && q !== p && (!mutual || wants(q, p))).slice(0, 2);
        if (mates.length) groups.push(take([p, ...mates]));
      }
    while (groups.length < max) groups.push(take([[...free.values()][0]]));
    const fit = (xs: { role: BlRole }[]) => new Set(xs.map((x) => (x.role === '3' ? '2' : x.role))).size + (xs.some((x) => x.role === '5' || x.role === '4') ? 0.5 : 0);
    for (const g of groups) while (g.length < 3) g.push(...take([[...free.values()].sort((a, b) => fit([...g, b]) - fit([...g, a]))[0]]));
    return groups.map((g) => g.map(({ ref, role }) => ({ ref, role })));
  }

  function createRivals(ed: BlEdition, ps: BlPlayer[], ms: BlMatch[]) {
    const n = ed.data.blocks!;
    const order = ranking(ed.id, ps, ms).map((r) => r.player).filter((p) => !p.data.out);
    const used = new Set<string>();
    const line = order.filter((p) => p.role !== 'G').map((p) => ({ ref: p.discordId, role: p.role, prefs: p.data.prefs ?? [] }));
    for (let i = 0; line.length < BL_RULES.s1Line * n; i++) {
      const role = LINE[i % 5];
      line.push({ ref: bot(blBotIds(role, 1, used)[0]), role, prefs: [] });
    }
    const gks = order.filter((p) => p.role === 'G').map((p) => p.discordId);
    while (gks.length < BL_RULES.s1Keepers * n) gks.push(bot(blBotIds('G', 1, used)[0]));
    const pos = new Map(line.map((p, i) => [p.ref, i]));
    const trios = formTrios(line).sort((a, b) => a.reduce((s, m) => s + pos.get(m.ref)!, 0) - b.reduce((s, m) => s + pos.get(m.ref)!, 0));
    ed.data.teams = {};
    ed.data.rooms = Array.from({ length: n }, () => 1);
    ed.data.votes = [];
    // força espalhada pelas salas; na sala, 1º × 4º e 2º × 3º. O pior trio leva o melhor goleiro.
    trios.forEach((t, i) => {
      const row = Math.floor(i / n);
      const room = (row % 2 ? n - 1 - (i % n) : i % n) + 1;
      ed.data.teams![`R${room}${'ACDB'[row]}`] = { line: t, keeper: gks[trios.length - 1 - i] };
    });
    for (let r = 1; r <= n; r++) for (const [h, a] of ['AB', 'CD']) rivalMatch(ed, r, 1, `R${r}${h}`, `R${r}${a}`);
    for (const p of order) p.data.team = teamOf(ed, p.discordId);
  }
  const teamOf = (ed: BlEdition, ref: string) => Object.entries(ed.data.teams ?? {}).find(([, t]) => t.keeper === ref || t.line.some((m) => m.ref === ref))?.[0];
  function rivalMatch(ed: BlEdition, room: number, round: number, home: string, away: string) {
    const size = ed.data.teams![home].line.length;
    const t = ed.data.times.rivais;
    insertMatch(ed, { phase: 'rivais', round, room, home, away, opensAt: round === 1 ? t.open : Math.max(now(), t.open), deadline: limit(t, 2 + round), rosters: { size, home: slotsOf(ed.data.teams![home], size), away: slotsOf(ed.data.teams![away], size) } });
  }

  const humansOf = (t: BlTeamRoster) => [...t.line.map((m) => m.ref), t.keeper].filter((r) => r && !isBotRef(r));

  /** Anda as salas da Batalha de Rivais: abre votações, resolve os roubos e cria a rodada seguinte. */
  function stepRivals(ed: BlEdition, ps: BlPlayer[], ms: BlMatch[], force: boolean): boolean {
    let changed = false;
    const notes = notesBy(ps, ms);
    const nota = (ref: string) => eventNote(notes.get(ref) ?? []);
    const teams = ed.data.teams!;
    ed.data.rooms!.forEach((round, i) => {
      const room = i + 1;
      if (round > 3) return;
      const here = ms.filter((m) => m.phase === 'rivais' && m.room === room && m.round === round);
      for (const m of here.filter((m) => m.status === 'encerrada')) {
        let v = ed.data.votes!.find((x) => x.matchId === m.id);
        if (!v) {
          v = { matchId: m.id, room, winner: m.winner!, loser: m.winner === m.home ? m.away : m.home, until: now() + BL_RULES.stealMs, votes: {} };
          ed.data.votes!.push(v);
          changed = true;
        }
        if (v.taken) continue;
        const voters = humansOf(teams[v.winner]);
        if (!force && now() < v.until && voters.some((u) => !v!.votes[u])) continue;
        const win = teams[v.winner];
        const lose = teams[v.loser];
        const all = Object.values(v.votes);
        const count = (ref: string) => all.filter((x) => x.ref === ref).length;
        const got = [...lose.line].sort((a, b) => count(b.ref) - count(a.ref) || nota(b.ref) - nota(a.ref))[0];
        lose.line = lose.line.filter((m) => m !== got);
        win.line.push(got);
        v.taken = got.ref;
        v.swapped = all.filter((x) => x.keeper).length > all.length / 2;
        if (v.swapped) [win.keeper, lose.keeper] = [lose.keeper, win.keeper];
        changed = true;
      }
      if (!here.length || here.some((m) => m.status !== 'encerrada' || !ed.data.votes!.find((v) => v.matchId === m.id)?.taken)) return;
      ed.data.rooms![i] = round + 1;
      if (round === 1) {
        const [a, b] = here.map((m) => m.winner!);
        const [c, e] = here.map((m) => (m.winner === m.home ? m.away : m.home));
        rivalMatch(ed, room, 2, a, b);
        rivalMatch(ed, room, 2, c, e);
      } else if (round === 2) {
        const three = Object.keys(teams).filter((t) => t.startsWith(`R${room}`) && teams[t].line.length === 3);
        rivalMatch(ed, room, 3, three[0], three[1]);
      }
    });
    if (changed) for (const p of ps) {
      if (p.data.out) continue;
      const t = teamOf(ed, p.discordId);
      if (t !== p.data.team) (p.data.team = t), savePlayer(ed.id, p);
    }
    return changed;
  }

  /** Fim da Batalha de Rivais: passam quinteto e quarteto; vaga de bot vai para a melhor Nota. Cria sábado. */
  function cutRivals(ed: BlEdition, ps: BlPlayer[], ms: BlMatch[]) {
    const teams = ed.data.teams!;
    const order = ranking(ed.id, ps, ms).map((r) => r.player).filter((p) => !p.data.out);
    for (let room = 1; room <= ed.data.rooms!.length; room++) {
      const mine = order.filter((p) => p.data.team?.startsWith(`R${room}`));
      const line = mine.filter((p) => p.role !== 'G');
      const strong = line.filter((p) => teams[p.data.team!].line.length >= 4);
      const pass = new Set([...strong, ...line.filter((p) => !strong.includes(p))].slice(0, BL_RULES.rivalsLine));
      for (const p of mine.filter((p) => p.role === 'G').slice(0, BL_RULES.rivalsKeepers)) pass.add(p);
      for (const p of mine) if (pass.has(p)) p.data.reach = 's3';
        else p.data.out = 'rivais';
    }
    const alive = order.filter((p) => !p.data.out);
    const line = alive.filter((p) => p.role !== 'G');
    const gks = alive.filter((p) => p.role === 'G');
    const T = ed.data.times.s3;

    // Cinco do Mundo: quintetos (com goleiro) contra os bots do nível máximo
    const q = Math.max(1, Math.ceil(line.length / 5), gks.length);
    for (let i = 0; i < q; i++) {
      const t: BlTeamRoster = { line: line.filter((_, k) => (Math.floor(k / q) % 2 ? q - 1 - (k % q) : k % q) === i).map((p) => ({ ref: p.discordId, role: p.role })), keeper: gks[i]?.discordId ?? '' };
      if (humansOf(t).length) insertMatch(ed, { phase: 'cinco', round: 1, room: i + 1, home: `C${i + 1}`, away: 'mundo', opensAt: T.open, deadline: limit(T, 2), rosters: { size: 5, home: slotsOf(t, 5), away: special(WORLD_BOTS) } });
    }

    // 3ª Seleção: 9 + 3 com uma sala, 15 + 3 com mais; bots completam
    const size = ed.data.rooms!.length > 1 ? 5 : 3;
    const used = new Set<string>();
    const s3line: BlMember[] = line.slice(0, size * 3).map((p) => ({ ref: p.discordId, role: p.role }));
    for (let i = 0; s3line.length < size * 3; i++) s3line.push({ ref: bot(blBotIds(LINE[i % 5], 1, used)[0]), role: LINE[i % 5] });
    const s3gk = gks.slice(0, 3).map((p) => p.discordId);
    while (s3gk.length < 3) s3gk.push(bot(blBotIds('G', 1, used)[0]));
    ed.data.s3 = { line: s3line, keepers: s3gk, size };
    // as três duplas já saem: 1º + 6º, 2º + 5º, 3º + 4º
    ed.data.teams = Object.fromEntries([0, 1, 2].map((i) => [`D${i + 1}`, { line: [s3line[i], s3line[5 - i]], keeper: s3gk[2 - i] }]));
    for (const p of ps) (p.data.team = p.data.out ? undefined : teamOf(ed, p.discordId)), savePlayer(ed.id, p);

    // Wild Card: todo mundo que caiu; mais de 12, tem eliminatória
    const fallen = ranking(ed.id, ps, ms).map((r) => r.player).filter((p) => p.data.out);
    if (!fallen.length) ed.data.wildWinner = null;
    else {
      const k = Math.ceil(fallen.length / 12);
      for (let i = 0; i < k; i++) wildMatch(ed, k === 1 ? 2 : 1, i + 1, fallen.filter((_, j) => j % k === i).map((p) => p.discordId));
    }
  }
  function wildMatch(ed: BlEdition, round: number, room: number, ids: string[]) {
    const T = ed.data.times.s3;
    const refs = [...ids];
    const used = new Set<string>();
    for (let i = 0; refs.length < 6; i++) refs.push(bot(blBotIds(LINE[i % 5], 1, used)[0]));
    insertMatch(ed, { phase: 'wild', round, room, home: 'wild', away: 'wild', opensAt: Math.max(T.open, now()), deadline: limit(T, round === 1 ? 2 : 4), rosters: { size: refs.length, home: {}, away: {}, players: refs } });
  }

  /** Sábado, 15h: os outros entram nas duplas (preferência pela ordem do ranking) e saem os 3 jogos. */
  function formS3(ed: BlEdition, ps: BlPlayer[]) {
    const s3 = ed.data.s3!;
    const teams = ed.data.teams!;
    const rest = s3.line.slice(6);
    const need = (t: string, role: BlRole) => teams[t].line.filter((m) => m.role === role).length * 10 + teams[t].line.length;
    for (const m of rest) {
      const want = ps.find((p) => p.discordId === m.ref)?.data.s3pick;
      const open = Object.keys(teams).filter((t) => teams[t].line.length < s3.size);
      const t = want && open.includes(want) ? want : open.sort((a, b) => need(a, m.role) - need(b, m.role))[0];
      teams[t].line.push(m);
    }
    s3.formed = true;
    const T = ed.data.times.s3;
    [['D1', 'D2'], ['D2', 'D3'], ['D3', 'D1']].forEach(([h, a], i) =>
      insertMatch(ed, { phase: 's3', round: i + 1, home: h, away: a, opensAt: Math.max(T.open, now()), deadline: limit(T, 3 + i), rosters: { size: s3.size, home: slotsOf(teams[h], s3.size), away: slotsOf(teams[a], s3.size) } }),
    );
    for (const p of ps) if (!p.data.out) (p.data.team = teamOf(ed, p.discordId)), savePlayer(ed.id, p);
  }

  /** Convocação: 2 de cada função pela Nota; função sem gente vai para a próxima melhor Nota. O Wild Card entra sempre. */
  function callUp(ed: BlEdition, ps: BlPlayer[], ms: BlMatch[]) {
    const order = ranking(ed.id, ps, ms).map((r) => r.player);
    const wild = order.find((p) => p.discordId === ed.data.wildWinner);
    if (wild) (wild.data.wild = true), (wild.data.out = undefined);
    const inS3 = new Set([...ed.data.s3!.line.map((m) => m.ref), ...ed.data.s3!.keepers]);
    const pool = [...order.filter((p) => inS3.has(p.discordId)), ...order.filter((p) => !p.data.out && !inS3.has(p.discordId) && p !== wild)];
    const squad: BlPlayer[] = wild ? [wild] : [];
    const count = (f: (p: BlPlayer) => boolean) => squad.filter(f).length;
    for (const p of pool) if (count((x) => x.role === p.role) < 2) squad.push(p);
    for (const p of pool) if (p.role !== 'G' && !squad.includes(p) && count((x) => x.role !== 'G') < BL_RULES.squadLine) squad.push(p);
    for (const p of squad) p.data.reach = 'convocado';
    // 1º tempo: o melhor de cada função; 2º tempo: os outros
    const halves: BlTeamRoster[] = [{ line: [], keeper: '' }, { line: [], keeper: '' }];
    for (const p of [...squad].sort((a, b) => order.indexOf(a) - order.indexOf(b))) {
      if (p.role === 'G') {
        const h = halves[0].keeper ? halves[1] : halves[0];
        h.keeper = p.discordId;
        continue;
      }
      const h = halves.filter((x) => x.line.length < 5).sort((a, b) => a.line.filter((m) => m.role === p.role).length - b.line.filter((m) => m.role === p.role).length || a.line.length - b.line.length)[0];
      h.line.push({ ref: p.discordId, role: p.role });
    }
    // um goleiro só: joga os dois tempos
    if (halves[0].keeper && !halves[1].keeper) halves[1].keeper = halves[0].keeper;
    const used = new Set<string>();
    const [first, second] = halves.map((h) => slotsOf(h, 5, used));
    ed.data.squad = { ids: squad.map((p) => p.discordId), first, second };
    for (const p of ps) (p.data.team = squad.includes(p) ? 'bluelock' : undefined), savePlayer(ed.id, p);
    const T = ed.data.times.final;
    insertMatch(ed, { phase: 'final', round: 1, home: 'bluelock', away: 'sub20', opensAt: T.open, deadline: limit(T, 5), rosters: { size: 5, home: first, home2: second, away: special(SUB20_BOTS) } });
  }

  // ---------- prêmios ----------

  function awardsFor(ed: BlEdition, order: BlRank[]): { discordId: string; award: BlAwardId }[] {
    const out: { discordId: string; award: BlAwardId }[] = [];
    const give = (p: BlPlayer | undefined, award: BlAwardId) => void (p && out.push({ discordId: p.discordId, award }));
    const ps = order.map((r) => r.player);
    give(ps[0], 'bl_numero1');
    for (const r of [...LINE, 'G' as const]) give(ps.find((p) => p.role === r), `bl_melhor_${r}` as BlAwardId);
    give(ps.find((p) => p.data.wild), 'bl_wild');
    const prova = (p: BlPlayer) => (p.data.provaLive && p.data.prova?.finished ? provaScore({ points: p.data.prova.points, attempts: p.data.prova.attempt }) : 0);
    give([...ps].sort((a, b) => prova(b) - prova(a)).find((p) => prova(p) > 0), 'bl_prova');
    if (ed.data.win) for (const id of ed.data.squad?.ids ?? []) out.push({ discordId: id, award: 'bl_sub20' });
    return out;
  }

  function payout(ed: BlEdition, rng: () => number): BlPayout[] {
    const order = ranking(ed.id);
    ed.data.ranking = order.map((r) => r.player.discordId);
    const awards = awardsFor(ed, order);
    const why = `Blue Lock #${ed.id}`;
    const t = now();
    const out: BlPayout[] = [];
    for (const { player: p } of order) {
      const reach = p.data.reach ?? 's1';
      const mine = awards.filter((a) => a.discordId === p.discordId).map((a) => a.award);
      const line: BlPayout = { discordId: p.discordId, reach, awards: mine, coins: 0, xp: 0, shards: 0, ascensao: 0, items: [] };
      const add = (r: EventReward) => {
        line.coins += r.coins;
        line.xp += r.xp;
        line.shards += r.shards ?? 0;
        if (r.item) line.items.push(rollItem(rng, GEAR_SLOTS[Math.floor(rng() * (GEAR_SLOTS.length - 1))], r.item));
      };
      add(BL_REWARD[reach]);
      for (const a of mine) add(BL_AWARDS[a].reward);
      if (reach === 'convocado') {
        const f = BL_FINAL_REWARD[ed.data.win ? 'win' : 'loss'];
        add(f);
        line.ascensao = f.ascensao;
      }
      out.push(line);
      if (ed.data.test) continue;
      d.grantGoods(p.discordId, { coins: line.coins, items: line.items, ascensao: line.ascensao }, why);
      d.grantXp(p.discordId, line.xp, `bluelock:${ed.id}:${p.discordId}`, why);
      if (line.shards) d.grantShards(p.discordId, line.shards, why);
      d.countOfficial(p.discordId, `bluelock-${ed.id}`);
      d.reachArea(p.discordId, 'liganeo');
      for (const a of mine) db.prepare('INSERT INTO bl_award (edition_id, discord_id, award, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(edition_id, discord_id, award) DO NOTHING').run(ed.id, p.discordId, a, t);
    }
    return out;
  }

  // ---------- fichas em campo ----------

  function rosterOf(ref: string, level: number): RosterData | null {
    if (!isBotRef(ref)) return d.roster(ref);
    const b = getBlBot(botRefId(ref));
    if (!b) return null;
    const r = schoolBotRoster(b, Math.max(1, Math.min(50, level + (b.school === 'mundo' ? BL_RULES.worldLevel : b.school === 'sub20' ? BL_RULES.sub20Level : 0))));
    return { ...r, gearFx: { folegoRegen: 0, fluxoGanho: 0, sprintCusto: 0, cdReduce: 0, uniques: [] }, portrait: r.portrait ?? null };
  }
  const nameOf = (ref: string, ps: BlPlayer[]) => (isBotRef(ref) ? getBlBot(botRefId(ref))?.name ?? 'Bot' : ps.find((p) => p.discordId === ref)?.name ?? 'Jogador');
  const allRefs = (m: BlMatch) => (m.phase === 'wild' ? m.rosters.players! : [...Object.values(m.rosters.home), ...Object.values(m.rosters.home2 ?? {}), ...Object.values(m.rosters.away)]);
  const humansIn = (m: BlMatch): string[] => [...new Set(allRefs(m).filter((r) => !isBotRef(r)))];

  const store = {
    active,
    get,
    /** Última edição não cancelada e que não foi ensaio (tela depois do fim). */
    latest(): BlEdition | null {
      return (db.prepare("SELECT * FROM bl_edition WHERE status != 'cancelado' ORDER BY id DESC LIMIT 5").all() as Raw[]).map(toEdition).find((x) => !x.data.test || x.status !== 'encerrado') ?? null;
    },
    players,
    player,
    matches,
    match,
    ranking,
    matchNotes: (id: number) => matchNotes(matches(id)),
    standings,
    humansIn,
    humansOf,
    nameOf,

    create(o: { channelId: string | null; startDay?: string; test?: boolean }): EvResult<{ edition: BlEdition }> {
      return tx(() => {
        if (active()) return { ok: false as const, error: 'Já existe um Blue Lock em andamento. Encerre ou cancele antes de abrir outro.' };
        const data: BlData = { times: blTimes(o.startDay ?? nextMonday(now())), ...(o.test ? { test: true } : {}) };
        const id = Number(db.prepare("INSERT INTO bl_edition (status, channel_id, data, created_at) VALUES ('inscricoes', ?, ?, ?)").run(o.channelId, JSON.stringify(data), now()).lastInsertRowid);
        return { ok: true as const, edition: get(id)! };
      });
    },
    setMessage(id: number, channelId: string, messageId: string) {
      db.prepare('UPDATE bl_edition SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
    },
    patchData(id: number, fn: (d: BlData) => void) {
      tx(() => {
        const ed = get(id);
        if (ed) (fn(ed.data), save(ed));
      });
    },
    /** Muda o dia de início (só com as inscrições abertas). */
    reschedule(id: number, startDay: string): EvResult<{ edition: BlEdition }> {
      return tx(() => {
        const ed = get(id);
        if (ed?.status !== 'inscricoes') return { ok: false as const, error: 'Só dá para mudar a data antes de as inscrições fecharem.' };
        const times = blTimes(startDay);
        if (times.entrada.open < now() + 10 * 60_000) return { ok: false as const, error: 'O novo dia precisa estar no futuro.' };
        ed.data.times = times;
        save(ed);
        return { ok: true as const, edition: ed };
      });
    },
    cancel(id: number): boolean {
      return db.prepare(`UPDATE bl_edition SET status = 'cancelado', ended_at = ? WHERE id = ? AND status IN ${ACTIVE}`).run(now(), id).changes === 1;
    },

    /** Por que esta pessoa não pode entrar (null = pode). */
    entryProblem(ed: BlEdition, uid: string): string | null {
      const c = d.getChar(uid);
      if (!c) return 'Você precisa de uma ficha aprovada para se inscrever.';
      if (ed.status !== 'inscricoes' || now() >= ed.data.times.entrada.open) return 'As inscrições deste Blue Lock estão encerradas.';
      if (ed.data.test) return null;
      if (d.inRegionais(uid)) return 'Você está inscrito nos Jogos Regionais desta semana. Cada pessoa disputa uma competição por vez.';
      if (!areaReached(c.area, 'bluelock') && c.level < BL_RULES.minLevel) return `O Blue Lock é para quem terminou um Regionais ou chegou ao **nível ${BL_RULES.minLevel}** (você está no ${c.level}). Entre no Regionais desta semana: quem termina ganha a vaga.`;
      return null;
    },
    /** Inscreve ou troca a função. */
    join(id: number, uid: string, role: BlRole): EvResult<{ player: BlPlayer; changed: boolean }> {
      return tx(() => {
        const ed = get(id);
        if (!ed) return { ok: false as const, error: 'Edição não encontrada.' };
        const problem = store.entryProblem(ed, uid);
        if (problem) return { ok: false as const, error: problem };
        const c = d.getChar(uid)!;
        if (role !== 'G' && !LINE.includes(role)) return { ok: false as const, error: 'Função inválida.' };
        if ((c.position === 'goleiro') !== (role === 'G')) return { ok: false as const, error: c.position === 'goleiro' ? 'Sua ficha é de goleiro: no Blue Lock você entra no gol.' : 'Só ficha de goleiro joga no gol.' };
        const had = player(id, uid);
        db.prepare("INSERT INTO bl_player (edition_id, discord_id, role, name, level, data, joined_at) VALUES (?, ?, ?, ?, ?, '{}', ?) ON CONFLICT(edition_id, discord_id) DO UPDATE SET role = excluded.role, name = excluded.name, level = excluded.level").run(id, uid, role, c.name, c.level, now());
        return { ok: true as const, player: player(id, uid)!, changed: !!had };
      });
    },
    leave(id: number, uid: string): EvResult {
      return tx(() => {
        if (get(id)?.status !== 'inscricoes') return { ok: false as const, error: 'Depois do início não dá para sair (a IA joga com a sua ficha se você faltar).' };
        return db.prepare('DELETE FROM bl_player WHERE edition_id = ? AND discord_id = ?').run(id, uid).changes ? { ok: true as const } : { ok: false as const, error: 'Você não está inscrito.' };
      });
    },
    /** Está num Blue Lock de verdade em andamento (não pode entrar nos Regionais). */
    playing(uid: string): boolean {
      const ed = active();
      return !!ed && !ed.data.test && !!player(ed.id, uid);
    },

    // ---------- Teste de Entrada ----------

    /** Por que não dá para jogar o teste agora (null = pode). */
    pegaProblem(ed: BlEdition | null, uid: string): string | null {
      const p = ed && player(ed.id, uid);
      if (!ed || !p) return 'Você não está inscrito no Blue Lock.';
      if (ed.status !== 'entrada' || now() < ed.data.times.entrada.open || now() >= ed.data.times.entrada.publish) return 'O Teste de Entrada não está aberto agora.';
      if ((p.data.pega?.length ?? 0) >= 2) return 'Você já jogou as suas 2 salas.';
      return null;
    },
    recordPega(id: number, results: { discordId: string; place: number; size: number; live: boolean }[]) {
      tx(() => {
        if (get(id)?.status !== 'entrada') return;
        for (const r of results) {
          const p = player(id, r.discordId);
          if (!p || (p.data.pega?.length ?? 0) >= 2) continue;
          p.data.pega = [...(p.data.pega ?? []), { place: r.place, size: r.size, live: r.live }];
          savePlayer(id, p);
        }
      });
    },
    /** Entrada do pega-pega: ficha de um inscrito ou de um bot. */
    pegaEntry(ed: BlEdition, ref: string): PegaEntry | null {
      const r = rosterOf(ref, ed.data.level ?? 8);
      if (!r) return null;
      const attrs = { ...r.attrs };
      for (const [k, v] of Object.entries(r.gear)) attrs[k as keyof typeof attrs] += Math.min(2, v ?? 0);
      const p = isBotRef(ref) ? null : player(ed.id, ref);
      return { id: ref, name: r.name, attrs, portrait: r.portrait, lives: ed.status === 's3' && (p?.data.prova?.points ?? 0) >= BL_RULES.lifeAt ? 1 : 0 };
    },
    /** Bots para completar uma sala. */
    pegaBots(n: number): string[] {
      const used = new Set<string>();
      return Array.from({ length: n }, (_, i) => bot(blBotIds(([...LINE, 'G'] as BlRole[])[i % 6], 1, used)[0]));
    },

    // ---------- Prova dos 100 ----------

    provaStart(uid: string, drill: DrillId): EvResult<{ state: ProvaState }> {
      return tx(() => {
        const ed = active();
        const p = ed && player(ed.id, uid);
        if (!ed || !p) return { ok: false as const, error: 'Você não está inscrito no Blue Lock.' };
        if (p.data.prova) return { ok: true as const, state: p.data.prova };
        const t = ed.data.times.prova;
        if (ed.status !== 'prova' || now() < t.open || now() >= t.close) return { ok: false as const, error: 'A Prova dos 100 não está aberta agora.' };
        if (!PROVA_DRILLS[p.role].includes(drill)) return { ok: false as const, error: 'Esse treino não é da sua função.' };
        const r = d.roster(uid);
        if (!r) return { ok: false as const, error: 'Sem ficha.' };
        p.data.prova = createProva(drill, r.attrs, r.gear, undefined, `prova-${ed.id}-${uid}`);
        p.data.provaLive = true;
        savePlayer(ed.id, p);
        return { ok: true as const, state: p.data.prova };
      });
    },
    provaShot(uid: string, option: number): EvResult<{ state: ProvaState; roll: RollView; points: number }> {
      return tx(() => {
        const ed = active();
        const p = ed && player(ed.id, uid);
        if (!ed || !p?.data.prova || ed.status !== 'prova') return { ok: false as const, error: 'A Prova dos 100 não está aberta agora.' };
        const r = provaAttempt(p.data.prova, option);
        if (!r) return { ok: false as const, error: 'Você já terminou a prova.' };
        savePlayer(ed.id, p);
        return { ok: true as const, state: p.data.prova, ...r };
      });
    },

    // ---------- escolhas ----------

    /** Até 3 nomes para formar trio (só quem segue vivo, na linha). */
    setPrefs(id: number, uid: string, refs: string[]): EvResult {
      return tx(() => {
        const ed = get(id);
        const p = player(id, uid);
        if (!ed || !p || p.data.out || p.role === 'G') return { ok: false as const, error: 'A escolha de trio é só para quem passou da 1ª Seleção e joga na linha.' };
        if (ed.status !== 'prova') return { ok: false as const, error: 'A escolha de trios está fechada.' };
        const ok = new Set(players(id).filter((x) => !x.data.out && x.role !== 'G' && x.discordId !== uid).map((x) => x.discordId));
        p.data.prefs = [...new Set(refs)].filter((r) => ok.has(r)).slice(0, BL_RULES.prefs);
        savePlayer(id, p);
        return { ok: true as const };
      });
    },
    /** 3ª Seleção: quem não está nas duplas escolhe com qual quer jogar. */
    canPickPair(ed: BlEdition, uid: string): boolean {
      return ed.status === 's3' && !!ed.data.s3 && !ed.data.s3.formed && ed.data.s3.line.slice(6).some((m) => m.ref === uid);
    },
    setPair(id: number, uid: string, team: string): EvResult {
      return tx(() => {
        const ed = get(id);
        const p = player(id, uid);
        if (!ed || !p || !store.canPickPair(ed, uid)) return { ok: false as const, error: 'Essa escolha não está aberta para você.' };
        if (!ed.data.teams?.[team]) return { ok: false as const, error: 'Dupla inválida.' };
        p.data.s3pick = team;
        savePlayer(id, p);
        return { ok: true as const };
      });
    },
    /** Votação aberta em que esta pessoa pode votar. */
    openVote(ed: BlEdition, uid: string): BlVote | null {
      if (ed.status !== 'rivais') return null;
      return ed.data.votes?.find((v) => !v.taken && humansOf(ed.data.teams![v.winner]).includes(uid)) ?? null;
    },
    vote(id: number, uid: string, matchId: number, ref: string, keeper: boolean): EvResult {
      return tx(() => {
        const ed = get(id);
        const v = ed && store.openVote(ed, uid);
        if (!ed || !v || v.matchId !== matchId) return { ok: false as const, error: 'Essa votação já fechou.' };
        if (!ed.data.teams![v.loser].line.some((m) => m.ref === ref)) return { ok: false as const, error: 'Esse jogador não está no time perdedor.' };
        v.votes[uid] = { ref, keeper };
        save(ed);
        return { ok: true as const };
      });
    },

    // ---------- partidas ----------

    /** Partida (não encerrada) mais próxima desta pessoa. */
    nextOf(id: number, uid: string, ms = matches(id)): BlMatch | null {
      return ms.find((m) => m.status !== 'encerrada' && humansIn(m).includes(uid)) ?? null;
    },
    /** Partida anterior ainda pendente de alguém que joga esta (null = pode começar). */
    waitingFor(m: BlMatch): BlMatch | null {
      const ids = humansIn(m);
      return matches(m.editionId).find((x) => x.id < m.id && x.status !== 'encerrada' && humansIn(x).some((u) => ids.includes(u))) ?? null;
    },
    mode: (m: BlMatch): ModeId => lineMode(m.rosters.size),
    sides(m: BlMatch): { home: EventSide; away: EventSide; second: Record<string, RosterData | null> | null } {
      const level = Math.max(5, get(m.editionId)?.data.level ?? 5);
      const slots = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([s, ref]) => [s, rosterOf(ref, level)]));
      return { home: { slots: slots(m.rosters.home), level }, away: { slots: slots(m.rosters.away), level }, second: m.rosters.home2 ? slots(m.rosters.home2) : null };
    },
    slotOwners(m: BlMatch, half: 1 | 2 = 1): { A: Record<string, string | null>; B: Record<string, string | null> } {
      const humans = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([s, v]) => [s, isBotRef(v) ? null : v]));
      return { A: humans(half === 2 && m.rosters.home2 ? m.rosters.home2 : m.rosters.home), B: humans(m.rosters.away) };
    },
    /** Estatísticas por lugar no fim (na final, `first` traz quem saiu no intervalo). */
    linesFrom(m: BlMatch, end: Pick<PlayerState, 'id' | 'team' | 'name' | 'stats'>[], live: Set<string>, first: Pick<PlayerState, 'id' | 'team' | 'name' | 'stats'>[] = []): BlLine[] {
      const line = (p: (typeof end)[number], r: Record<string, string>): BlLine => {
        const slot = p.id.slice(1);
        const ref = r[slot] ?? '';
        const stats = emptyLine();
        for (const k of Object.keys(stats) as (keyof EventStatLine)[]) stats[k] = p.stats[k] ?? 0;
        const discordId = ref && !isBotRef(ref) ? ref : null;
        return { ref, discordId, name: p.name, team: p.team === 'A' ? m.home : m.away, slot, stats, live: !!discordId && live.has(discordId) };
      };
      const home = first.length && m.rosters.home2 ? m.rosters.home2 : m.rosters.home;
      return [...first.map((p) => line(p, m.rosters.home)), ...end.map((p) => line(p, p.team === 'A' ? home : m.rosters.away))];
    },
    claim(matchId: number): boolean {
      return db.prepare("UPDATE bl_match SET status = 'jogando', started_at = ? WHERE id = ? AND status = 'agendada'").run(now(), matchId).changes === 1;
    },
    /** Igual aos Regionais: a Activity subiu, então toda partida "jogando" ficou sem sala e volta para agendada. */
    releaseOrphans(): number {
      return db.prepare("UPDATE bl_match SET status = 'agendada', started_at = NULL WHERE status = 'jogando'").run().changes as number;
    },
    finish(matchId: number, r: { scoreHome: number; scoreAway: number; pens?: { home: number; away: number } | null; lines: BlLine[]; simulated: boolean }): EvResult<{ match: BlMatch }> {
      return tx(() => {
        const m = match(matchId);
        if (!m || m.status === 'encerrada') return { ok: false as const, error: 'Partida já encerrada.' };
        const tie = r.scoreHome === r.scoreAway;
        const pens = tie && BL_FORMAT[m.phase as BlPhase].knockout ? r.pens ?? null : null;
        if (tie && BL_FORMAT[m.phase as BlPhase].knockout && (!pens || pens.home === pens.away)) return { ok: false as const, error: 'Empate precisa de pênaltis.' };
        const homeWon = pens ? pens.home > pens.away : r.scoreHome > r.scoreAway;
        db.prepare("UPDATE bl_match SET status = 'encerrada', score_home = ?, score_away = ?, pens_home = ?, pens_away = ?, winner = ?, simulated = ?, lines = ?, ended_at = ? WHERE id = ?").run(
          r.scoreHome, r.scoreAway, pens?.home ?? null, pens?.away ?? null, tie && !pens ? null : homeWon ? m.home : m.away, r.simulated ? 1 : 0, JSON.stringify(r.lines), now(), matchId,
        );
        return { ok: true as const, match: match(matchId)! };
      });
    },
    /** Resultado de uma sala do Wild Card: ids do melhor ao pior. */
    finishWild(matchId: number, order: string[], simulated: boolean): EvResult<{ match: BlMatch }> {
      return tx(() => {
        const m = match(matchId);
        if (!m || m.status === 'encerrada') return { ok: false as const, error: 'Partida já encerrada.' };
        // a vaga nunca é de um bot
        const winner = order.find((r) => !isBotRef(r)) ?? null;
        m.rosters.players = order;
        db.prepare("UPDATE bl_match SET status = 'encerrada', winner = ?, simulated = ?, rosters = ?, ended_at = ? WHERE id = ?").run(winner, simulated ? 1 : 0, JSON.stringify(m.rosters), now(), matchId);
        return { ok: true as const, match: match(matchId)! };
      });
    },
    /** Joga com a IA (cada um com a sua ficha) e grava. `live`: só em teste, conta como presente. */
    simulate(m: BlMatch, live: 'ninguem' | 'todos' = 'ninguem'): BlMatch | null {
      if (m.status === 'jogando' && (m.startedAt ?? 0) + EVENT_RULES.staleMatchMs <= now()) db.prepare("UPDATE bl_match SET status = 'agendada' WHERE id = ? AND status = 'jogando'").run(m.id);
      if (!store.claim(m.id)) return null;
      const ed = get(m.editionId)!;
      if (m.phase === 'wild') {
        const es = m.rosters.players!.map((r) => store.pegaEntry(ed, r)).filter((x): x is PegaEntry => !!x);
        const r = store.finishWild(m.id, pegaRanking(simulatePega(createPega('sobrevive', es, `wild-${m.id}`))).map((p) => p.id), true);
        return r.ok ? r.match : null;
      }
      const sides = store.sides(m);
      const f = BL_FORMAT[m.phase];
      let first: PlayerState[] = [];
      const s = simulateFormat(rosterSetup(store.mode(m), { seed: `bluelock-${m.id}`, home: sides.home, away: sides.away }), f, sides.second ? (st) => (first = swapSide(st, 'A', sides.second!)) : undefined);
      const pens = f.knockout && s.score.A === s.score.B ? shootout(s, `bl-penaltis-${m.id}`) : null;
      const r = store.finish(m.id, { scoreHome: s.score.A, scoreAway: s.score.B, pens: pens ? { home: pens.A, away: pens.B } : null, lines: store.linesFrom(m, s.players, new Set(live === 'todos' ? humansIn(m) : []), first), simulated: true });
      return r.ok ? r.match : null;
    },
    /** Partidas que o bot simula agora: ninguém foi até o limite, só tem bot, ou ficou presa (servidor caiu). */
    dueForSim(id: number, all = false): BlMatch[] {
      const t = now();
      return matches(id).filter(
        (m) =>
          (m.status === 'agendada' && (all || m.deadline + EVENT_RULES.noShowGraceMs <= t || (m.opensAt <= t && !humansIn(m).length))) ||
          (m.status === 'jogando' && (m.startedAt ?? 0) + EVENT_RULES.staleMatchMs <= t),
      );
    },
    unannounced: (id: number) => matches(id).filter((m) => m.status === 'encerrada' && !m.announced),
    markAnnounced(matchId: number) {
      db.prepare('UPDATE bl_match SET announced = 1 WHERE id = ?').run(matchId);
    },

    /** Abre agora a fase atual (ensaio): as partidas agendadas e o dia em curso passam a valer já. */
    openNow(id: number): boolean {
      return tx(() => {
        const ed = get(id);
        if (!ed || ed.endedAt) return false;
        const t = now();
        const cur: Partial<Record<BlStatus, BlStage[]>> = { inscricoes: ['entrada'], entrada: ['entrada'], s1: ['s1a', 's1b'], prova: ['prova'], rivais: ['rivais'], s3: ['s3'], final: ['final'] };
        for (const s of cur[ed.status] ?? []) {
          const x = ed.data.times[s];
          if (x.open <= t) continue;
          x.open = t;
          x.close = Math.max(x.close, t + 5 * 3_600_000);
          x.publish = Math.max(x.publish, x.close);
        }
        save(ed);
        db.prepare("UPDATE bl_match SET opens_at = ? WHERE edition_id = ? AND status = 'agendada' AND opens_at > ?").run(t, id, t);
        return true;
      });
    },

    /**
     * Um passo da semana, quando a hora chegou e a fase acabou. `force` ignora a hora (a staff adiantando): quem não
     * jogou é jogado pela IA. Devolve o que aconteceu, para o bot anunciar.
     */
    advance(id: number, o: { force?: boolean; rng?: () => number } = {}): { step: BlStep | null; payout?: BlPayout[] } {
      const rng = o.rng ?? Math.random;
      const force = !!o.force;
      return tx(() => {
        const ed = get(id);
        if (!ed || ed.endedAt) return { step: null };
        const T = ed.data.times;
        const t = now();
        const go = (status: BlStatus, step: BlStep) => {
          ed.status = status;
          save(ed);
          return { step };
        };
        if (ed.status === 'inscricoes') {
          if (!force && t < T.entrada.open) return { step: null };
          const ps = players(id);
          ed.data.level = Math.max(5, ps.length ? Math.round(ps.reduce((n, p) => n + p.level, 0) / ps.length) : 8);
          return go('entrada', 'fechou');
        }
        const ps = players(id);
        const ms = matches(id);
        const pending = ms.some((m) => m.status !== 'encerrada');
        if (ed.status === 'entrada') {
          if (!force && t < T.entrada.publish) return { step: null };
          // quem não fez o teste: a IA joga por ele, com a nota limitada
          const missing = ps.filter((p) => !p.data.pega?.length);
          for (let i = 0; i < missing.length; i += 12) {
            const ids = missing.slice(i, i + 12).map((p) => p.discordId);
            const es = [...ids, ...store.pegaBots(12 - ids.length)].map((r) => store.pegaEntry(ed, r)).filter((x): x is PegaEntry => !!x);
            pegaPlaces(simulatePega(createPega('tempo', es, `teste-${id}-${i}`))).forEach(({ p, place }) => {
              const who = missing.find((x) => x.discordId === p.id);
              if (who) who.data.pega = [{ place, size: es.length, live: false }];
            });
          }
          for (const p of ps) p.data.reach = 's1';
          for (const p of drawTeams(ed, ranking(id, ps, ms).map((r) => r.player))) savePlayer(id, p);
          createS1(ed);
          return go('s1', 'times');
        }
        if (ed.status === 's1') {
          if (pending || (!force && t < T.s1b.publish)) return { step: null };
          cutS1(ed, ps, ms);
          for (const p of ps) savePlayer(id, p);
          return go('prova', 'cortes');
        }
        if (ed.status === 'prova') {
          if (!force && t < T.prova.publish) return { step: null };
          for (const p of ps) {
            if (p.data.prova?.finished) continue;
            const r = d.roster(p.discordId);
            if (!p.data.prova && r) p.data.prova = createProva(PROVA_DRILLS[p.role][0], r.attrs, r.gear, undefined, `prova-${id}-${p.discordId}`);
            // começou e parou no meio: valem os pontos que fez; nem começou: a IA joga, com a nota limitada
            if (p.data.prova && p.data.provaLive) (p.data.prova.finished = true), (p.data.prova.attempt = PROVA.attempts);
            else if (p.data.prova) provaAuto(p.data.prova);
          }
          createRivals(ed, ps, ms);
          for (const p of ps) savePlayer(id, p);
          return go('rivais', 'trios');
        }
        if (ed.status === 'rivais') {
          const changed = stepRivals(ed, ps, ms, force);
          if (ed.data.rooms!.every((r) => r > 3)) {
            cutRivals(ed, ps, ms);
            return go('s3', 'rivais_fim');
          }
          if (changed) save(ed);
          return { step: changed ? 'roubo' : null };
        }
        if (ed.status === 's3') {
          if (!ed.data.s3!.formed) {
            if (!force && t < T.s3.open) return { step: null };
            formS3(ed, ps);
            return go('s3', 's3_times');
          }
          if (ed.data.wildWinner === undefined) {
            const wild = ms.filter((m) => m.phase === 'wild');
            const last = wild.find((m) => m.round === 2);
            if (last?.status === 'encerrada') {
              ed.data.wildWinner = last.winner;
              save(ed);
            } else if (!last && wild.length && wild.every((m) => m.status === 'encerrada')) {
              const each = Math.floor(12 / wild.length);
              wildMatch(ed, 2, 1, wild.flatMap((m) => m.rosters.players!.filter((r) => !isBotRef(r)).slice(0, each)));
              return go('s3', 'wild_final');
            }
          }
          if (pending || ed.data.wildWinner === undefined || (!force && t < T.s3.publish)) return { step: null };
          callUp(ed, ps, ms);
          return go('final', 'convocacao');
        }
        // final
        const f = ms.find((m) => m.phase === 'final');
        if (f?.status !== 'encerrada') return { step: null };
        ed.data.win = f.winner === 'bluelock';
        ed.endedAt = now();
        db.prepare('UPDATE bl_edition SET ended_at = ? WHERE id = ?').run(ed.endedAt, id);
        const paid = payout(ed, rng);
        return { ...go('encerrado', 'encerrado'), payout: paid };
      });
    },

    /** Staff adianta: abre as votações paradas, simula o que falta da fase e dá o passo seguinte. */
    forceNext(id: number, live: 'ninguem' | 'todos' = 'ninguem'): { simulated: BlMatch[]; steps: BlStep[]; payout?: BlPayout[] } {
      const simulated: BlMatch[] = [];
      for (const m of store.dueForSim(id, true)) {
        const r = store.simulate(m, live);
        if (r) simulated.push(r);
      }
      const r = store.advance(id, { force: true });
      return { simulated, steps: r.step ? [r.step] : [], payout: r.payout };
    },

    awardsOf(uid: string): { award: BlAwardId; createdAt: number }[] {
      return (db.prepare('SELECT award, created_at FROM bl_award WHERE discord_id = ? ORDER BY created_at DESC').all(uid) as Raw[]).map((r) => ({ award: r.award as BlAwardId, createdAt: Number(r.created_at) }));
    },
    /** Alguma edição (ensaio incluído) já foi até o fim: a trava da primeira de verdade. */
    rehearsed: (): boolean => !!db.prepare("SELECT id FROM bl_edition WHERE status = 'encerrado' LIMIT 1").get(),
    /** Quem terminou um Blue Lock (para a próxima etapa). */
    finishers(): string[] {
      return (db.prepare("SELECT data FROM bl_edition WHERE status = 'encerrado' ORDER BY id").all() as Raw[]).map((r) => JSON.parse(String(r.data)) as BlData).filter((x) => !x.test).flatMap((x) => x.ranking ?? []);
    },
  };
  return store;
}

export type BlueLockStore = ReturnType<typeof createBlueLockStore>;
