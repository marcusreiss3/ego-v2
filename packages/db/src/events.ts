// Eventos competitivos (Jogos Regionais): inscrição por equipe com capitão e balanceamento, sorteio dos grupos,
// agenda das rodadas, escalação do capitão, resultado das partidas (ao vivo pela Activity ou simulado pelo bot),
// tabela com desempate, mata-mata, prêmios e convite da próxima etapa.
//
// A Activity e o bot abrem o mesmo arquivo: toda mudança de estado é uma transação e a partida é "reivindicada"
// com UPDATE condicional (quem chegar primeiro joga; o outro desiste).

import type { DatabaseSync } from 'node:sqlite';
import {
  AWARDS,
  BOT_PREFIX,
  EVENT_RULES,
  GEAR_SLOTS,
  GROUP_ROUNDS,
  PLACEMENT_REWARD,
  REGIONAL_TEAMS,
  botRefId,
  defenseScore,
  eventNote,
  matchNote,
  getRegionalTeam,
  getSchoolBot,
  isBotRef,
  schoolBots,
  performanceScore,
  rollItem,
  type Area,
  type AwardId,
  type EventKind,
  type EventReward,
  type EventStage,
  type EventStatLine,
  type EventStatus,
  type Item,
  type Placement,
  type RegionalTeam,
  SPOT_PRESETS,
  defaultSpots,
  moveSpot,
  sameSpots,
  spotsProblem,
  type Cell,
  type Spots,
} from '@ego/content';
import { schoolBotRoster } from '@ego/rules';
import type { CharacterRow } from './character';
import type { RosterData } from './index';
import { dayKey, localClock, nextHour, nextReset, timeZone } from './time';

/** Próxima abertura da janela em dia com jogo (pula as pausas do calendário). */
function nextPlay(ms: number, hour: number): number {
  let at = nextHour(ms, hour);
  while (EVENT_RULES.pauses.includes(dayKey(at))) at = nextHour(at + 1000, hour);
  return at;
}

/**
 * Calendário padrão com janela: a 1ª rodada abre no dia seguinte ao anúncio, na hora da janela, e as inscrições
 * fecham `drawBeforeMin` antes dela (sorteio dos grupos e escalações automáticas).
 */
export function defaultSchedule(t: number, startHour: number): { firstAt: number; closesAt: number } {
  const firstAt = nextPlay(nextReset('daily', t), startHour);
  return { firstAt, closesAt: Math.max(t + 60_000, firstAt - EVENT_RULES.defaults.drawBeforeMin * 60_000) };
}

/** Hoje é dia de abrir o Regionais da semana? Toda segunda, menos as adiadas, que abrem no dia marcado. */
export function opensWeekly(t: number): boolean {
  const day = dayKey(t);
  const delayed = EVENT_RULES.delayedOpenings;
  return Object.values(delayed).includes(day) || (localClock(t).wd === 1 && !(day in delayed));
}

export const EVENT_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS event (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     kind TEXT NOT NULL,
     status TEXT NOT NULL,
     channel_id TEXT,
     message_id TEXT,
     closes_at INTEGER NOT NULL,
     cfg TEXT NOT NULL,
     data TEXT NOT NULL DEFAULT '{}',
     created_at INTEGER NOT NULL,
     ended_at INTEGER
   )`,
  `CREATE TABLE IF NOT EXISTS event_entry (
     event_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     team TEXT NOT NULL,
     joined_at INTEGER NOT NULL,
     PRIMARY KEY (event_id, discord_id)
   )`,
  `CREATE TABLE IF NOT EXISTS event_lineup (
     event_id INTEGER NOT NULL,
     team TEXT NOT NULL,
     data TEXT NOT NULL,
     PRIMARY KEY (event_id, team)
   )`,
  // posições iniciais escolhidas pelo capitão (sem linha = formação padrão)
  `CREATE TABLE IF NOT EXISTS event_spots (
     event_id INTEGER NOT NULL,
     team TEXT NOT NULL,
     data TEXT NOT NULL,
     PRIMARY KEY (event_id, team)
   )`,
  `CREATE TABLE IF NOT EXISTS event_match (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     event_id INTEGER NOT NULL,
     stage TEXT NOT NULL,
     round INTEGER NOT NULL,
     home TEXT NOT NULL,
     away TEXT NOT NULL,
     scheduled_at INTEGER NOT NULL,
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
  `CREATE INDEX IF NOT EXISTS event_match_event ON event_match(event_id, scheduled_at)`,
  `CREATE TABLE IF NOT EXISTS event_award (
     event_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     award TEXT NOT NULL,
     team TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (event_id, discord_id, award)
   )`,
  // pré-inscrição para a próxima etapa (Blue Lock ainda sem mecânica)
  `CREATE TABLE IF NOT EXISTS event_interest (
     stage TEXT NOT NULL,
     discord_id TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (stage, discord_id)
   )`,
];

export interface EventCfg {
  /** Minutos entre o fim das inscrições e a 1ª rodada. */
  firstMatchMin: number;
  /** Minutos entre uma rodada e a próxima. */
  roundGapMin: number;
  /** Diferença máxima de inscritos entre a equipe mais cheia e a mais vazia (0 = sem trava; bots completam). */
  maxDiff: number;
  /** Hora em que a janela dos jogos abre (fuso do servidor); sem ela, cada rodada tem horário exato. */
  startHour?: number | null;
  /** Duração da janela em minutos (0 ou ausente = horário exato). */
  windowMin?: number;
  /** Horário marcado da 1ª rodada (padrão do dia seguinte ou /eventoadm data); sem ele, conta do fim das inscrições. */
  firstAt?: number | null;
  halfMs: number;
  intervalMs: number;
}

export interface EventData {
  groups?: { A: string[]; B: string[] };
  /** Horários de rodada já avisados no canal (sala aberta). */
  pinged?: number[];
  /** Rodadas cuja última chamada (antes do limite da janela) já saiu. */
  reminded?: number[];
  /** Mensagens de fase já publicadas (grupos, semis, final, fim, convite). */
  posted?: Record<string, boolean>;
  /** Quando sai o convite da próxima etapa. */
  nextAt?: number;
  champion?: string;
  vice?: string;
  /** Rodadas cuja tabela já foi publicada. */
  tables?: number[];
  /** Partida → quem joga nela sem estatística, prêmio individual nem recompensa (ex.: já jogou a rodada por outra escola). */
  unranked?: Record<string, string[]>;
}

export interface EventRow {
  id: number;
  kind: EventKind;
  status: EventStatus;
  channelId: string | null;
  messageId: string | null;
  closesAt: number;
  cfg: EventCfg;
  data: EventData;
  createdAt: number;
  endedAt: number | null;
}

export interface EntryRow {
  discordId: string;
  team: string;
  joinedAt: number;
  name: string;
  position: 'linha' | 'goleiro';
  level: number;
}

export interface TeamView {
  team: RegionalTeam;
  members: EntryRow[];
  captain: EntryRow | null;
  /** Inscritos de linha e goleiros (cada um tem a sua cota). */
  line: number;
  keepers: number;
  /** Sem vaga de linha / sem vaga de goleiro. */
  lineFull: boolean;
  keeperFull: boolean;
  /** As duas cotas preenchidas. */
  full: boolean;
  /** Trava de balanceamento (equipe cheia demais em relação à mais vazia). */
  locked: boolean;
}

export interface PlayerLine {
  discordId: string | null;
  name: string;
  team: string;
  slot: string;
  stats: EventStatLine;
  /** Jogou ao vivo (conectado em algum momento). */
  live?: boolean;
}

export type MatchStatus = 'agendada' | 'jogando' | 'encerrada';

export interface EventMatch {
  id: number;
  eventId: number;
  stage: EventStage;
  round: number;
  home: string;
  away: string;
  scheduledAt: number;
  status: MatchStatus;
  scoreHome: number | null;
  scoreAway: number | null;
  pensHome: number | null;
  pensAway: number | null;
  winner: string | null;
  simulated: boolean;
  lines: PlayerLine[];
  startedAt: number | null;
  endedAt: number | null;
  announced: boolean;
}

export interface StandingRow {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
}

/** Dono de cada lugar: id do Discord, `bot:<id>` (bot da escola) ou null (o bot da posição entra sozinho). */
export type Lineup = Record<string, string | null>;

/** Partida do mata-mata prevista na agenda (antes de existir): quem joga ainda é "1º do A", "Vencedor da SF1"... */
export interface PlannedMatch {
  stage: 'semi' | 'final';
  round: number;
  at: number;
  /** Equipe já definida ou o rótulo do lugar. */
  home: { team: string | null; label: string };
  away: { team: string | null; label: string };
  /** Já criada no banco (equipes certas). */
  real: EventMatch | null;
}

export type AdvanceStep = 'semis' | 'final' | 'encerrado' | null;

export interface PayoutLine {
  discordId: string;
  team: string;
  placement: Placement;
  awards: AwardId[];
  coins: number;
  xp: number;
  shards: number;
  items: Item[];
}

export type EvResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export interface EventDeps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  getChars(ids: string[]): Map<string, CharacterRow>;
  grantGoods(discordId: string, g: { coins: number; items: Item[] }, reason: string): void;
  grantXp(discordId: string, xp: number, ref: string, reason: string): void;
  grantShards(discordId: string, n: number, reason: string): void;
  /** Conta participação em evento oficial (missão Competitiva). */
  countOfficial(discordId: string, eventRef: string): void;
  /** Sobe a área do jogador (nunca desce): disputar os Regionais até o fim abre o Blue Lock. */
  reachArea(discordId: string, area: Area): boolean;
  /** Motivo para não entrar por já estar em outra competição (null = livre). */
  elsewhere?(discordId: string): string | null;
  /** O que a ficha leva para o campo. */
  roster(discordId: string): RosterData | null;
}

/** Um lado da partida pronto para o motor (mesmo formato do RosterSide de @ego/rules). */
export interface EventSide {
  slots: Record<string, RosterData | null>;
  level: number;
  /** Posições iniciais do time (visão do time A); o Blue Lock não tem. */
  spots?: Spots;
}

/** Jogador no fim da partida (o que o motor devolve), para virar linha de estatística. */
export interface FinalPlayer {
  id: string;
  team: 'A' | 'B';
  name: string;
  human: string | null;
  stats: Partial<EventStatLine>;
}

const LINE_SLOTS = ['1', '2', '3', '4', '5'];
const ALL_SLOTS = ['G', ...LINE_SLOTS];
const ACTIVE: EventStatus[] = ['inscricoes', 'grupos', 'mata'];

type Raw = Record<string, unknown>;

function toEvent(r: Raw): EventRow {
  return {
    id: Number(r.id),
    kind: r.kind as EventKind,
    status: r.status as EventStatus,
    channelId: (r.channel_id as string) ?? null,
    messageId: (r.message_id as string) ?? null,
    closesAt: Number(r.closes_at),
    cfg: JSON.parse(String(r.cfg)),
    data: JSON.parse(String(r.data ?? '{}')),
    createdAt: Number(r.created_at),
    endedAt: r.ended_at == null ? null : Number(r.ended_at),
  };
}

function toMatch(r: Raw): EventMatch {
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    id: Number(r.id),
    eventId: Number(r.event_id),
    stage: r.stage as EventStage,
    round: Number(r.round),
    home: String(r.home),
    away: String(r.away),
    scheduledAt: Number(r.scheduled_at),
    status: r.status as MatchStatus,
    scoreHome: n(r.score_home),
    scoreAway: n(r.score_away),
    pensHome: n(r.pens_home),
    pensAway: n(r.pens_away),
    winner: (r.winner as string) ?? null,
    simulated: !!r.simulated,
    lines: JSON.parse(String(r.lines ?? '[]')),
    startedAt: n(r.started_at),
    endedAt: n(r.ended_at),
    announced: !!r.announced,
  };
}

/** Embaralha com o rng dado (Fisher–Yates). */
function shuffle<T>(xs: T[], rng: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Número estável por texto (sorteio do último desempate: o mesmo evento dá sempre a mesma ordem). */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Por que a posição não cabe na equipe (null = cabe): 5 vagas de linha e 1 exclusiva de goleiro.
 * Quem já estava inscrito continua; a cota só vale para quem entra.
 */
export function slotProblem(t: Pick<TeamView, 'full' | 'lineFull' | 'keeperFull'>, position: 'linha' | 'goleiro'): string | null {
  if (t.full) return `já está cheia (${EVENT_RULES.teamMax}/${EVENT_RULES.teamMax})`;
  if (position === 'goleiro' && t.keeperFull) return 'já tem goleiro';
  if (position === 'linha' && t.lineFull) return `já tem ${EVENT_RULES.lineMax} na linha (a vaga que sobra é só de goleiro)`;
  return null;
}

export const emptyLine = (): EventStatLine => ({ goals: 0, assists: 0, shots: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 });

export function createEventStore(d: EventDeps) {
  const { db, tx, now } = d;

  const get = (id: number): EventRow | null => {
    const r = db.prepare('SELECT * FROM event WHERE id = ?').get(id) as Raw | undefined;
    return r ? toEvent(r) : null;
  };
  const saveData = (id: number, data: EventData) => db.prepare('UPDATE event SET data = ? WHERE id = ?').run(JSON.stringify(data), id);
  const setStatus = (id: number, status: EventStatus) => db.prepare('UPDATE event SET status = ? WHERE id = ?').run(status, id);

  function entries(eventId: number): EntryRow[] {
    const rows = db.prepare('SELECT discord_id, team, joined_at FROM event_entry WHERE event_id = ? ORDER BY joined_at, rowid').all(eventId) as Raw[];
    const chars = d.getChars(rows.map((r) => String(r.discord_id)));
    return rows.map((r) => {
      const c = chars.get(String(r.discord_id));
      return { discordId: String(r.discord_id), team: String(r.team), joinedAt: Number(r.joined_at), name: c?.name ?? 'Jogador', position: c?.position ?? 'linha', level: c?.level ?? 1 };
    });
  }

  function teams(eventId: number): TeamView[] {
    const ev = get(eventId);
    const all = entries(eventId);
    const counts = REGIONAL_TEAMS.map((t) => all.filter((e) => e.team === t.id).length);
    const min = Math.min(...counts);
    const maxDiff = ev?.cfg.maxDiff ?? 0;
    return REGIONAL_TEAMS.map((team, i) => {
      const members = all.filter((e) => e.team === team.id);
      const keepers = members.filter((m) => m.position === 'goleiro').length;
      const line = members.length - keepers;
      const lineFull = line >= EVENT_RULES.lineMax;
      const keeperFull = keepers >= EVENT_RULES.keeperMax;
      return {
        team,
        members,
        captain: members[0] ?? null,
        line,
        keepers,
        lineFull,
        keeperFull,
        full: lineFull && keeperFull,
        locked: maxDiff > 0 && counts[i] - min >= maxDiff,
      };
    });
  }

  function entryOf(eventId: number, discordId: string): EntryRow | null {
    return entries(eventId).find((e) => e.discordId === discordId) ?? null;
  }

  // ---------- escalação ----------

  /** Vaga vazia recebe o bot da escola daquela posição (ou, se ele já joga em outra, um bot livre que caiba). */
  function fillBots(l: Lineup, team: string): Lineup {
    const pool = schoolBots(team);
    const used = new Set(Object.values(l).filter(isBotRef));
    const put = (s: string, pick: (b: (typeof pool)[number]) => boolean) => {
      const b = pool.find((x) => pick(x) && !used.has(BOT_PREFIX + x.id));
      if (b) used.add((l[s] = BOT_PREFIX + b.id));
    };
    for (const s of ALL_SLOTS) if (!l[s]) put(s, (b) => b.slot === s);
    for (const s of ALL_SLOTS) if (!l[s]) put(s, (b) => (b.slot === 'G') === (s === 'G'));
    return l;
  }

  /** Escalação padrão: goleiro no gol, o resto pela ordem de inscrição nas posições de linha, bots nas vagas. */
  function autoLineup(members: EntryRow[], team: string): Lineup {
    const out: Lineup = Object.fromEntries(ALL_SLOTS.map((s) => [s, null]));
    const gk = members.find((m) => m.position === 'goleiro');
    if (gk) out.G = gk.discordId;
    const line = members.filter((m) => m.position === 'linha');
    LINE_SLOTS.forEach((s, i) => (out[s] = line[i]?.discordId ?? null));
    return fillBots(out, team);
  }

  /** Quem pode ficar na escalação da equipe: inscritos e bots da própria escola. */
  const validOwner = (team: string, ids: Set<string>) => (v: string | null) => !!v && (isBotRef(v) ? getSchoolBot(botRefId(v))?.school === team : ids.has(v));

  function lineupOf(eventId: number, team: string): Lineup {
    const r = db.prepare('SELECT data FROM event_lineup WHERE event_id = ? AND team = ?').get(eventId, team) as Raw | undefined;
    const members = entries(eventId).filter((e) => e.team === team);
    if (!r) return autoLineup(members, team);
    // quem saiu da equipe some da escalação; vaga vazia vira o bot da posição
    const ok = validOwner(team, new Set(members.map((m) => m.discordId)));
    const data = JSON.parse(String(r.data)) as Lineup;
    const seen = new Set<string>();
    return fillBots(
      Object.fromEntries(
        ALL_SLOTS.map((s) => {
          const v = data[s] ?? null;
          if (!ok(v) || seen.has(v!)) return [s, null];
          seen.add(v!);
          return [s, v];
        }),
      ),
      team,
    );
  }

  const saveLineup = (eventId: number, team: string, l: Lineup) =>
    db.prepare('INSERT INTO event_lineup (event_id, team, data) VALUES (?, ?, ?) ON CONFLICT(event_id, team) DO UPDATE SET data = excluded.data').run(eventId, team, JSON.stringify(l));

  /** Posições iniciais da equipe (as do capitão ou o padrão do campo oficial). */
  function spotsOf(eventId: number, team: string): Spots {
    const r = db.prepare('SELECT data FROM event_spots WHERE event_id = ? AND team = ?').get(eventId, team) as Raw | undefined;
    const data = r ? (JSON.parse(String(r.data)) as Spots) : null;
    return data && !spotsProblem(data, EVENT_RULES.mode) ? data : defaultSpots(EVENT_RULES.mode);
  }

  function saveSpots(eventId: number, team: string, spots: Spots) {
    if (sameSpots(spots, defaultSpots(EVENT_RULES.mode))) db.prepare('DELETE FROM event_spots WHERE event_id = ? AND team = ?').run(eventId, team);
    else db.prepare('INSERT INTO event_spots (event_id, team, data) VALUES (?, ?, ?) ON CONFLICT(event_id, team) DO UPDATE SET data = excluded.data').run(eventId, team, JSON.stringify(spots));
  }

  /** Por que `by` não pode mexer no time agora (null = pode). Vale para a escalação e para as posições. */
  function captainProblem(eventId: number, teamId: string, by: string, staff: boolean, what: string): string | null {
    const ev = get(eventId);
    if (!ev || (ev.status !== 'grupos' && ev.status !== 'mata')) return `${what} abre quando as inscrições fecham.`;
    const tv = teams(eventId).find((t) => t.team.id === teamId);
    if (!tv) return 'Equipe inválida.';
    if (!staff && tv.captain?.discordId !== by) return `Só o capitão mexe ${what === 'A escalação' ? 'na escalação' : 'nas posições'}.`;
    if (matches(eventId).some((m) => m.status === 'jogando' && (m.home === teamId || m.away === teamId))) return 'A equipe está em campo agora: espere o apito final.';
    return null;
  }

  // ---------- partidas ----------

  const matches = (eventId: number): EventMatch[] => (db.prepare('SELECT * FROM event_match WHERE event_id = ? ORDER BY scheduled_at, id').all(eventId) as Raw[]).map(toMatch);
  const match = (id: number): EventMatch | null => {
    const r = db.prepare('SELECT * FROM event_match WHERE id = ?').get(id) as Raw | undefined;
    return r ? toMatch(r) : null;
  };
  const insertMatch = (eventId: number, stage: EventStage, round: number, home: string, away: string, at: number) =>
    Number(db.prepare("INSERT INTO event_match (event_id, stage, round, home, away, scheduled_at, status) VALUES (?, ?, ?, ?, ?, ?, 'agendada')").run(eventId, stage, round, home, away, at).lastInsertRowid);

  function standings(eventId: number, group: 'A' | 'B'): StandingRow[] {
    const ev = get(eventId);
    const ids = ev?.data.groups?.[group] ?? [];
    const done = matches(eventId).filter((m) => m.stage === group && m.status === 'encerrada');
    const rows = new Map<string, StandingRow>(ids.map((t) => [t, { team: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0 }]));
    for (const m of done) {
      const h = rows.get(m.home)!;
      const a = rows.get(m.away)!;
      const sh = m.scoreHome ?? 0;
      const sa = m.scoreAway ?? 0;
      for (const [r, f, g] of [[h, sh, sa], [a, sa, sh]] as const) {
        r.played++;
        r.gf += f;
        r.ga += g;
        r.gd = r.gf - r.ga;
        if (f > g) (r.won++, (r.pts += 3));
        else if (f === g) (r.drawn++, (r.pts += 1));
        else r.lost++;
      }
    }
    // confronto direto: pontos nos jogos entre os dois
    const h2h = (x: string, y: string) => {
      let px = 0;
      let py = 0;
      for (const m of done.filter((m) => (m.home === x && m.away === y) || (m.home === y && m.away === x))) {
        const fx = m.home === x ? m.scoreHome! : m.scoreAway!;
        const fy = m.home === y ? m.scoreHome! : m.scoreAway!;
        if (fx > fy) px += 3;
        else if (fy > fx) py += 3;
        else (px++, py++);
      }
      return py - px;
    };
    return [...rows.values()].sort(
      (a, b) => b.pts - a.pts || b.won - a.won || b.gd - a.gd || b.gf - a.gf || h2h(a.team, b.team) || a.ga - b.ga || hash(`${eventId}:${a.team}`) - hash(`${eventId}:${b.team}`),
    );
  }

  /** Quem joga ao vivo nesta partida (escalações das duas equipes; null = bot). */
  function matchLineups(m: EventMatch): { home: Lineup; away: Lineup } {
    return { home: lineupOf(m.eventId, m.home), away: lineupOf(m.eventId, m.away) };
  }

  const humansIn = (eventId: number, team: string) => entries(eventId).filter((e) => e.team === team).length;

  // ---------- fim do evento ----------

  function placementsOf(eventId: number): Record<string, Placement> {
    const all = matches(eventId);
    const out: Record<string, Placement> = Object.fromEntries(REGIONAL_TEAMS.map((t) => [t.id, 'grupos' as Placement]));
    for (const m of all.filter((m) => m.stage === 'semi')) {
      out[m.home] = 'semi';
      out[m.away] = 'semi';
    }
    const final = all.find((m) => m.stage === 'final' && m.status === 'encerrada');
    if (final?.winner) {
      out[final.winner] = 'campeao';
      out[final.winner === final.home ? final.away : final.home] = 'vice';
    }
    return out;
  }

  /** Estatísticas somadas por jogador no evento (todas as partidas encerradas). */
  function playerTotals(eventId: number, stage?: EventStage): { discordId: string; name: string; team: string; stats: EventStatLine; matches: number }[] {
    const by = new Map<string, { discordId: string; name: string; team: string; stats: EventStatLine; matches: number }>();
    for (const m of matches(eventId).filter((m) => m.status === 'encerrada' && (!stage || m.stage === stage))) {
      for (const l of m.lines) {
        if (!l.discordId) continue;
        const t = by.get(l.discordId) ?? { discordId: l.discordId, name: l.name, team: l.team, stats: emptyLine(), matches: 0 };
        for (const k of Object.keys(t.stats) as (keyof EventStatLine)[]) t.stats[k] += l.stats[k] ?? 0;
        t.matches++;
        t.team = l.team; // trocou de escola no meio do evento: vale a última
        by.set(l.discordId, t);
      }
    }
    return [...by.values()];
  }

  /** Notas das partidas encerradas: cada um contra todos (bots também) que jogaram na mesma posição neste evento. */
  function matchNotes(eventId: number): { match: EventMatch; line: PlayerLine; note: number }[] {
    const done = matches(eventId).filter((m) => m.status === 'encerrada');
    const peers: Record<string, number[]> = {};
    for (const m of done) for (const l of m.lines) (peers[l.slot] ??= []).push(performanceScore(l.stats));
    return done.flatMap((match) =>
      match.lines.map((line) => ({ match, line, note: matchNote(line.slot, line.stats, !match.winner ? 'draw' : match.winner === line.team ? 'win' : 'loss', peers[line.slot]) })),
    );
  }

  /** Melhor em campo de uma partida encerrada (jogador ou bot); null se ninguém fez nada. */
  function bestOf(m: EventMatch): PlayerLine | null {
    const top = matchNotes(m.eventId)
      .filter((x) => x.match.id === m.id && performanceScore(x.line.stats) > 0)
      .sort((a, b) => b.note - a.note || performanceScore(b.line.stats) - performanceScore(a.line.stats))[0];
    return top?.line ?? null;
  }

  /** Prêmios individuais: o melhor em cada critério (só com valor acima de zero). */
  function computeAwards(eventId: number): { award: AwardId; discordId: string; team: string; value: number }[] {
    const tot = playerTotals(eventId);
    const out: { award: AwardId; discordId: string; team: string; value: number }[] = [];
    const best = (award: AwardId, list: typeof tot, score: (s: EventStatLine) => number) => {
      const top = [...list].sort((a, b) => score(b.stats) - score(a.stats) || performanceScore(b.stats) - performanceScore(a.stats) || a.discordId.localeCompare(b.discordId))[0];
      if (top && score(top.stats) > 0) out.push({ award, discordId: top.discordId, team: top.team, value: Math.round(score(top.stats) * 10) / 10 });
    };
    // MVP e Destaque da Final: nota comparada por posição, senão só atacante ganharia
    const notes = matchNotes(eventId).filter((x) => x.line.discordId);
    const byNote = (award: AwardId, list: typeof tot, noteOf: (id: string) => number) => {
      const top = list
        .filter((p) => performanceScore(p.stats) > 0)
        .map((p) => ({ p, note: noteOf(p.discordId) }))
        .sort((a, b) => b.note - a.note || performanceScore(b.p.stats) - performanceScore(a.p.stats) || a.p.discordId.localeCompare(b.p.discordId))[0];
      if (top) out.push({ award, discordId: top.p.discordId, team: top.p.team, value: Math.round(top.note * 10) / 10 });
    };
    best('artilheiro', tot, (s) => s.goals);
    best('garcom', tot, (s) => s.assists);
    byNote('mvp', tot, (id) => eventNote(notes.filter((x) => x.line.discordId === id).map((x) => x.note)));
    best('muralha', tot, defenseScore);
    byNote('destaque_final', playerTotals(eventId, 'final'), (id) => notes.find((x) => x.line.discordId === id && x.match.stage === 'final')?.note ?? 0);
    return out;
  }

  function rewardOf(r: EventReward, rng: () => number) {
    const items = r.item ? [rollItem(rng, GEAR_SLOTS[Math.floor(rng() * (GEAR_SLOTS.length - 1))], r.item)] : [];
    return { coins: r.coins, xp: r.xp, shards: r.shards ?? 0, items };
  }

  /** Paga colocação + prêmios para cada inscrito (uma vez: só roda na troca de status para encerrado). */
  function payout(ev: EventRow, rng: () => number): PayoutLine[] {
    const place = placementsOf(ev.id);
    const awards = computeAwards(ev.id);
    const champion = Object.entries(place).find(([, p]) => p === 'campeao')?.[0];
    const out: PayoutLine[] = [];
    const t = now();
    for (const e of entries(ev.id)) {
      const placement = place[e.team] ?? 'grupos';
      const mine = awards.filter((a) => a.discordId === e.discordId).map((a) => a.award);
      if (e.team === champion) mine.unshift('campeao');
      const parts = [rewardOf(PLACEMENT_REWARD[placement], rng), ...mine.map((a) => rewardOf(AWARDS[a].reward, rng))];
      const line: PayoutLine = { discordId: e.discordId, team: e.team, placement, awards: mine, coins: 0, xp: 0, shards: 0, items: [] };
      for (const p of parts) {
        line.coins += p.coins;
        line.xp += p.xp;
        line.shards += p.shards;
        line.items.push(...p.items);
      }
      const why = `Jogos Regionais #${ev.id}`;
      d.grantGoods(e.discordId, { coins: line.coins, items: line.items }, why);
      if (line.xp) d.grantXp(e.discordId, line.xp, `evento:${ev.id}:${e.discordId}`, why);
      if (line.shards) d.grantShards(e.discordId, line.shards, why);
      d.countOfficial(e.discordId, `regionais-${ev.id}`);
      d.reachArea(e.discordId, 'bluelock');
      for (const a of mine) db.prepare('INSERT OR IGNORE INTO event_award (event_id, discord_id, award, team, created_at) VALUES (?, ?, ?, ?, ?)').run(ev.id, e.discordId, a, e.team, t);
      out.push(line);
    }
    return out;
  }

  /** Bot da escola na escalação, com o nível dos bots daquela equipe. */
  function botRoster(ref: string, level: number): RosterData | null {
    const b = getSchoolBot(botRefId(ref));
    if (!b) return null;
    const r = schoolBotRoster(b, level);
    return { ...r, gearFx: { folegoRegen: 0, fluxoGanho: 0, sprintCusto: 0, cdReduce: 0, uniques: [] }, portrait: r.portrait ?? null };
  }

  const lastAt = (ms: EventMatch[]) => Math.max(0, ...ms.map((m) => m.scheduledAt));
  const windowMs = (ev: EventRow | null) => (ev?.cfg.startHour != null ? (ev.cfg.windowMin ?? 0) * 60_000 : 0);
  /** 1ª rodada: a espera depois do fim das inscrições; com janela, na abertura seguinte a ela. */
  const firstRound = (ev: EventRow, from: number) => {
    if (ev.cfg.firstAt != null && ev.cfg.firstAt >= from) return ev.cfg.firstAt;
    const at = from + ev.cfg.firstMatchMin * 60_000;
    return windowMs(ev) ? nextPlay(at, ev.cfg.startHour!) : at;
  };
  /** Rodada seguinte; com janela (uma por dia), volta sempre para a hora de abertura, mesmo se a anterior foi antecipada. */
  const roundAfter = (ev: EventRow, at: number) => {
    const gap = ev.cfg.roundGapMin * 60_000;
    return windowMs(ev) ? nextPlay(at + gap / 2, ev.cfg.startHour!) : at + gap;
  };
  /** Próxima fase: no mínimo 10 minutos (a sala abre na hora) e nunca antes do horário normal da rodada seguinte. */
  const nextSlot = (ev: EventRow, prev: EventMatch[]) => {
    const soon = now() + EVENT_RULES.roomOpensMs;
    const at = roundAfter(ev, lastAt(prev));
    return at >= soon ? at : windowMs(ev) ? nextPlay(soon, ev.cfg.startHour!) : soon;
  };

  const store = {
    /** Evento em andamento (inscrições, grupos ou mata-mata). */
    active(): EventRow | null {
      const r = db.prepare(`SELECT * FROM event WHERE status IN ('inscricoes','grupos','mata') ORDER BY id DESC LIMIT 1`).get() as Raw | undefined;
      return r ? toEvent(r) : null;
    },
    /** Último evento (mesmo encerrado): para a tela depois do fim. */
    latest(): EventRow | null {
      const r = db.prepare(`SELECT * FROM event WHERE status != 'cancelado' ORDER BY id DESC LIMIT 1`).get() as Raw | undefined;
      return r ? toEvent(r) : null;
    },
    get,

    create(o: { kind?: EventKind; channelId: string | null; registrationMin?: number; firstMatchMin?: number; roundGapMin?: number; maxDiff?: number; startHour?: number; endHour?: number }): EvResult<{ event: EventRow }> {
      return tx(() => {
        if (store.active()) return { ok: false as const, error: 'Já existe um evento em andamento. Encerre ou cancele antes de criar outro.' };
        const D = EVENT_RULES.defaults;
        // janela só com uma rodada por dia; quem pede espera ou intervalo próprios (sem dizer a hora) quer horário exato
        const asked = o.startHour != null || o.endHour != null;
        const daily = (o.roundGapMin ?? D.roundGapMin) === 24 * 60;
        const startHour = daily && (asked || (o.firstMatchMin == null && o.roundGapMin == null)) ? o.startHour ?? D.startHour : null;
        const endHour = o.endHour ?? D.endHour;
        if (asked && !daily) return { ok: false as const, error: 'A janela de horário só funciona com uma rodada por dia (intervalo de 1440 min).' };
        if (startHour != null && endHour <= startHour) return { ok: false as const, error: 'A hora limite precisa ser depois da hora de início.' };
        const cfg: EventCfg = {
          firstMatchMin: Math.max(0, o.firstMatchMin ?? D.firstMatchMin),
          roundGapMin: Math.max(5, o.roundGapMin ?? D.roundGapMin),
          maxDiff: Math.max(0, o.maxDiff ?? D.maxDiff),
          startHour,
          windowMin: startHour == null ? 0 : (endHour - startHour) * 60,
          halfMs: EVENT_RULES.halfMs,
          intervalMs: EVENT_RULES.intervalMs,
        };
        const t = now();
        // sem tempos próprios: 1ª rodada no dia seguinte, na hora da janela; inscrições até o sorteio
        const plan = startHour != null && o.registrationMin == null && o.firstMatchMin == null ? defaultSchedule(t, startHour) : null;
        if (plan) cfg.firstAt = plan.firstAt;
        const closesAt = plan?.closesAt ?? t + Math.max(1, o.registrationMin ?? D.registrationMin) * 60_000;
        const id = Number(
          db.prepare("INSERT INTO event (kind, status, channel_id, closes_at, cfg, data, created_at) VALUES (?, 'inscricoes', ?, ?, ?, '{}', ?)").run(o.kind ?? 'regionais', o.channelId, closesAt, JSON.stringify(cfg), t).lastInsertRowid,
        );
        return { ok: true as const, event: get(id)! };
      });
    },

    /**
     * Muda o horário da 1ª rodada. Com inscrições abertas, elas passam a fechar `drawBeforeMin` antes; depois do
     * sorteio, as três rodadas dos grupos andam junto (só enquanto nenhuma partida começou). Com janela diária, a hora
     * pedida vira a nova hora de abertura de todas as rodadas.
     */
    reschedule(eventId: number, firstAt: number): EvResult<{ event: EventRow; times: number[] }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || (ev.status !== 'inscricoes' && ev.status !== 'grupos')) return { ok: false as const, error: 'Só dá para mudar a 1ª rodada antes ou logo depois do sorteio.' };
        const t = now();
        if (firstAt < t + EVENT_RULES.roomOpensMs) return { ok: false as const, error: 'O novo horário precisa ser pelo menos 10 minutos no futuro.' };
        const groupMs = matches(eventId).filter((m) => m.stage === 'A' || m.stage === 'B');
        if (groupMs.some((m) => m.status !== 'agendada')) return { ok: false as const, error: 'A fase de grupos já começou: não dá para mudar a 1ª rodada.' };
        const cfg: EventCfg = { ...ev.cfg, firstAt };
        if (windowMs(ev)) {
          const hour = Number(new Intl.DateTimeFormat('en-CA', { timeZone: timeZone(), hour: '2-digit', hourCycle: 'h23' }).format(new Date(firstAt)));
          if (hour * 60 + (cfg.windowMin ?? 0) > 24 * 60) return { ok: false as const, error: `Com a janela de ${(cfg.windowMin ?? 0) / 60} h, a sala precisa abrir até as ${24 - (cfg.windowMin ?? 0) / 60}h.` };
          cfg.startHour = hour;
        }
        db.prepare('UPDATE event SET cfg = ? WHERE id = ?').run(JSON.stringify(cfg), eventId);
        let next = get(eventId)!;
        const times: number[] = [];
        if (next.status === 'inscricoes') {
          const D = EVENT_RULES.defaults;
          db.prepare('UPDATE event SET closes_at = ? WHERE id = ?').run(Math.max(t + 60_000, firstAt - D.drawBeforeMin * 60_000), eventId);
          times.push(firstAt);
        } else {
          let at = firstAt;
          for (const r of [1, 2, 3]) {
            if (r > 1) at = roundAfter(next, at);
            db.prepare("UPDATE event_match SET scheduled_at = ? WHERE event_id = ? AND stage IN ('A','B') AND round = ?").run(at, eventId, r);
            times.push(at);
          }
          // chamadas antigas não valem para os horários novos
          next.data.pinged = [];
          next.data.reminded = [];
          saveData(eventId, next.data);
        }
        next = get(eventId)!;
        return { ok: true as const, event: next, times };
      });
    },

    /** Pausa nova com o evento em andamento: as rodadas ainda não jogadas saem dos dias de pausa, sem trocar de ordem. Devolve quantas partidas mudaram. */
    skipPauses(eventId: number): number {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || !windowMs(ev)) return 0;
        const pending = matches(eventId).filter((m) => m.status === 'agendada');
        let last = 0;
        let moved = 0;
        for (const from of [...new Set(pending.map((m) => m.scheduledAt))].sort((a, b) => a - b)) {
          let at = from;
          if (EVENT_RULES.pauses.includes(dayKey(at))) at = nextPlay(at, ev.cfg.startHour!);
          if (at <= last) at = roundAfter(ev, last);
          last = at;
          if (at === from) continue;
          for (const m of pending.filter((x) => x.scheduledAt === from)) moved += Number(db.prepare('UPDATE event_match SET scheduled_at = ? WHERE id = ?').run(at, m.id).changes);
        }
        return moved;
      });
    },

    setMessage(id: number, channelId: string, messageId: string) {
      db.prepare('UPDATE event SET channel_id = ?, message_id = ? WHERE id = ?').run(channelId, messageId, id);
    },

    patchData(id: number, fn: (d: EventData) => void) {
      tx(() => {
        const ev = get(id);
        if (!ev) return;
        fn(ev.data);
        saveData(id, ev.data);
      });
    },

    entries,
    entryOf,
    teams,

    /** Inscreve (ou troca de equipe). Uma inscrição por evento; trocar faz perder a vez de capitão. */
    join(eventId: number, discordId: string, teamId: string): EvResult<{ team: RegionalTeam; captain: boolean; from: string | null }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || ev.status !== 'inscricoes' || now() >= ev.closesAt) return { ok: false as const, error: 'As inscrições deste evento estão encerradas.' };
        if (!d.getChar(discordId)) return { ok: false as const, error: 'Você precisa de uma ficha aprovada para se inscrever.' };
        const other = d.elsewhere?.(discordId);
        if (other) return { ok: false as const, error: other };
        const team = getRegionalTeam(teamId);
        if (!team) return { ok: false as const, error: 'Equipe inválida.' };
        const cur = entryOf(eventId, discordId);
        if (cur?.team === teamId) return { ok: false as const, error: `Você já está na ${team.name}.` };
        // a trava olha a distribuição sem você (trocar não pode furar a trava)
        if (cur) db.prepare('DELETE FROM event_entry WHERE event_id = ? AND discord_id = ?').run(eventId, discordId);
        const view = teams(eventId).find((t) => t.team.id === teamId)!;
        const slot = slotProblem(view, d.getChar(discordId)!.position);
        const problem = slot ? `A ${team.name} ${slot}.` : view.locked ? `A ${team.name} está travada pelo balanceamento até as outras equipes encherem um pouco.` : null;
        if (problem) {
          if (cur) db.prepare('INSERT INTO event_entry (event_id, discord_id, team, joined_at) VALUES (?, ?, ?, ?)').run(eventId, discordId, cur.team, cur.joinedAt);
          return { ok: false as const, error: problem };
        }
        db.prepare('INSERT INTO event_entry (event_id, discord_id, team, joined_at) VALUES (?, ?, ?, ?)').run(eventId, discordId, teamId, now());
        return { ok: true as const, team, captain: view.members.length === 0, from: cur?.team ?? null };
      });
    },

    leave(eventId: number, discordId: string): EvResult<{ team: string; newCaptain: EntryRow | null }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || ev.status !== 'inscricoes') return { ok: false as const, error: 'Depois do fim das inscrições não dá para sair (um bot assume se você faltar).' };
        const cur = entryOf(eventId, discordId);
        if (!cur) return { ok: false as const, error: 'Você não está inscrito.' };
        db.prepare('DELETE FROM event_entry WHERE event_id = ? AND discord_id = ?').run(eventId, discordId);
        const view = teams(eventId).find((t) => t.team.id === cur.team)!;
        return { ok: true as const, team: cur.team, newCaptain: view.captain };
      });
    },

    /**
     * Staff troca dois inscritos de equipe com o evento em andamento. Cada um herda a ordem de inscrição do outro
     * (a capitania não muda de vaga) e o lugar dele na escalação. Só entre quem joga na mesma função.
     */
    swapPlayers(eventId: number, a: string, b: string): EvResult<{ a: EntryRow; b: EntryRow }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || (ev.status !== 'grupos' && ev.status !== 'mata')) return { ok: false as const, error: 'A troca vale com o evento em andamento.' };
        const x = entryOf(eventId, a);
        const y = entryOf(eventId, b);
        if (!x || !y) return { ok: false as const, error: 'Os dois precisam estar inscritos.' };
        if (x.team === y.team) return { ok: false as const, error: 'Os dois já são da mesma equipe.' };
        if (x.position !== y.position) return { ok: false as const, error: 'Goleiro só troca com goleiro.' };
        const lineups = [x.team, y.team].map((team) => [team, lineupOf(eventId, team)] as const);
        const move = db.prepare('UPDATE event_entry SET team = ?, joined_at = ? WHERE event_id = ? AND discord_id = ?');
        move.run(y.team, y.joinedAt, eventId, a);
        move.run(x.team, x.joinedAt, eventId, b);
        for (const [team, l] of lineups) saveLineup(eventId, team, Object.fromEntries(Object.entries(l).map(([s, id]) => [s, id === a ? b : id === b ? a : id])));
        return { ok: true as const, a: entryOf(eventId, a)!, b: entryOf(eventId, b)! };
      });
    },

    /**
     * Staff tira um inscrito com o evento em andamento. A capitania passa sozinha para o próximo na ordem de inscrição,
     * e a vaga na escalação fica com um bot da escola até o capitão mexer.
     */
    removePlayer(eventId: number, discordId: string): EvResult<{ team: string; captain: EntryRow | null }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || (ev.status !== 'grupos' && ev.status !== 'mata')) return { ok: false as const, error: 'A retirada vale com o evento em andamento.' };
        const cur = entryOf(eventId, discordId);
        if (!cur) return { ok: false as const, error: 'A pessoa não está inscrita.' };
        // grava a escalação sem a pessoa: os outros ficam onde estavam
        const l = lineupOf(eventId, cur.team);
        db.prepare('DELETE FROM event_entry WHERE event_id = ? AND discord_id = ?').run(eventId, discordId);
        saveLineup(eventId, cur.team, fillBots(Object.fromEntries(Object.entries(l).map(([s, id]) => [s, id === discordId ? null : id])), cur.team));
        return { ok: true as const, team: cur.team, captain: teams(eventId).find((t) => t.team.id === cur.team)!.captain };
      });
    },

    /**
     * Staff põe alguém de fora no lugar de um inscrito, com o evento em andamento. Quem entra fica com a posição na
     * escalação e vai para o fim da ordem de inscrição: se quem saiu era o capitão, a vez passa para o próximo.
     */
    replacePlayer(eventId: number, out: string, into: string): EvResult<{ team: string; captain: EntryRow | null }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || (ev.status !== 'grupos' && ev.status !== 'mata')) return { ok: false as const, error: 'A substituição vale com o evento em andamento.' };
        const cur = entryOf(eventId, out);
        if (!cur) return { ok: false as const, error: 'Quem sai não está inscrito.' };
        const c = d.getChar(into);
        if (!c) return { ok: false as const, error: 'Quem entra precisa de uma ficha aprovada.' };
        if (entryOf(eventId, into)) return { ok: false as const, error: 'Quem entra já está em uma equipe.' };
        const other = d.elsewhere?.(into);
        if (other) return { ok: false as const, error: other };
        if (c.position !== cur.position) return { ok: false as const, error: 'Goleiro só troca com goleiro.' };
        const l = lineupOf(eventId, cur.team);
        db.prepare('DELETE FROM event_entry WHERE event_id = ? AND discord_id = ?').run(eventId, out);
        db.prepare('INSERT INTO event_entry (event_id, discord_id, team, joined_at) VALUES (?, ?, ?, ?)').run(eventId, into, cur.team, now());
        saveLineup(eventId, cur.team, Object.fromEntries(Object.entries(l).map(([s, id]) => [s, id === out ? into : id])));
        return { ok: true as const, team: cur.team, captain: teams(eventId).find((t) => t.team.id === cur.team)!.captain };
      });
    },

    /** Fecha as inscrições: sorteia os grupos, monta a agenda dos grupos e as escalações padrão. */
    close(eventId: number, rng: () => number = Math.random): EvResult<{ event: EventRow }> {
      return tx(() => {
        const ev = get(eventId);
        if (!ev || ev.status !== 'inscricoes') return { ok: false as const, error: 'Este evento não está com inscrições abertas.' };
        const order = shuffle(REGIONAL_TEAMS.map((t) => t.id), rng);
        const groups = { A: order.slice(0, 4), B: order.slice(4) };
        const t = now();
        let at = firstRound(ev, t);
        GROUP_ROUNDS.forEach((pairs, r) => {
          if (r) at = roundAfter(ev, at);
          for (const g of ['A', 'B'] as const) for (const [h, a] of pairs) insertMatch(eventId, g, r + 1, groups[g][h], groups[g][a], at);
        });
        for (const tv of teams(eventId)) saveLineup(eventId, tv.team.id, autoLineup(tv.members, tv.team.id));
        db.prepare("UPDATE event SET status = 'grupos', closes_at = MIN(closes_at, ?) WHERE id = ?").run(t, eventId);
        ev.data.groups = groups;
        saveData(eventId, ev.data);
        return { ok: true as const, event: get(eventId)! };
      });
    },

    /** Duração da janela em ms (0 = horário exato). */
    windowMs,
    /** Abertura da 1ª rodada (prevista durante as inscrições). */
    firstRoundAt: (ev: EventRow) => firstRound(ev, ev.closesAt),
    /** Quando a sala abre e até quando a partida precisa começar (sem janela: 10 min antes e o próprio horário). */
    timing(m: EventMatch): { window: boolean; opensAt: number; deadline: number } {
      const w = windowMs(get(m.eventId));
      return { window: w > 0, opensAt: w ? m.scheduledAt : m.scheduledAt - EVENT_RULES.roomOpensMs, deadline: m.scheduledAt + w };
    },

    lineupOf,
    matchLineups,

    /**
     * Capitão (ou staff) põe alguém numa posição: um inscrito, um bot da escola (`bot:<id>`) ou null (o bot da
     * posição). Goleiro só no gol e o gol só para goleiro. Se ele já estava em outra posição, troca com quem
     * ocupava a nova (quando cabe) ou deixa a antiga para o bot da posição.
     */
    setLineup(eventId: number, teamId: string, slot: string, discordId: string | null, by: string, staff = false): EvResult<{ lineup: Lineup }> {
      return tx(() => {
        const problem = captainProblem(eventId, teamId, by, staff, 'A escalação');
        if (problem) return { ok: false as const, error: problem };
        if (!ALL_SLOTS.includes(slot)) return { ok: false as const, error: 'Posição inválida.' };
        const tv = teams(eventId).find((t) => t.team.id === teamId)!;
        const l = lineupOf(eventId, teamId);
        if (discordId) {
          const bot = isBotRef(discordId) ? getSchoolBot(botRefId(discordId)) : null;
          const who = bot ? null : tv.members.find((m) => m.discordId === discordId);
          if (isBotRef(discordId) ? bot?.school !== teamId : !who) return { ok: false as const, error: isBotRef(discordId) ? 'Esse bot não é da escola.' : 'Essa pessoa não é da equipe.' };
          const keeper = bot ? bot.slot === 'G' : who!.position === 'goleiro';
          if ((slot === 'G') !== keeper) return { ok: false as const, error: slot === 'G' ? 'Só goleiro joga no gol.' : 'Goleiro só joga no gol.' };
          const old = Object.keys(l).find((s) => l[s] === discordId) ?? null;
          const occupant = l[slot];
          if (old) l[old] = occupant && old !== 'G' && slot !== 'G' ? occupant : null;
        }
        l[slot] = discordId;
        saveLineup(eventId, teamId, l);
        return { ok: true as const, lineup: lineupOf(eventId, teamId) };
      });
    },

    spotsOf,

    /** Capitão (ou staff) leva um lugar de linha para outra casa; casa ocupada por companheiro = os dois trocam. */
    setSpot(eventId: number, teamId: string, slot: string, to: Cell, by: string, staff = false): EvResult<{ spots: Spots; swapped: string | null }> {
      return tx(() => {
        const problem = captainProblem(eventId, teamId, by, staff, 'A mudança de posições');
        if (problem) return { ok: false as const, error: problem };
        const r = moveSpot(spotsOf(eventId, teamId), slot, to, EVENT_RULES.mode);
        if (r.ok) saveSpots(eventId, teamId, r.spots);
        return r;
      });
    },

    /** Capitão (ou staff) aplica uma formação pronta ('padrao' desfaz tudo). */
    setSpotPreset(eventId: number, teamId: string, presetId: string, by: string, staff = false): EvResult<{ spots: Spots }> {
      return tx(() => {
        const problem = captainProblem(eventId, teamId, by, staff, 'A mudança de posições');
        if (problem) return { ok: false as const, error: problem };
        const preset = SPOT_PRESETS.find((x) => x.id === presetId);
        if (!preset) return { ok: false as const, error: 'Formação inválida.' };
        saveSpots(eventId, teamId, preset.spots);
        return { ok: true as const, spots: preset.spots };
      });
    },

    matches,
    match,
    standings,
    humansIn,

    /** Próxima partida (ou a que está rolando) da equipe. */
    nextMatchOf(eventId: number, team: string): EventMatch | null {
      return matches(eventId).find((m) => m.status !== 'encerrada' && (m.home === team || m.away === team)) ?? null;
    },

    /** Quem chegar primeiro (Activity no apito, ou o bot simulando) fica com a partida. */
    claim(matchId: number): boolean {
      return db.prepare("UPDATE event_match SET status = 'jogando', started_at = ? WHERE id = ? AND status = 'agendada'").run(now(), matchId).changes === 1;
    },

    /** Grava o resultado (uma vez). No mata-mata, empate exige pênaltis. */
    finish(matchId: number, r: { scoreHome: number; scoreAway: number; pens?: { home: number; away: number } | null; lines: PlayerLine[]; simulated: boolean }): EvResult<{ match: EventMatch }> {
      return tx(() => {
        const m = match(matchId);
        if (!m || m.status === 'encerrada') return { ok: false as const, error: 'Partida já encerrada.' };
        const ko = m.stage === 'semi' || m.stage === 'final';
        const pens = ko && r.scoreHome === r.scoreAway ? r.pens ?? null : null;
        if (ko && r.scoreHome === r.scoreAway && (!pens || pens.home === pens.away)) return { ok: false as const, error: 'Mata-mata empatado precisa de pênaltis.' };
        const winner = r.scoreHome > r.scoreAway ? m.home : r.scoreAway > r.scoreHome ? m.away : pens ? (pens.home > pens.away ? m.home : m.away) : null;
        db.prepare(
          "UPDATE event_match SET status = 'encerrada', score_home = ?, score_away = ?, pens_home = ?, pens_away = ?, winner = ?, simulated = ?, lines = ?, started_at = COALESCE(started_at, ?), ended_at = ? WHERE id = ?",
        ).run(r.scoreHome, r.scoreAway, pens?.home ?? null, pens?.away ?? null, winner, r.simulated ? 1 : 0, JSON.stringify(r.lines), now(), now(), matchId);
        return { ok: true as const, match: match(matchId)! };
      });
    },

    /**
     * Partidas que o bot deve simular agora: ninguém apareceu até o fim da tolerância, as duas equipes só têm
     * bots, ou a partida ficou "jogando" tempo demais (servidor caiu). `force` pega todas as agendadas da
     * próxima rodada.
     */
    dueForSim(eventId: number, force: 'nenhum' | 'rodada' | 'todas' = 'nenhum'): EventMatch[] {
      const t = now();
      const all = matches(eventId);
      const window = windowMs(get(eventId));
      const pending = all.filter((m) => m.status === 'agendada');
      if (force === 'todas') return [...pending, ...all.filter((m) => m.status === 'jogando' && (m.startedAt ?? 0) + EVENT_RULES.staleMatchMs <= t)];
      if (force === 'rodada') {
        const first = Math.min(...pending.map((m) => m.scheduledAt));
        return pending.filter((m) => m.scheduledAt === first);
      }
      return all.filter(
        (m) =>
          (m.status === 'agendada' && (m.scheduledAt + window + EVENT_RULES.noShowGraceMs <= t || (m.scheduledAt <= t && humansIn(eventId, m.home) + humansIn(eventId, m.away) === 0))) ||
          (m.status === 'jogando' && (m.startedAt ?? 0) + EVENT_RULES.staleMatchMs <= t),
      );
    },

    /** Simulação forçada de uma partida que estava "jogando": libera para o bot reivindicar de novo. */
    reopen(matchId: number) {
      db.prepare("UPDATE event_match SET status = 'agendada' WHERE id = ? AND status = 'jogando'").run(matchId);
    },

    /**
     * A partida ao vivo só existe na memória da Activity: quando ela sobe, toda "jogando" ficou sem sala. Volta para
     * agendada, e os jogadores entram e aceitam de novo (0 × 0). Devolve quantas voltaram.
     */
    releaseOrphans(): number {
      return db.prepare("UPDATE event_match SET status = 'agendada', started_at = NULL WHERE status = 'jogando'").run().changes as number;
    },

    /** Anula o resultado: a partida volta a ficar por jogar. Só enquanto a fase seguinte não foi criada. */
    annul(matchId: number): EvResult<{ match: EventMatch }> {
      return tx(() => {
        const m = match(matchId);
        const ev = m && get(m.eventId);
        if (!m || !ev || (ev.status !== 'grupos' && ev.status !== 'mata')) return { ok: false as const, error: 'Partida fora de um evento em andamento.' };
        const depois = m.stage === 'semi' ? ['final'] : m.stage === 'final' ? [] : ['semi', 'final'];
        if (matches(ev.id).some((x) => depois.includes(x.stage))) return { ok: false as const, error: 'A fase seguinte já foi criada.' };
        db.prepare(
          "UPDATE event_match SET status = 'agendada', score_home = NULL, score_away = NULL, pens_home = NULL, pens_away = NULL, winner = NULL, simulated = 0, lines = '[]', started_at = NULL, ended_at = NULL, announced = 0 WHERE id = ?",
        ).run(matchId);
        return { ok: true as const, match: match(matchId)! };
      });
    },

    /** Estica o prazo de uma partida ainda não encerrada até `until`, sem mudar a janela das outras fases. */
    extendUntil(matchId: number, until: number): boolean {
      const m = match(matchId);
      const at = m && until - windowMs(get(m.eventId));
      if (!m || !at || at <= m.scheduledAt) return false;
      return db.prepare("UPDATE event_match SET scheduled_at = ? WHERE id = ? AND status != 'encerrada'").run(at, matchId).changes === 1;
    },

    unannounced(eventId: number): EventMatch[] {
      return matches(eventId).filter((m) => m.status === 'encerrada' && !m.announced);
    },
    markAnnounced(matchId: number) {
      db.prepare('UPDATE event_match SET announced = 1 WHERE id = ?').run(matchId);
    },

    /** Quem disputou algum evento já encerrado. */
    participants(): string[] {
      return (db.prepare("SELECT DISTINCT discord_id AS id FROM event_entry WHERE event_id IN (SELECT id FROM event WHERE status = 'encerrado')").all() as { id: string }[]).map((r) => r.id);
    },

    /** Passo seguinte quando a fase acabou: cria semis, cria a final ou encerra e paga. */
    advance(eventId: number, rng: () => number = Math.random): { step: AdvanceStep; payout?: PayoutLine[] } {
      return tx(() => {
        const ev = get(eventId);
        if (!ev) return { step: null };
        const all = matches(eventId);
        if (ev.status === 'grupos') {
          const groupMs = all.filter((m) => m.stage === 'A' || m.stage === 'B');
          if (!groupMs.length || groupMs.some((m) => m.status !== 'encerrada')) return { step: null };
          const A = standings(eventId, 'A');
          const B = standings(eventId, 'B');
          const at = nextSlot(ev, groupMs);
          insertMatch(eventId, 'semi', 4, A[0].team, B[1].team, at);
          insertMatch(eventId, 'semi', 4, B[0].team, A[1].team, at);
          setStatus(eventId, 'mata');
          return { step: 'semis' as const };
        }
        if (ev.status === 'mata') {
          const semis = all.filter((m) => m.stage === 'semi');
          const final = all.find((m) => m.stage === 'final');
          if (!final) {
            if (semis.length < 2 || semis.some((m) => m.status !== 'encerrada')) return { step: null };
            insertMatch(eventId, 'final', 5, semis[0].winner!, semis[1].winner!, nextSlot(ev, semis));
            return { step: 'final' as const };
          }
          if (final.status !== 'encerrada') return { step: null };
          db.prepare("UPDATE event SET status = 'encerrado', ended_at = ? WHERE id = ?").run(now(), eventId);
          ev.data.champion = final.winner!;
          ev.data.vice = final.winner === final.home ? final.away : final.home;
          ev.data.nextAt = now() + EVENT_RULES.nextStageDelayMs;
          saveData(eventId, ev.data);
          return { step: 'encerrado' as const, payout: payout(ev, rng) };
        }
        return { step: null };
      });
    },

    /**
     * Força a continuação sem esperar: inscrições → fecha agora; rodada agendada → começa em 1 minuto;
     * fase terminada → próxima fase; evento encerrado → convite da próxima etapa já.
     */
    forceNext(eventId: number): { what: 'fechou' | 'antecipou' | 'avancou' | 'convite' | 'nada'; at?: number; step?: AdvanceStep; payout?: PayoutLine[] } {
      const ev = get(eventId);
      if (!ev) return { what: 'nada' };
      if (ev.status === 'inscricoes') return store.close(eventId).ok ? { what: 'fechou' } : { what: 'nada' };
      if (ev.status === 'encerrado') {
        store.patchData(eventId, (d) => (d.nextAt = now()));
        return { what: 'convite' };
      }
      const pending = matches(eventId).filter((m) => m.status === 'agendada');
      if (pending.length) {
        const first = Math.min(...pending.map((m) => m.scheduledAt));
        const at = now() + 60_000;
        if (first <= at) return { what: 'nada', at: first };
        tx(() => {
          const shift = first - at;
          // com janela, só esta rodada é antecipada: as seguintes continuam na hora de abertura
          if (windowMs(ev)) return void db.prepare("UPDATE event_match SET scheduled_at = ? WHERE event_id = ? AND status = 'agendada' AND scheduled_at = ?").run(at, eventId, first);
          // a rodada vem para agora e as seguintes andam junto (mantém o intervalo entre elas)
          db.prepare("UPDATE event_match SET scheduled_at = scheduled_at - ? WHERE event_id = ? AND status = 'agendada'").run(shift, eventId);
        });
        return { what: 'antecipou', at };
      }
      const r = store.advance(eventId);
      return r.step ? { what: 'avancou', step: r.step, payout: r.payout } : { what: 'nada' };
    },

    cancel(eventId: number): boolean {
      return db.prepare("UPDATE event SET status = 'cancelado', ended_at = ? WHERE id = ? AND status IN ('inscricoes','grupos','mata')").run(now(), eventId).changes === 1;
    },

    placementsOf,
    playerTotals,
    bestOf,
    computeAwards,

    awardsOf(discordId: string): { eventId: number; award: AwardId; team: string; createdAt: number }[] {
      return (db.prepare('SELECT event_id, award, team, created_at FROM event_award WHERE discord_id = ? ORDER BY created_at DESC').all(discordId) as Raw[]).map((r) => ({
        eventId: Number(r.event_id),
        award: r.award as AwardId,
        team: String(r.team),
        createdAt: Number(r.created_at),
      }));
    },

    /** Liga/desliga a pré-inscrição para a próxima etapa. Devolve se ficou inscrito. */
    /** Encerrados há menos de 15 dias cujo convite do Blue Lock ainda não saiu (o mais novo primeiro). */
    awaitingInvite(): EventRow[] {
      return (db.prepare("SELECT * FROM event WHERE status = 'encerrado' ORDER BY id DESC LIMIT 5").all() as Raw[])
        .map(toEvent)
        .filter((ev) => !ev.data.posted?.convite && (ev.data.nextAt ?? 0) <= now() && now() - (ev.data.nextAt ?? 0) < 15 * 24 * 3_600_000);
    },

    /** Evento ativo em que o jogador está inscrito, com a equipe. */
    mine(discordId: string): { event: EventRow; entry: EntryRow } | null {
      const ev = store.active() ?? store.latest();
      if (!ev) return null;
      const entry = entryOf(ev.id, discordId);
      return entry ? { event: ev, entry } : null;
    },

    /**
     * Os dois lados prontos para o motor: ficha de cada escalado (mesmo ausente: a IA joga com a ficha dele)
     * e o nível dos bots que completam as vagas (média dos inscritos, mínimo 5).
     */
    sides(m: EventMatch): { home: EventSide; away: EventSide } {
      const l = matchLineups(m);
      const all = entries(m.eventId);
      const avg = (xs: EntryRow[]) => (xs.length ? Math.round(xs.reduce((n, e) => n + e.level, 0) / xs.length) : 0);
      const side = (team: string, lineup: Lineup): EventSide => {
        const level = Math.max(5, avg(all.filter((e) => e.team === team)) || avg(all));
        return { slots: Object.fromEntries(Object.entries(lineup).map(([slot, id]) => [slot, id ? (isBotRef(id) ? botRoster(id, level) : d.roster(id)) : null])), level, spots: spotsOf(m.eventId, team) };
      };
      return { home: side(m.home, l.home), away: side(m.away, l.away) };
    },

    /** A pessoa joga esta partida sem estatística nem recompensa? */
    unranked(matchId: number, discordId: string): boolean {
      const m = match(matchId);
      return !!m && !!get(m.eventId)?.data.unranked?.[matchId]?.includes(discordId);
    },

    /** Marca alguém como sem estatística nem recompensa numa partida. Se ela já acabou, só tira a linha das estatísticas. */
    setUnranked(matchId: number, discordId: string): 'marcado' | 'encerrada' | null {
      return tx(() => {
        const m = match(matchId);
        const ev = m && get(m.eventId);
        if (!m || !ev) return null;
        const u = (ev.data.unranked ??= {});
        u[matchId] = [...new Set([...(u[matchId] ?? []), discordId])];
        saveData(ev.id, ev.data);
        if (m.status !== 'encerrada') return 'marcado' as const;
        db.prepare('UPDATE event_match SET lines = ? WHERE id = ?').run(JSON.stringify(m.lines.map((l) => (l.discordId === discordId ? { ...l, discordId: null, live: false } : l))), matchId);
        return 'encerrada' as const;
      });
    },

    /** Estatísticas do fim da partida por lugar, com o dono de cada lugar (Azul = mandante). */
    linesFrom(m: EventMatch, players: FinalPlayer[], live: Set<string> = new Set()): PlayerLine[] {
      const own = store.slotOwners(m);
      return players.map((p) => {
        const slot = p.id.slice(1);
        const owner = (p.team === 'A' ? own.A : own.B)[slot] ?? null;
        const discordId = owner && store.unranked(m.id, owner) ? null : owner;
        const stats = emptyLine();
        for (const k of Object.keys(stats) as (keyof EventStatLine)[]) stats[k] = p.stats[k] ?? 0;
        return { discordId, name: p.name, team: p.team === 'A' ? m.home : m.away, slot, stats, live: !!discordId && live.has(discordId) };
      });
    },

    /** Quem é o dono HUMANO de cada lugar numa partida (estatísticas, chegada no vestiário); bot = null. */
    slotOwners(m: EventMatch): { A: Lineup; B: Lineup } {
      const l = matchLineups(m);
      const humans = (x: Lineup): Lineup => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, isBotRef(v) ? null : v]));
      return { A: humans(l.home), B: humans(l.away) };
    },

    /** Nome de quem ocupa o lugar (inscrito ou bot da escola). */
    ownerName(v: string | null): string | null {
      if (!v) return null;
      if (isBotRef(v)) {
        const b = getSchoolBot(botRefId(v));
        return b ? `${b.name} (BOT)` : 'Bot';
      }
      return d.getChar(v)?.name ?? 'Jogador';
    },

    /**
     * Mata-mata na agenda desde o sorteio: semifinais uma rodada depois da última dos grupos e a final uma depois
     * delas. Antes de existir, cada lado é o rótulo do lugar ("1º do A", "Vencedor SF1").
     */
    plannedKnockout(eventId: number): PlannedMatch[] {
      const ev = get(eventId);
      if (!ev?.data.groups) return [];
      const all = matches(eventId);
      const groupMs = all.filter((m) => m.stage === 'A' || m.stage === 'B');
      const semis = all.filter((m) => m.stage === 'semi');
      const final = all.find((m) => m.stage === 'final') ?? null;
      const side = (team: string | null, label: string) => ({ team, label });
      const semiAt = semis[0]?.scheduledAt ?? roundAfter(ev, lastAt(groupMs));
      const SEMI_LABELS: [string, string][] = [
        ['1º do Grupo A', '2º do Grupo B'],
        ['1º do Grupo B', '2º do Grupo A'],
      ];
      const out: PlannedMatch[] = SEMI_LABELS.map(([h, a], i) => {
        const real = semis[i] ?? null;
        return { stage: 'semi', round: 4, at: real?.scheduledAt ?? semiAt, home: side(real?.home ?? null, h), away: side(real?.away ?? null, a), real };
      });
      const winner = (m: EventMatch | undefined) => (m?.status === 'encerrada' ? m.winner : null);
      out.push({
        stage: 'final',
        round: 5,
        at: final?.scheduledAt ?? roundAfter(ev, semiAt),
        home: side(final?.home ?? winner(semis[0]), 'Vencedor da SF1'),
        away: side(final?.away ?? winner(semis[1]), 'Vencedor da SF2'),
        real: final,
      });
      return out;
    },
  };
  return store;
}

export type EventStore = ReturnType<typeof createEventStore>;
