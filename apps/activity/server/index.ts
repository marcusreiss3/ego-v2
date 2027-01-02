import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import {
  DICE_BY_RARITY,
  DIFFICULTIES,
  DIFFICULTY_AREA,
  DRILL_DEFS,
  DRILL_LEVEL_AREA,
  DRILLS,
  BL_FORMAT,
  BL_GOLDEN_MS,
  EVENT_RULES,
  acceptStatus,
  getBlBot,
  lineSlots,
  slotRoleTag,
  HUMAN_TURN_MS,
  PENALTY_TURN_MS,
  LINEUP_LABEL,
  LINEUP_ORDER,
  LINEUP_TAG,
  OFFICIAL_MATCH_COINS,
  SLOT_TAG,
  STAGE_LABEL,
  getMode,
  getRegionalTeam,
  getSchoolBot,
  botRefId,
  isBotRef,
  schoolBots,
  schoolBotPortrait,
  AREAS,
  type Area,
  areaReached,
  friendlyReward,
  getLineage,
  matchReward,
  matchXp,
  levelFromXp,
  masteryFromXp,
  type BotDifficulty,
  type LessonId,
  type TutorialReward,
  type Drop,
  type DrillId,
  type ItemRarity,
  type MaterialId,
  type ModeId,
} from "@ego/content";
import { lerMedidaDoBanco, dayKey, nomeDoBanco, openDb, paymentsConfigured, type BlMatch, type CharacterRow, type EventMatch, type Grant, type Lineup } from "@ego/db";
import {
  DIFFICULTY_LEVEL_OFFSET,
  applyFormat,
  applyRosterLive,
  restoreSetupLive,
  applyTurn,
  botTurn,
  createDrill,
  createLesson,
  createMatch,
  drillAttempt,
  drillChances,
  drillResult,
  forceHalfEnd,
  getPlayer,
  isZone,
  lessonsFor,
  playLesson,
  quickSetup,
  resolvePenalty,
  rosterSetup,
  startGolden,
  startPenalties,
  swapSide,
  takePenalty,
  type DrillState,
  type LessonPlayer,
  type MatchEvent,
  type MatchState,
  type PenState,
  type PlayerState,
  type RollView,
  type TurnResult,
  type TurnInput,
  type Zone,
} from "@ego/rules";
import { ENTRADA_MS, eventsMs } from "../client/timing";
import { blMatchLabel, blTeamInfo, blueLockInfo, blueLockRooms, provaView, type PegaRoom } from "./bluelock";
import { staticServer } from "./estatico";
import { startReconcile } from "./payments";
import { handleSite, rememberPublicUrl } from "./site";

const PORT = Number(process.env.ACTIVITY_PORT ?? 5173);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Faltam DISCORD_CLIENT_ID e/ou DISCORD_CLIENT_SECRET no .env");
  process.exit(1);
}

const root = fileURLToPath(new URL("../client", import.meta.url));
const MODES: ModeId[] = ["3v3", "4v4", "5v5", "6v6"];
const DB_FILE = process.env.ACTIVITY_DB ?? fileURLToPath(new URL("../../../data/ego.db", import.meta.url));
// pagamentos só ligam com o checkout de produção configurado (MP_ACCESS_TOKEN + MP_WEBHOOK_SECRET)
const repo = openDb(DB_FILE, { paymentsReady: paymentsConfigured });
/** Libera todas as dificuldades e níveis de treino (testes; as áreas só avançam com as competições da fase 9). */
const UNLOCK_ALL = process.env.ACTIVITY_UNLOCK_ALL === "1";
/** Só para testes: encurta o tempo e o intervalo das partidas oficiais (padrão 10 min e 2 min). */
const HALF_MS = Number(process.env.EVENT_HALF_MS) || EVENT_RULES.halfMs;
const INTERVAL_MS = Number(process.env.EVENT_INTERVAL_MS) || EVENT_RULES.intervalMs;

// ---------- Discord ----------

type DiscordUser = { id: string; username: string; global_name: string | null; avatar: string | null };

async function exchangeCode(code: string): Promise<string> {
  const res = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID!, client_secret: CLIENT_SECRET!, grant_type: "authorization_code", code }),
  });
  const data = (await res.json()) as { access_token?: string };
  if (!res.ok || !data.access_token) throw new Error(`token exchange falhou: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function fetchUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`users/@me falhou: ${res.status}`);
  return (await res.json()) as DiscordUser;
}

function readJson(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

// ---------- Salas (uma por instância da Activity): saguão → partida → saguão ----------

/** `drillLineage`/`drillRef`: linhagem principal e chave do treino, gravadas no INÍCIO do treino. */
/** `home`: sala da instância da Activity (para onde volta ao sair de uma partida oficial). */
/** Aula do tutorial: só desta conexão, fora da partida da sala. `cleared` = lição atual já concluída. */
type Aula = { player: LessonPlayer; plan: LessonId[]; i: number; state: MatchState; seq: number; readyAt: number; cleared: boolean; result: AulaResult | null };
type AulaResult = { paid: TutorialReward | null; from: number; level: number };
type Conn = { userId: string; name: string; char: CharacterRow; dev: boolean; aula?: Aula | null; drill: DrillState | null; /** No pega-pega do Blue Lock ou na Prova dos 100. */ pega?: PegaRoom | null; prova?: boolean; drillLineage?: string; drillRef?: string; home: string };

/** Tempo e regra da partida oficial. `golden`: já está no gol de ouro. */
type OfficialFormat = { mode: ModeId; halfMs: number; intervalMs: number; firstTo: number | null; single: boolean; knockout: boolean; golden: boolean };

/**
 * Partida oficial de evento: sala global por partida (`ev:<id>`), não por instância — cada jogador pode abrir a
 * Activity num canal diferente. Antes do apito é o vestiário; depois, relógio de 2 × 10 min com intervalo.
 */
type EventRoom = {
  /** `ev`: Jogos Regionais · `bl`: Blue Lock. */
  src: "ev" | "bl";
  fmt: OfficialFormat;
  /** Final do Blue Lock: quem jogou o 1º tempo (saiu no intervalo). */
  first: PlayerState[];
  /** Quem entra no 2º tempo (também aceita o começo). */
  bench: string[];
  matchId: number;
  eventId: number;
  home: string;
  away: string;
  label: string;
  /** Apito automático (com janela, o limite dela). */
  kickoffAt: number;
  /** Rodada com janela: começa quando a maioria de cada escola aceita. */
  window: boolean;
  accepted: Set<string>;
  started: boolean;
  /** Dono de cada lugar (A = mandante). */
  owners: { A: Lineup; B: Lineup };
  /** stoppage: o relógio zerou com ataque em andamento; o tempo acaba quando o lance termina (no applyTurn). */
  clock: { half: 1 | 2; endsAt: number; intervalUntil: number; stoppage?: boolean; /** Tempo único e gol de ouro (Batalha de Rivais). */ single?: boolean; golden?: boolean } | null;
  /** Quem esteve em campo (recebe as recompensas de partida oficial). */
  live: Set<string>;
  pens: { A: number; B: number } | null;
  /** Já simulada/jogada em outro lugar quando tentou começar. */
  gone: string | null;
};
/** Tipo de partida: treino contra bots (com dificuldade e drops) ou entre jogadores (humanos alternando times). */
type MatchKind = "bots" | "jogadores";
/** `official`: partida oficial de evento (só o servidor marca; o cliente nunca escolhe). Não conta para missões de Campo. */
/** `campo`: arena do campeonato (só aparência). */
type MatchCfg = { mode: ModeId; kind: MatchKind; difficulty: BotDifficulty; campo: Area; official?: boolean; /** Só a disputa de pênaltis, sem partida e sem recompensa. */ pens?: boolean };

/** Recompensas de fim de partida de cada usuário (mostradas na tela final). O XP é de maestria da linhagem. */
type Progress = {
  xp: number;
  /** XP do motor antes da proteção contra farm. */
  raw: number;
  /** Linhagem que recebeu a maestria (a principal no início da partida). */
  lineage: string;
  level: number;
  levelsUp: number;
  xpInto: number;
  xpNeed: number;
  /** Missões concluídas por esta partida. */
  missions: string[];
  coins: number;
  drops: Drop[];
  focus: boolean;
  streak: number;
  streakMult: number;
  /** Cartas viradas esperando escolha (o conteúdo fica no servidor). */
  cards: number;
  picked: { index: number; cards: Drop[] } | null;
};

/** Uma cobrança esperando escolha: da disputa ou de uma falta na área. `n` identifica a cobrança. */
type Kick = { n: number; shooter: string; keeper: string; guard: string; shot: Zone | null; guess: Zone | null };

type Room = {
  id: string;
  phase: "lobby" | "match";
  cfg: MatchCfg;
  sockets: Map<WebSocket, Conn>;
  match: MatchState | null;
  /** Disputa de pênaltis depois do apito final (ou avulsa). A partida já está encerrada enquanto ela corre. */
  pen: PenState | null;
  /** Escolhas do pênalti marcado durante o jogo (ficam fora da partida, que vai inteira para o cliente). */
  spot: Kick | null;
  timer: NodeJS.Timeout | null;
  /** Antes disso o cliente ainda está animando o lance anterior. */
  readyAt: number;
  /** Prazo do turno humano (0 = bot). */
  deadline: number;
  feed: string[];
  seq: number;
  progress: Record<string, Progress>;
  /** Cartas sorteadas que o jogador ainda não escolheu. */
  pending: Record<string, Drop[]>;
  /** Chave única da partida atual (sala + semente): a mesma partida nunca paga duas vezes. */
  matchRef: string;
  /** Linhagem principal de cada humano quando entrou em campo nesta partida (recebe a maestria). */
  startLineage: Record<string, string>;
  /** Turnos perdidos seguidos por jogador; ao chegar em EVENT_RULES.afkTurns a IA assume (AFK). */
  misses: Record<string, number>;
  afk: Set<string>;
  /** Lugar escolhido no campo do saguão por jogador (ex.: "A2", "BG"). Vale para as próximas partidas da sala. */
  seats: Map<string, string>;
  /** Modo e tipo escolhidos no saguão: iguais para a sala toda (o campo de lugares segue isso). */
  pick: { mode: ModeId; kind: MatchKind };
  event?: EventRoom;
};
const rooms = new Map<string, Room>();

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

// ---------- perfil e liberações ----------

/** Está no treino focado ou na aula: não joga nem recebe a partida da sala. */
const busy = (c: Conn) => !!(c.drill || c.aula || c.pega || c.prova);

function unlocked(c: Conn) {
  const all = UNLOCK_ALL || c.dev;
  return {
    difficulties: Object.fromEntries(DIFFICULTIES.map((d) => [d, all || areaReached(c.char.area, DIFFICULTY_AREA[d])])) as Record<BotDifficulty, boolean>,
    drillLevels: ([1, 2, 3] as const).map((l) => all || areaReached(c.char.area, DRILL_LEVEL_AREA[l])),
  };
}

/** Cartão do tutorial no saguão. */
function tutorialInfo(uid: string) {
  const v = repo.tutorial.view(uid);
  return { done: !!v.checks.aula, paid: !!v.claimedAt, reward: v.reward };
}

function profile(c: Conn) {
  const ch = c.char;
  const lin = getLineage(ch.lineages[0]);
  const info = levelFromXp(ch.xpTotal);
  const m = lin ? masteryFromXp(repo.progress.mastery.xpOf(c.userId, lin.id)) : null;
  return {
    name: c.name,
    level: info.level,
    xp: info.into,
    // no nível 50 a barra mostra o prestígio
    xpNeed: info.need || info.prestige.need,
    position: ch.position,
    lineage: lin ? { id: lin.id, name: lin.name, rarity: lin.rarity } : null,
    mastery: m ? { level: m.level, into: m.into, need: m.need } : null,
    coins: ch.coins,
    area: ch.area,
    team: ch.team,
    streak: ch.streak,
    matchesToday: ch.daily.day === dayKey() ? ch.daily.matches : 0,
    equipped: repo.equippedItems(c.userId),
    materials: ch.materials,
    unlocked: unlocked(c),
    tutorial: tutorialInfo(c.userId),
  };
}

// ---------- eventos (aba Eventos do saguão) ----------

const teamInfo = (id: string) => {
  const t = getRegionalTeam(id);
  return t ? { id, name: t.name, tag: t.tag, color: `#${t.color.toString(16).padStart(6, "0")}`, icon: `escola-${id}` } : blTeamInfo(id);
};
const matchLabel = (m: EventMatch) => `${STAGE_LABEL[m.stage]}${m.stage === "A" || m.stage === "B" ? ` · rodada ${m.round}` : ""}`;
/** Dá para entrar: sala aberta ou partida rolando aqui. */
const roomOpen = (m: EventMatch) => (m.status === "agendada" && Date.now() >= repo.events.timing(m).opensAt) || (m.status === "jogando" && rooms.has(`ev:${m.id}`));

function matchCard(m: EventMatch) {
  const t = repo.events.timing(m);
  return { opensAt: t.opensAt, deadline: t.deadline, window: t.window, id: m.id, label: matchLabel(m), home: teamInfo(m.home), away: teamInfo(m.away), at: m.scheduledAt, status: m.status, open: roomOpen(m), score: m.status === "encerrada" ? [m.scoreHome, m.scoreAway] : null };
}

/** Tudo que a aba Eventos precisa: minha escola, próxima partida, escalação (editável pelo capitão) e o que está ao vivo. */
function eventInfo(uid: string) {
  const ev = repo.events.active() ?? repo.events.latest();
  if (!ev || (ev.endedAt && Date.now() - ev.endedAt > 48 * 3600_000)) return null;
  const entry = repo.events.entryOf(ev.id, uid);
  const ms = repo.events.matches(ev.id);
  const watch = ms.filter((m) => roomOpen(m)).map(matchCard);
  let team = null;
  if (entry) {
    const tv = repo.events.teams(ev.id).find((t) => t.team.id === entry.team)!;
    const l = repo.events.lineupOf(ev.id, entry.team);
    const next = repo.events.nextMatchOf(ev.id, entry.team);
    const playing = ms.some((m) => m.status === "jogando" && (m.home === entry.team || m.away === entry.team));
    team = {
      ...teamInfo(entry.team),
      captain: tv.captain?.discordId === uid,
      captainName: tv.captain?.name ?? null,
      members: tv.members.map((m) => ({ id: m.discordId, name: m.name, position: m.position, level: m.level })),
      // bots da escola: o capitão escala cada um onde quiser (o preferido aparece no rótulo)
      bots: schoolBots(entry.team).map((b) => ({ id: `bot:${b.id}`, name: b.name, tag: SLOT_TAG[b.slot], keeper: b.slot === "G", lineage: getLineage(b.lineage)?.name ?? b.lineage, portrait: schoolBotPortrait(b), bio: b.bio })),
      lineup: LINEUP_ORDER.map((slot) => ({ slot, label: LINEUP_LABEL[slot], tag: LINEUP_TAG[slot], id: l[slot] ?? null, name: repo.events.ownerName(l[slot] ?? null), bot: isBotRef(l[slot]) })),
      editable: tv.captain?.discordId === uid && (ev.status === "grupos" || ev.status === "mata") && !playing,
      spots: repo.events.spotsOf(ev.id, entry.team),
      next: next ? matchCard(next) : null,
      results: ms.filter((m) => m.status === "encerrada" && (m.home === entry.team || m.away === entry.team)).map(matchCard),
    };
  }
  return { id: ev.id, status: ev.status, closesAt: ev.closesAt, champion: ev.data.champion ? teamInfo(ev.data.champion) : null, team, watch };
}

/** Uma leitura só: cada consulta ao banco para o servidor inteiro. */
const sendLobby = (room: Room, ws: WebSocket, c: Conn) => repo.leitura(() => lobbyTo(room, ws, c));

function lobbyTo(room: Room, ws: WebSocket, c: Conn) {
  // com a bola rolando, o vestiário cobriria a partida de todos a cada entrada ou saída: ali só vale o "state"
  if (room.event) return room.phase === "match" ? undefined : sendEvRoom(room, ws, c);
  send(ws, {
    type: "lobby",
    phase: room.phase,
    cfg: room.cfg,
    profile: profile(c),
    players: [...new Set([...room.sockets.values()].map((x) => x.name))],
    pick: room.pick,
    seats: [...room.seats].map(([id, seat]) => ({ seat, name: nameIn(room, id), you: id === c.userId })),
    inMatch: !!room.match?.players.some((p) => p.human === c.userId),
    event: eventInfo(c.userId),
    bluelock: blueLockInfo(repo, c.userId, (m) => rooms.has(`bl:${m.id}`)),
    now: Date.now(),
  });
}

/** Disputa de pênaltis em andamento. */
const pensOn = (room: Room) => !!room.pen && !room.pen.finished;
/** Acabou de vez: apito final e, se teve, a disputa de pênaltis também. */
const isOver = (room: Room) => !!room.match?.finished && !pensOn(room);

const nameIn = (room: Room, uid: string) => [...room.sockets.values()].find((x) => x.userId === uid)?.name ?? "Jogador";

/** Lugar pedido é válido para a ficha? Goleiro só no G; linha só de 1 até o número de jogadores de linha do modo. */
function seatProblem(seat: string, c: Conn, mode: ModeId, kind: MatchKind): string | null {
  const m = /^([AB])([1-9]|G)$/.exec(seat);
  if (!m) return "Lugar inválido.";
  if (kind === "bots" && m[1] === "B") return "Contra bots todo mundo joga no Azul.";
  const keeper = c.char.position === "goleiro";
  if (keeper !== (m[2] === "G")) return keeper ? "Goleiro só joga no gol." : "Só goleiro pode ficar no gol.";
  if (m[2] !== "G" && Number(m[2]) > getMode(mode).outfield) return "Esse lugar não existe neste modo.";
  return null;
}

function lobbyAll(room: Room) {
  // quem está na aula só recebe o saguão ao sair dela
  repo.leitura(() => {
    for (const [ws, c] of room.sockets) if (!c.aula && !c.pega && !c.prova) sendLobby(room, ws, c);
  });
}

/** Aceites de um lado: só vale quem está escalado, na sala e aceitou. */
function acceptOf(room: Room, side: "A" | "B") {
  const ev = room.event!;
  const here = new Set([...room.sockets.values()].map((c) => c.userId));
  const bench = side === "A" && !ev.started ? ev.bench : [];
  return acceptStatus([...new Set([...(Object.values(ev.owners[side]).filter(Boolean) as string[]), ...bench])], (id) => here.has(id) && ev.accepted.has(id));
}

/** Vestiário da partida oficial: escalações com quem já chegou e a contagem para o apito. */
function sendEvRoom(room: Room, ws: WebSocket, c: Conn) {
  const ev = room.event!;
  const present = new Set([...room.sockets.values()].map((x) => x.userId));
  // nomes de quem joga (inscritos e bots da escola); "chegou" só vale para humanos
  const blm = ev.src === "bl" ? repo.bluelock.match(ev.matchId) : null;
  const full = blm ? { home: blm.rosters.home, away: blm.rosters.away } : repo.events.matchLineups(repo.events.match(ev.matchId)!);
  const size = getMode(ev.fmt.mode).outfield;
  const order = blm ? ["G", ...[...lineSlots(size)].reverse()] : LINEUP_ORDER;
  const side = (team: "A" | "B") => {
    const l = ev.owners[team];
    const names: Record<string, string | null> = team === "A" ? full.home : full.away;
    return order.map((slot) => {
      const id = l[slot] ?? null;
      const ref = names[slot] ?? null;
      const bot = isBotRef(ref) ? getBlBot(botRefId(ref)) : null;
      return { slot, tag: blm && size < 5 ? slotRoleTag(size, slot) : LINEUP_TAG[slot], id, name: id ? repo.getCharacter(id)?.name ?? "?" : bot ? bot.name : null, bot: !!bot, portrait: bot ? schoolBotPortrait(bot) : id ? repo.rosterOf(id)?.portrait ?? null : null, here: !!id && present.has(id), ready: !!id && present.has(id) && ev.accepted.has(id) };
    });
  };
  const mine = Object.values(ev.owners.A).includes(c.userId) || ev.bench.includes(c.userId) ? "A" : Object.values(ev.owners.B).includes(c.userId) ? "B" : null;
  send(ws, {
    type: "evroom",
    rules: ev.fmt.single
      ? `${size} na linha + goleiro · ganha quem fizer ${ev.fmt.firstTo} gols ou estiver na frente em ${ev.fmt.halfMs / 60_000} min`
      : `${size} na linha + goleiro · 2 × ${Math.round(ev.fmt.halfMs / 60_000)} min, intervalo de ${Math.round(ev.fmt.intervalMs / 60_000)}${blm?.phase === "final" ? " · os outros 6 convocados entram no 2º tempo" : ""}`,
    match: { id: ev.matchId, label: ev.label, home: teamInfo(ev.home), away: teamInfo(ev.away) },
    kickoffAt: ev.kickoffAt,
    accept: ev.window ? { A: acceptOf(room, "A"), B: acceptOf(room, "B"), you: ev.accepted.has(c.userId) } : null,
    lineups: { A: side("A"), B: side("B") },
    you: mine,
    bench: ev.bench.map((id) => ({ name: repo.getCharacter(id)?.name ?? "?", you: id === c.userId, here: present.has(id), ready: present.has(id) && ev.accepted.has(id) })),
    spectators: [...room.sockets.values()].filter((x) => !ev.bench.includes(x.userId) && !Object.values(ev.owners.A).includes(x.userId) && !Object.values(ev.owners.B).includes(x.userId)).map((x) => x.name),
    gone: ev.gone,
    now: Date.now(),
  });
}

// ---------- partida ----------

/** Ordem em que humanos de linha ocupam os lugares. Contra bots: todos no Azul. Entre jogadores: alternando. */
function humanSlots(mode: ModeId, kind: MatchKind): string[] {
  const n = getMode(mode).outfield;
  const out: string[] = [];
  for (let i = 1; i <= n; i++) kind === "bots" ? out.push(`A${i}`) : out.push(`A${i}`, `B${i}`);
  return out;
}

function broadcast(room: Room, events: MatchEvent[] | null, actor: string | null) {
  if (!room.match) return;
  room.seq++;
  for (const [ws, c] of room.sockets) {
    if (busy(c)) continue;
    const you = room.match.players.find((p) => p.human === c.userId)?.id ?? null;
    send(ws, {
      type: "state",
      seq: room.seq,
      match: room.match,
      you,
      events,
      actor,
      feed: room.feed,
      deadline: room.deadline,
      now: Date.now(),
      cfg: room.cfg,
      progress: room.progress[c.userId] ?? null,
      afk: room.afk.has(c.userId),
      clock: room.event?.clock ?? null,
      pen: penView(room, you),
      ev: room.event ? { label: room.event.label, home: teamInfo(room.event.home), away: teamInfo(room.event.away), pens: room.event.pens } : null,
    });
  }
}

/** Intervalo do relógio da partida oficial: ninguém joga. */
const inInterval = (room: Room) => !!room.event?.clock && room.event.clock.intervalUntil > Date.now();

// ---------- disputa de pênaltis ----------

/** Cobrança de agora: a da disputa, a da falta na área ou nenhuma. */
function kickOf(room: Room): Kick | PenState | null {
  if (pensOn(room)) return room.pen;
  const s = room.match;
  if (!s?.penalty || s.finished) return null;
  if (room.spot?.n !== s.turn) room.spot = { n: s.turn, ...s.penalty, guard: s.penalty.keeper, shot: null, guess: null };
  return room.spot;
}
const kickNo = (k: Kick | PenState) => ("n" in k ? k.n : k.kicks.length);

/** Quem escolhe o canto e quem escolhe o pulo nesta cobrança (null = IA). */
function penControl(room: Room): { shot: string | null; guess: string | null } {
  const pen = kickOf(room)!;
  const uid = (id: string) => {
    const h = getPlayer(room.match!, id).human;
    return h && !room.afk.has(h) ? h : null;
  };
  return { shot: uid(pen.shooter), guess: uid(pen.guard) };
}

/** O que o cliente vê. A escolha de cada lado nunca sai daqui antes da cobrança, só o aviso de que já escolheu. */
function penView(room: Room, you: string | null) {
  const k = kickOf(room);
  const roleIn = (x: Kick | PenState) => (!you ? null : you === x.shooter ? "bate" : you === x.guard ? "defende" : null);
  const choseIn = (x: Kick | PenState) => (roleIn(x) === "bate" ? x.shot : roleIn(x) === "defende" ? x.guess : null);
  if (k && !pensOn(room)) {
    const team = getPlayer(room.match!, k.shooter).team;
    return { live: true, n: kickNo(k), kicks: [], score: { A: 0, B: 0 }, team, shooter: k.shooter, keeper: k.keeper, role: roleIn(k), chose: choseIn(k), free: false, finished: false, winner: null };
  }
  const pen = room.pen;
  if (!pen) return null;
  return {
    live: false,
    n: pen.kicks.length,
    kicks: pen.kicks.map((k) => ({ team: k.team, result: k.result })),
    score: pen.score,
    team: pen.team,
    shooter: pen.shooter,
    keeper: pen.keeper,
    role: pen.finished ? null : roleIn(pen),
    chose: pen.finished ? null : choseIn(pen),
    free: pen.free,
    finished: pen.finished,
    winner: pen.winner,
  };
}

/** Empate no mata-mata: em vez de encerrar, começa a disputa. */
function toPenalties(room: Room): boolean {
  const ev = room.event;
  const s = room.match!;
  if (!ev?.fmt.knockout || room.pen || !s.finished || s.score.A !== s.score.B) return false;
  room.pen = startPenalties(s, `${ev.src === "bl" ? "bl-" : ""}penaltis-${ev.matchId}-${room.matchRef}`);
  room.feed = ["Empate: a vaga sai nos pênaltis!", ...room.feed].slice(0, 6);
  room.deadline = 0;
  return true;
}

/** Espera as escolhas desta cobrança; sem ninguém para escolher, bate sozinha. */
function schedulePenalty(room: Room) {
  const pen = kickOf(room)!;
  const { shot, guess } = penControl(room);
  const waiting = [shot && pen.shot === null ? shot : null, guess && pen.guess === null ? guess : null].filter((x): x is string => !!x);
  const now = Date.now();
  if (!waiting.length) {
    room.deadline = 0;
    room.timer = setTimeout(() => kickPenalty(room), Math.max(0, room.readyAt - now) + (shot || guess ? 150 : 900));
    return;
  }
  // quem entra ou sai no meio da cobrança não devolve o tempo dos outros
  if (room.deadline <= now) room.deadline = Math.max(now, room.readyAt) + PENALTY_TURN_MS;
  room.timer = setTimeout(() => {
    for (const uid of waiting) if ((room.misses[uid] = (room.misses[uid] ?? 0) + 1) >= EVENT_RULES.afkTurns) room.afk.add(uid);
    kickPenalty(room);
  }, room.deadline - now);
}

function kickPenalty(room: Room) {
  const k = kickOf(room);
  if (!room.match || !k) return;
  if (!pensOn(room)) {
    // falta na área: o jogo continua depois da cobrança
    room.spot = null;
    return afterTurn(room, takePenalty(room.match, k));
  }
  const shooter = room.pen!.shooter;
  const r = resolvePenalty(room.match, room.pen!);
  room.feed = [r.summary, ...room.feed].slice(0, 6);
  room.readyAt = Date.now() + eventsMs(r.events);
  room.deadline = 0;
  if (room.pen!.finished) {
    if (room.cfg.pens) for (const p of room.match.players) if (p.human) repo.progress.builds.setInMatch(p.human, null);
    if (!room.cfg.pens) finishMatch(room);
  }
  schedule(room);
  broadcast(room, r.events, shooter);
}

/** Agenda o próximo turno: bot joga sozinho; humano tem HUMAN_TURN_MS (depois disso o bot joga por ele). */
function schedule(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  const s = room.match;
  if (s && kickOf(room)) return schedulePenalty(room);
  if (!s || s.finished) {
    room.deadline = 0;
    return;
  }
  if (inInterval(room)) {
    room.deadline = 0;
    return;
  }
  const actor = getPlayer(s, s.actor);
  const wait = Math.max(0, room.readyAt - Date.now());
  if (actor.human && !room.afk.has(actor.human)) {
    const uid = actor.human;
    room.deadline = room.readyAt + HUMAN_TURN_MS;
    room.timer = setTimeout(() => {
      // perdeu o tempo: a IA joga este turno; seguidas demais, a IA assume até o jogador voltar
      room.misses[uid] = (room.misses[uid] ?? 0) + 1;
      if (room.misses[uid] >= EVENT_RULES.afkTurns) room.afk.add(uid);
      play(room, botTurn(s));
    }, wait + HUMAN_TURN_MS);
  } else {
    room.deadline = 0;
    room.timer = setTimeout(() => play(room, botTurn(s)), wait + 300);
  }
}

/** Converte drops no que o banco grava. */
function dropsToGrant(drops: Drop[], coins = 0): Grant {
  const g: Grant = { coins, materials: {}, items: [] };
  for (const d of drops) {
    if (d.kind === "item") g.items!.push(d.item);
    else if (d.kind === "material") g.materials![d.material] = (g.materials![d.material] ?? 0) + d.qty;
    else g.coins! += d.qty;
  }
  return g;
}

/** Fim de partida: XP, moedas, drops e cartas para cada humano; grava ficha e partida. */
function finishMatch(room: Room) {
  const s = room.match!;
  const record = { mode: room.cfg.mode, scoreA: s.score.A, scoreB: s.score.B, winner: s.winner ?? "draw", players: [] as { discordId: string; team: "A" | "B"; stats: object; xp: number }[] };
  // na final do Blue Lock, quem jogou o 1º tempo e saiu também recebe
  for (const p of [...(room.event?.first ?? []), ...s.players].filter((x) => x.human)) {
    const uid = p.human!;
    if (room.event?.src === "ev" && repo.events.unranked(room.event.matchId, uid)) {
      repo.progress.builds.setInMatch(uid, null);
      continue;
    }
    const result = s.winner === "draw" ? "draw" : s.winner === p.team ? "win" : "loss";
    const xp = matchXp(p.stats, result);
    const vsBots = room.cfg.kind === "bots";
    const count = repo.countMatch(uid, result, vsBots);
    const char = repo.getCharacter(uid);
    if (!count || !char) continue;
    let coins = 0;
    let drops: Drop[] = [];
    let cards: Drop[] = [];
    let focus = false;
    let streakMult = 1;
    if (vsBots) {
      const r = matchReward(Math.random, { difficulty: room.cfg.difficulty, result, goals: p.stats.goals, keeper: p.keeper, matchesToday: count.matchesToday, streak: count.streak, area: UNLOCK_ALL || [...room.sockets.values()].some((c) => c.userId === uid && c.dev) ? "copa" : char.area });
      ({ coins, drops, cards, focus, streakMult } = r);
    } else coins = room.cfg.official ? OFFICIAL_MATCH_COINS[result] + p.stats.goals * 10 : friendlyReward(result, p.stats.goals).coins;
    repo.grant(uid, dropsToGrant(drops, coins), `partida ${room.cfg.kind} ${room.cfg.difficulty}`);
    // XP da partida vai para a maestria da linhagem principal do INÍCIO da partida; missões contam pelos dados do motor
    const lineage = room.startLineage[uid] ?? char.lineages[0];
    const out = repo.progress.recordMatch({
      matchRef: room.matchRef,
      discordId: uid,
      lineage,
      raw: xp,
      result,
      vsBots,
      difficulty: room.cfg.difficulty,
      official: !!room.cfg.official,
      stats: p.stats,
    });
    repo.progress.builds.setInMatch(uid, null);
    if (cards.length) room.pending[uid] = cards;
    const ms = out.mastery;
    room.progress[uid] = {
      xp: ms.gain,
      raw: xp,
      lineage: getLineage(lineage)?.name ?? lineage,
      level: ms.after.level,
      levelsUp: ms.levelsUp,
      xpInto: ms.after.into,
      xpNeed: ms.after.need,
      missions: out.missions.map((m) => m.def.name),
      coins,
      drops,
      focus,
      streak: count.streak,
      streakMult,
      cards: cards.length,
      picked: null,
    };
    const fresh = repo.getCharacter(uid);
    if (fresh) for (const c of room.sockets.values()) if (c.userId === uid) c.char = fresh;
    record.players.push({ discordId: uid, team: p.team, stats: p.stats, xp: ms.gain });
  }
  if (record.players.length) repo.recordMatch(record);
  if (room.event) finishEventResult(room);
}

/** Grava o resultado oficial (com pênaltis no mata-mata empatado). O bot publica no canal do evento. */
function finishEventResult(room: Room) {
  const ev = room.event!;
  const s = room.match!;
  if (ev.src === "bl") return finishBlueLock(room);
  const m = repo.events.match(ev.matchId);
  if (!m || m.status === "encerrada") return;
  ev.pens = room.pen?.score ?? null;
  if (ev.pens) room.feed = [`Pênaltis: ${teamInfo(ev.home).name} ${ev.pens.A} × ${ev.pens.B} ${teamInfo(ev.away).name}`, ...room.feed].slice(0, 6);
  const r = repo.events.finish(m.id, {
    scoreHome: s.score.A,
    scoreAway: s.score.B,
    pens: ev.pens ? { home: ev.pens.A, away: ev.pens.B } : null,
    lines: repo.events.linesFrom(m, s.players.map((p) => ({ id: p.id, team: p.team, name: p.name, human: p.human, stats: p.stats })), ev.live),
    simulated: false,
  });
  if (!r.ok) console.error(`[ev:${m.id}] resultado não gravado: ${r.error}`);
  ev.clock = null;
}

/** Resultado de uma partida do Blue Lock. */
function finishBlueLock(room: Room) {
  const ev = room.event!;
  const s = room.match!;
  const m = repo.bluelock.match(ev.matchId);
  if (!m || m.status === "encerrada") return;
  ev.pens = room.pen?.score ?? null;
  if (ev.pens) room.feed = [`Pênaltis: ${teamInfo(ev.home).name} ${ev.pens.A} × ${ev.pens.B} ${teamInfo(ev.away).name}`, ...room.feed].slice(0, 6);
  const r = repo.bluelock.finish(m.id, { scoreHome: s.score.A, scoreAway: s.score.B, pens: ev.pens ? { home: ev.pens.A, away: ev.pens.B } : null, lines: repo.bluelock.linesFrom(m, s.players, ev.live, ev.first), simulated: false });
  if (!r.ok) console.error(`[${room.id}] resultado não gravado: ${r.error}`);
  ev.clock = null;
}

/** Acabou o 1º tempo: intervalo no relógio e, na final do Blue Lock, troca dos seis. */
function halftime(room: Room) {
  const ev = room.event!;
  ev.clock!.half = 2;
  ev.clock!.intervalUntil = Date.now() + ev.fmt.intervalMs;
  if (ev.src !== "bl" || ev.first.length) return;
  const m = repo.bluelock.match(ev.matchId)!;
  const second = repo.bluelock.sides(m).second;
  if (!second) return;
  ev.first = swapSide(room.match!, "A", second);
  for (const p of ev.first) if (p.human) repo.progress.builds.setInMatch(p.human, null);
  ev.owners = repo.bluelock.slotOwners(m, 2);
  for (const c of room.sockets.values()) assignSlot(room, c);
  room.feed = ["Intervalo: entram os outros seis convocados", ...room.feed].slice(0, 6);
}

/** Tempo único que acabou empatado: em vez de encerrar, começa o gol de ouro. */
function toGolden(room: Room): boolean {
  const ev = room.event;
  const s = room.match!;
  if (!ev?.clock || !ev.fmt.single || !ev.fmt.knockout || ev.fmt.golden || !s.finished || s.score.A !== s.score.B) return false;
  ev.fmt.golden = true;
  startGolden(s);
  ev.clock = { ...ev.clock, stoppage: false, golden: true, endsAt: Date.now() + (Number(process.env.EVENT_GOLDEN_MS) || BL_GOLDEN_MS) };
  room.feed = ["Gol de ouro: o próximo gol decide!", ...room.feed].slice(0, 6);
  return true;
}

function play(room: Room, input: TurnInput) {
  if (!room.match) return;
  // pênalti pendente: só as escolhas da cobrança andam o jogo
  if (kickOf(room)) return;
  afterTurn(room, applyTurn(room.match, input));
}

/** Depois de um turno (ou de um pênalti): fecha o tempo ou a partida, agenda o próximo e manda para todos. */
function afterTurn(room: Room, r: TurnResult) {
  if (!room.match) return;
  // partida oficial nos acréscimos: o lance acabou e o tempo fechou aqui (intervalo, ou fim de jogo logo abaixo)
  const ck = room.event?.clock;
  if (ck?.stoppage && !room.match.stoppage) {
    ck.stoppage = false;
    if (!room.match.finished) halftime(room);
  }
  if (room.match.finished && !toGolden(room) && !toPenalties(room)) finishMatch(room);
  room.feed = [r.summary, ...room.feed].slice(0, 6);
  room.readyAt = Date.now() + eventsMs(r.events);
  if (room.match.penalty) room.deadline = 0;
  schedule(room);
  broadcast(room, r.events, r.actor);
}

/** A ficha entra no lugar do bot: atributos, linhagens, técnicas, perfil de dado, equipamento, traços e Flow. */
function applyCharacter(p: PlayerState, c: Conn) {
  // a ficha pode ter mudado pelo bot (atributos, linhagens, equipamento)
  c.char = repo.getCharacter(c.userId) ?? c.char;
  const r = repo.rosterOf(c.userId);
  p.human = c.userId;
  if (r) applyRosterLive(p, { ...r, name: c.name });
}

/** Espera depois do apito: se um bot começa e alguém tem Animação de Entrada, ela passa inteira antes da jogada. */
const apitoMs = (s: MatchState) => (!getPlayer(s, s.actor).human && s.players.some((p) => p.cosmetics?.entrada) ? ENTRADA_MS + 200 : 900);

/** Devolve o lugar ao bot original. */
function restoreBot(room: Room, p: PlayerState) {
  const o = room.match!.setup.players.find((x) => x.id === p.id);
  p.human = null;
  p.gear = {};
  p.gearFx = undefined;
  p.buffs = [];
  if (o) restoreSetupLive(p, o);
}

/** Lugar do jogador na partida oficial (pela escalação do capitão); null = assiste. */
function eventSlotOf(room: Room, uid: string): string | null {
  const ev = room.event!;
  for (const team of ["A", "B"] as const) {
    const slot = Object.entries(ev.owners[team]).find(([, id]) => id === uid)?.[0];
    if (slot) return `${team}${slot}`;
  }
  return null;
}

function assignSlot(room: Room, c: Conn) {
  const s = room.match;
  if (!s || busy(c) || s.players.some((p) => p.human === c.userId)) return;
  if (room.event) {
    // a ficha já está em campo (a IA jogava por ela): o jogador só assume o controle
    const id = eventSlotOf(room, c.userId);
    const p = id ? s.players.find((x) => x.id === id) : null;
    if (!p || p.human) return;
    p.human = c.userId;
    room.event.live.add(c.userId);
    room.startLineage[c.userId] ??= c.char.lineages[0];
    room.afk.delete(c.userId);
    room.misses[c.userId] = 0;
    repo.progress.builds.setInMatch(c.userId, room.id);
    return;
  }
  const keeper = c.char.position === "goleiro";
  const slots = keeper ? (room.cfg.kind === "bots" ? ["AG"] : ["AG", "BG"]) : humanSlots(room.cfg.mode, room.cfg.kind);
  // lugar escolhido no campo do saguão vem antes da ordem de chegada (se ainda valer neste modo e estiver livre)
  const seat = room.seats.get(c.userId);
  if (seat && !seatProblem(seat, c, room.cfg.mode, room.cfg.kind)) slots.unshift(seat);
  const free = slots.map((id) => getPlayer(s, id)).find((p) => !p.human);
  if (!free) return; // sala cheia: assiste
  applyCharacter(free, c);
  // a maestria vai para a linhagem principal de quando entrou em campo (trocar no meio não desvia o XP)
  room.startLineage[c.userId] ??= c.char.lineages[0];
  repo.progress.builds.setInMatch(c.userId, room.id);
}

function releaseSlot(room: Room, userId: string) {
  if ([...room.sockets.values()].some((c) => c.userId === userId && !busy(c))) return;
  const p = room.match?.players.find((x) => x.human === userId);
  if (!p) return;
  // partida oficial: a ficha fica em campo e a IA joga por ela
  if (room.event) p.human = null;
  else restoreBot(room, p);
  repo.progress.builds.setInMatch(userId, null);
  if (room.match!.actor === p.id || kickOf(room)) schedule(room);
}

const FOE_RARITY: Record<BotDifficulty, "rara" | "epica" | "lendaria"> = { facil: "rara", normal: "epica", dificil: "epica", infernal: "lendaria" };

function newMatch(room: Room, cfg: MatchCfg) {
  room.cfg = cfg;
  room.phase = "match";
  room.progress = {};
  room.pending = {};
  room.afk = new Set();
  room.misses = {};
  const conns = [...room.sockets.values()].filter((c) => !busy(c));
  // nível dos bots acompanha a média dos humanos (mínimo 5); contra bots, o adversário segue a dificuldade
  const avg = conns.length ? Math.round(conns.reduce((a, c) => a + c.char.level, 0) / conns.length) : 10;
  const base = Math.max(5, avg);
  // ACTIVITY_FIRST_TO (só para testes): encerra no N-ésimo gol
  const firstTo = Number(process.env.ACTIVITY_FIRST_TO) || null;
  const seed = `${room.id}-${Date.now()}`;
  const setup =
    cfg.kind === "bots"
      ? quickSetup(cfg.mode, {
          seed,
          firstTo,
          teams: {
            A: { level: base, rarity: "epica", difficulty: "normal" },
            B: { level: Math.max(1, Math.min(50, base + DIFFICULTY_LEVEL_OFFSET[cfg.difficulty])), rarity: FOE_RARITY[cfg.difficulty], difficulty: cfg.difficulty },
          },
        })
      : quickSetup(cfg.mode, { seed, level: base, rarity: "epica", firstTo });
  room.match = createMatch(setup);
  room.pen = room.spot = null;
  room.matchRef = seed;
  room.startLineage = {};
  // quem escolheu lugar entra primeiro, para a ordem automática não ocupar o lugar dele
  const seen = new Set<string>();
  const chose = (c: Conn) => (room.seats.has(c.userId) ? 0 : 1);
  for (const c of [...conns].sort((a, b) => chose(a) - chose(b))) {
    if (seen.has(c.userId)) continue;
    seen.add(c.userId);
    assignSlot(room, c);
  }
  if (cfg.pens) {
    // disputa avulsa: não tem partida; ela já nasce encerrada no 0 × 0
    room.match.finished = true;
    room.match.winner = "draw";
    room.pen = startPenalties(room.match, seed, true);
    room.feed = ["Disputa de pênaltis!"];
    room.readyAt = Date.now() + 900;
    room.deadline = 0;
    return schedule(room);
  }
  room.feed = [`Nova partida ${cfg.mode}${cfg.kind === "bots" ? ` · bots ${cfg.difficulty}` : " · entre jogadores"}!`];
  room.readyAt = Date.now() + apitoMs(room.match);
  schedule(room);
}

function toLobby(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  room.phase = "lobby";
  for (const p of room.match?.players ?? []) if (p.human) repo.progress.builds.setInMatch(p.human, null);
  room.match = null;
  room.pen = room.spot = null;
  room.pending = {};
  lobbyAll(room);
}

/** Valida a configuração pedida pelo cliente contra o que o jogador já liberou. */
function parseCfg(raw: any, c: Conn, fallback: MatchCfg): MatchCfg | string {
  const mode: ModeId = MODES.includes(raw?.mode) ? raw.mode : fallback.mode;
  const kind: MatchKind = raw?.kind === "jogadores" ? "jogadores" : "bots";
  const difficulty: BotDifficulty = DIFFICULTIES.includes(raw?.difficulty) ? raw.difficulty : fallback.difficulty;
  if (kind === "bots" && !unlocked(c).difficulties[difficulty]) return "Dificuldade ainda trancada";
  // o campo é só visual: qualquer um pode escolher qualquer arena
  const campo: Area = AREAS.includes(raw?.campo) ? raw.campo : fallback.campo;
  return { mode, kind, difficulty, campo, ...(raw?.pens === true ? { pens: true } : {}) };
}

// ---------- partida oficial de evento ----------

function newRoom(id: string): Room {
  return { id, phase: "lobby", cfg: { mode: "5v5", kind: "bots", difficulty: "normal", campo: "regional" }, sockets: new Map(), match: null, pen: null, spot: null, timer: null, readyAt: 0, deadline: 0, feed: [], seq: 0, progress: {}, pending: {}, matchRef: "", startLineage: {}, misses: {}, afk: new Set(), seats: new Map(), pick: { mode: "5v5", kind: "bots" } };
}

/** Abre (ou acha) a sala da partida oficial. Recusa fora da janela ou partida já encerrada. */
function eventRoomFor(matchId: number): Room | string {
  const m = repo.events.match(matchId);
  if (!m) return "Partida não encontrada.";
  const existing = rooms.get(`ev:${m.id}`);
  if (existing) return existing;
  if (m.status === "encerrada") return `Partida encerrada: ${teamInfo(m.home).name} ${m.scoreHome} × ${m.scoreAway} ${teamInfo(m.away).name}.`;
  if (m.status === "jogando") return "Essa partida está sendo simulada agora.";
  const t = repo.events.timing(m);
  if (Date.now() < t.opensAt) return t.window ? "A sala ainda não abriu: espere o começo da janela de jogos." : "A sala abre 10 minutos antes do apito.";
  const room = newRoom(`ev:${m.id}`);
  room.cfg = { mode: EVENT_RULES.mode, kind: "jogadores", difficulty: "normal", campo: "regional", official: true };
  room.event = {
    src: "ev",
    fmt: { mode: EVENT_RULES.mode, halfMs: HALF_MS, intervalMs: INTERVAL_MS, firstTo: null, single: false, knockout: m.stage === "semi" || m.stage === "final", golden: false },
    first: [],
    bench: [],
    matchId: m.id,
    eventId: m.eventId,
    home: m.home,
    away: m.away,
    label: `Jogos Regionais · ${matchLabel(m)}`,
    kickoffAt: t.deadline,
    window: t.window,
    accepted: new Set(),
    started: false,
    owners: repo.events.slotOwners(m),
    clock: null,
    live: new Set(),
    pens: null,
    gone: null,
  };
  rooms.set(room.id, room);
  console.log(`[${room.id}] vestiário aberto: ${m.home} × ${m.away}`);
  return room;
}

/** Sala de uma partida do Blue Lock. Recusa fora da janela, já encerrada ou com jogo anterior pendente. */
function blueLockRoomFor(matchId: number): Room | string {
  const B = repo.bluelock;
  const m = B.match(matchId);
  if (!m || m.phase === "wild") return "Partida não encontrada.";
  const existing = rooms.get(`bl:${m.id}`);
  if (existing) return existing;
  if (m.status === "encerrada") return `Partida encerrada: ${teamInfo(m.home).name} ${m.scoreHome} × ${m.scoreAway} ${teamInfo(m.away).name}.`;
  if (m.status === "jogando") return "Essa partida está sendo simulada agora.";
  if (Date.now() < m.opensAt) return "A sala ainda não abriu.";
  const before = B.waitingFor(m);
  if (before) return `Antes falta terminar: ${blMatchLabel(before)}.`;
  const f = BL_FORMAT[m.phase];
  const room = newRoom(`bl:${m.id}`);
  room.cfg = { mode: B.mode(m), kind: "jogadores", difficulty: "normal", campo: "bluelock", official: true };
  room.event = {
    src: "bl",
    // EVENT_HALF_MS e EVENT_INTERVAL_MS (testes) valem aqui também
    fmt: { mode: B.mode(m), halfMs: Number(process.env.EVENT_HALF_MS) || f.halfMs, intervalMs: Number(process.env.EVENT_INTERVAL_MS) || f.intervalMs, firstTo: f.firstTo, single: f.single, knockout: f.knockout, golden: false },
    first: [],
    bench: Object.values(m.rosters.home2 ?? {}).filter((x) => !isBotRef(x)),
    matchId: m.id,
    eventId: m.editionId,
    home: m.home,
    away: m.away,
    label: `Blue Lock · ${blMatchLabel(m)}`,
    kickoffAt: m.deadline,
    window: true,
    accepted: new Set(),
    started: false,
    owners: B.slotOwners(m),
    clock: null,
    live: new Set(),
    pens: null,
    gone: null,
  };
  rooms.set(room.id, room);
  console.log(`[${room.id}] vestiário aberto: ${m.home} × ${m.away}`);
  return room;
}

/** Apito inicial: reivindica a partida (o bot desiste de simular) e põe as fichas escaladas em campo. */
function kickoffEvent(room: Room) {
  const ev = room.event!;
  const store = ev.src === "bl" ? repo.bluelock : repo.events;
  const m: BlMatch | EventMatch | null = store.match(ev.matchId);
  ev.started = true;
  if (!m || m.status !== "agendada" || !store.claim(m.id)) {
    const done = m ? store.match(m.id) : null;
    ev.gone = done?.status === "encerrada" ? `Resultado: ${teamInfo(done.home).name} ${done.scoreHome} × ${done.scoreAway} ${teamInfo(done.away).name}` : "A partida já foi simulada pelo bot.";
    lobbyAll(room);
    return;
  }
  // escalação travada no apito (o capitão pode ter mexido no vestiário)
  ev.owners = ev.src === "bl" ? repo.bluelock.slotOwners(m as BlMatch) : repo.events.slotOwners(m as EventMatch);
  const sides = ev.src === "bl" ? repo.bluelock.sides(m as BlMatch) : repo.events.sides(m as EventMatch);
  const seed = `${ev.src === "bl" ? "bluelock" : "evento"}-${m.id}-${Date.now()}`;
  room.match = applyFormat(createMatch(rosterSetup(ev.fmt.mode, { seed, home: sides.home, away: sides.away, turnsPerHalf: 999 })), { ...ev.fmt, sim: 1 });
  room.matchRef = seed;
  room.phase = "match";
  room.progress = {};
  room.pending = {};
  room.startLineage = {};
  room.afk = new Set();
  room.misses = {};
  for (const c of room.sockets.values()) assignSlot(room, c);
  const now = Date.now();
  ev.clock = { half: ev.fmt.single ? 2 : 1, endsAt: now + ev.fmt.halfMs, intervalUntil: 0, ...(ev.fmt.single ? { single: true } : {}) };
  room.feed = [`Apito inicial! ${teamInfo(m.home).name} × ${teamInfo(m.away).name}`];
  room.readyAt = now + apitoMs(room.match);
  schedule(room);
  broadcast(room, null, null);
  console.log(`[${room.id}] apito: ${ev.live.size} humano(s) em campo`);
}

/** Relógio das salas oficiais (1×/s): apito, fim do 1º tempo, intervalo, fim de jogo e limpeza. */
function eventTick() {
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    const ev = room.event;
    if (!ev) continue;
    if (!ev.started) {
      if (!room.sockets.size) {
        // vestiário vazio depois da tolerância: o bot simula; a sala some
        if (now > ev.kickoffAt + EVENT_RULES.noShowGraceMs) rooms.delete(room.id);
        continue;
      }
      const expected = new Set([...Object.values(ev.owners.A), ...Object.values(ev.owners.B)].filter(Boolean) as string[]);
      const here = new Set([...room.sockets.values()].map((c) => c.userId));
      // começa no horário (ou no limite da janela); antes, com a maioria de cada escola aceitando ou, sem janela,
      // quando toda a escalação humana chegou
      const all = expected.size > 0 && (ev.window ? acceptOf(room, "A").ok && acceptOf(room, "B").ok : [...expected].every((id) => here.has(id)));
      if (now >= ev.kickoffAt || all) kickoffEvent(room);
      continue;
    }
    const s = room.match;
    if (s && !s.finished && ev.clock) {
      const ck = ev.clock;
      if (ck.intervalUntil && now >= ck.intervalUntil) {
        ck.intervalUntil = 0;
        ck.endsAt = now + ev.fmt.halfMs;
        room.feed = ["Começa o 2º tempo!", ...room.feed].slice(0, 6);
        room.readyAt = now + 600;
        schedule(room);
        broadcast(room, null, null);
      } else if (!ck.intervalUntil && !ck.stoppage && now >= ck.endsAt) {
        const r = forceHalfEnd(s);
        if (r.stoppage) {
          // acréscimos: o jogo segue até o lance terminar; o play() fecha o tempo
          ck.stoppage = true;
          room.feed = ["Acréscimos: o lance continua", ...room.feed].slice(0, 6);
          broadcast(room, null, null);
          continue;
        }
        if (room.timer) clearTimeout(room.timer);
        room.timer = null;
        room.feed = [r.summary, ...room.feed].slice(0, 6);
        if (!s.finished) halftime(room);
        else if (!toGolden(room) && !toPenalties(room)) finishMatch(room);
        room.readyAt = now + eventsMs(r.events);
        schedule(room);
        broadcast(room, r.events, null);
      }
    }
    // partida acabou e todo mundo saiu: fecha a sala
    if (!room.sockets.size && (!s || isOver(room))) {
      if (room.timer) clearTimeout(room.timer);
      rooms.delete(room.id);
      console.log(`[${room.id}] sala oficial fechada`);
    }
  }
}
setInterval(eventTick, 1000);

/** Pega-pega do Blue Lock (Teste de Entrada e Wild Card). */
const blRooms = blueLockRooms(repo, send);

// o saguão mostra as salas que abrem e as partidas ao vivo: atualiza quem está nele de vez em quando
setInterval(() => {
  // banco fora do ar por um instante não pode derrubar o servidor (e as partidas em andamento) por causa de um redesenho
  try {
    repo.leitura(() => {
      for (const room of rooms.values()) if (!room.event && room.phase === "lobby") lobbyAll(room);
    });
  } catch (e) {
    console.error("saguão:", e);
  }
}, 20_000);

// ---------- treino focado ----------

function drillView(st: DrillState) {
  return { drill: st.drill, level: st.level, attempt: st.attempt, score: st.score, hits: st.hits, crits: st.crits, finished: st.finished, log: st.log, chances: st.finished ? [] : drillChances(st) };
}

function startDrill(c: Conn, raw: any): DrillState | string {
  const id = raw?.drill as DrillId;
  const level = Number(raw?.level) as 1 | 2 | 3;
  if (!DRILLS.includes(id) || ![1, 2, 3].includes(level)) return "Treino inválido";
  const def = DRILL_DEFS[id];
  if (def.keeperOnly && c.char.position !== "goleiro") return "Treino só para goleiros";
  if (!unlocked(c).drillLevels[level - 1]) return "Nível de treino trancado";
  c.char = repo.getCharacter(c.userId) ?? c.char;
  const main = getLineage(c.char.lineages[0]);
  const gear = repo.gearOf(c.userId).gear;
  // a maestria do treino vai para a principal de AGORA (início do treino), mesmo se trocar no meio
  const seed = `${c.userId}-${Date.now()}`;
  c.drillLineage = c.char.lineages[0];
  c.drillRef = seed;
  return createDrill(id, level, c.char.attrs, gear, main ? DICE_BY_RARITY[main.rarity] : undefined, seed);
}

function finishDrill(c: Conn, st: DrillState) {
  const r = drillResult(st);
  const materials: Partial<Record<MaterialId, number>> = { [r.material]: r.qty };
  if (r.essence) materials[r.essence] = 1;
  repo.grant(c.userId, { coins: r.coins, materials }, `treino ${st.drill} ${st.level}`);
  // sem XP de personagem: maestria (com a regra de treino) + missão de Treinamento + sessão do ciclo especializado
  const lineage = c.drillLineage ?? c.char.lineages[0];
  const out = repo.progress.recordDrill({ drillRef: c.drillRef ?? `${c.userId}-${Date.now()}`, discordId: c.userId, lineage, drill: st.drill, level: st.level, raw: r.xp });
  c.char = repo.getCharacter(c.userId) ?? c.char;
  const rarity: ItemRarity = st.level === 3 ? "epica" : st.level === 2 ? "rara" : "comum";
  const drops: Drop[] = Object.entries(materials).map(([m, q]) => ({ kind: "material", material: m as MaterialId, qty: q!, rarity }));
  const ms = out.mastery;
  return {
    xp: ms.gain,
    raw: r.xp,
    lineage: getLineage(lineage)?.name ?? lineage,
    coins: r.coins,
    drops,
    level: ms.after.level,
    levelsUp: ms.levelsUp,
    xpInto: ms.after.into,
    xpNeed: ms.after.need,
    missions: out.missions.map((m) => m.def.name),
    cycle: !!out.trainingCounted,
  };
}

// ---------- aula do tutorial ----------

function sendAula(ws: WebSocket, c: Conn, events: MatchEvent[] | null) {
  const a = c.aula!;
  send(ws, {
    type: "state",
    seq: ++a.seq,
    match: a.state,
    you: a.state.players.find((p) => p.human === c.userId)?.id ?? null,
    events,
    actor: events ? a.state.players.find((p) => p.human === c.userId)?.id ?? null : null,
    feed: [],
    deadline: 0,
    now: Date.now(),
    aula: { id: a.plan[a.i], i: a.i, n: a.plan.length, cleared: a.cleared, result: a.result },
  });
}

function openLesson(c: Conn, i: number) {
  const a = c.aula!;
  a.i = i;
  a.cleared = false;
  a.state = createLesson(a.plan[i], a.player, `aula-${c.userId}-${i}-${Date.now()}`);
  a.readyAt = Date.now() + 300;
}

function startAula(room: Room, ws: WebSocket, c: Conn): string | null {
  c.char = repo.getCharacter(c.userId) ?? c.char;
  const roster = repo.rosterOf(c.userId);
  if (!roster) return "Não achei a sua ficha.";
  const player: LessonPlayer = { id: c.userId, keeper: c.char.position === "goleiro", roster: { ...roster, name: c.name } };
  c.aula = { player, plan: lessonsFor(player), i: 0, state: null as unknown as MatchState, seq: 0, readyAt: 0, cleared: false, result: null };
  releaseSlot(room, c.userId);
  openLesson(c, 0);
  sendAula(ws, c, null);
  return null;
}

/** Última lição concluída: marca a aula e paga a recompensa (o banco garante uma vez por conta). */
function finishAula(c: Conn): AulaResult {
  const from = (repo.getCharacter(c.userId) ?? c.char).level;
  repo.tutorial.mark(c.userId, "aula");
  const r = repo.tutorial.claim(c.userId);
  c.char = repo.getCharacter(c.userId) ?? c.char;
  return { paid: r.ok ? r.reward : null, from, level: c.char.level };
}

function aulaTurn(ws: WebSocket, c: Conn, input: TurnInput) {
  const a = c.aula!;
  if (a.cleared || Date.now() < a.readyAt - 150) return;
  const t = playLesson(a.plan[a.i], a.state, input);
  if (!t) return send(ws, { type: "aula_hint" });
  a.state = t.state;
  a.cleared = true;
  a.readyAt = Date.now() + eventsMs(t.events);
  if (a.i === a.plan.length - 1) a.result = finishAula(c);
  sendAula(ws, c, t.events);
}

/** Primeira vez na Activity: a aula abre sozinha (dá para pular). */
const firstTime = (c: Conn) => !repo.tutorial.view(c.userId).checks.aula && !repo.tutorial.played(c.userId);

// ---------- HTTP + Vite ----------

const httpServer = createServer();

/** Na hospedagem o cliente já vem montado (scripts/montar.mjs); no PC, o Vite monta na hora. */
async function clientServer(): Promise<(req: IncomingMessage, res: ServerResponse) => void> {
  if (process.env.NODE_ENV === "production") return staticServer(fileURLToPath(new URL("../client-dist", import.meta.url)));
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    root,
    configFile: false,
    appType: "spa",
    envDir: false,
    define: { __DISCORD_CLIENT_ID__: JSON.stringify(CLIENT_ID) },
    server: { middlewareMode: true, hmr: false, allowedHosts: true },
  });
  return (req, res) => vite.middlewares(req, res);
}
const serveClient = await clientServer();

const publicUrl = { url: "" };

const IMAGE_TYPE: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

httpServer.on("request", async (req, res) => {
  rememberPublicUrl(req, repo, publicUrl);
  // retrato do jogador na partida: a foto da ficha aprovada (a mesma que o Discord já mostra no canal de fichas)
  const pm = req.method === "GET" ? /^\/api\/portrait\/([^/?]+)/.exec(req.url ?? "") : null;
  if (pm) {
    const f = repo.fichas.approvedOf(decodeURIComponent(pm[1]));
    const img = f ? repo.fichas.photo(f.id) : null;
    if (!img) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("sem foto");
      return;
    }
    const ext = img.name.split(".").pop()?.toLowerCase() ?? "";
    res.writeHead(200, { "Content-Type": IMAGE_TYPE[ext] ?? "application/octet-stream", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" });
    res.end(Buffer.from(img.data));
    return;
  }
  const inicio = performance.now();
  lerMedidaDoBanco();
  if (await handleSite(req, res, repo, devLoginAllowed)) {
    // o que demora vai para o log com o tempo de banco: é como se acha o que está lento
    const ms = performance.now() - inicio;
    if (ms > LENTO_MS) {
      const b = lerMedidaDoBanco();
      console.warn(`[lento] ${req.method} ${req.url?.split("?")[0]}: ${Math.round(ms)} ms (banco: ${b.consultas} consultas, ${Math.round(b.ms)} ms, pior ${Math.round(b.pior)} ms em ${b.piorSql})`);
    }
    return;
  }
  if (req.method === "POST" && req.url === "/api/token") {
    try {
      const { code } = await readJson(req);
      if (typeof code !== "string") throw new Error("code ausente");
      const access_token = await exchangeCode(code);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token }));
    } catch (e) {
      console.error(e);
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: String(e) }));
    }
    return;
  }
  // arte, ícones e fontes ficam no aparelho de quem abre pelo endereço público (celular não baixa tudo de novo);
  // em localhost continua sem cache, para ver a arte nova na hora
  if (process.env.NODE_ENV !== "production" && req.headers["cf-connecting-ip"] && /^\/(arte|icons|fonts)\//.test(req.url ?? "")) {
    const writeHead = res.writeHead.bind(res) as (status: number, headers?: Record<string, unknown>) => typeof res;
    res.writeHead = ((status: number, headers?: Record<string, unknown>) =>
      writeHead(status, status === 200 || status === 304 ? { ...headers, "Cache-Control": "public, max-age=3600, stale-while-revalidate=604800" } : headers)) as typeof res.writeHead;
  }
  serveClient(req, res);
});

// ---------- WebSocket /ws ----------

const wss = new WebSocketServer({ noServer: true });

// a hospedagem derruba conexão parada (~2 min): sem isto, quem espera no vestiário cai sozinho. O navegador responde sem código.
setInterval(() => {
  for (const ws of wss.clients) if (ws.readyState === ws.OPEN) ws.ping();
}, 30_000);

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname !== "/ws") return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

/** Login de teste fora do Discord: só com ACTIVITY_DEV_LOGIN=1 e só direto em localhost (nunca pelo túnel). */
function devLoginAllowed(req: IncomingMessage) {
  const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "");
  return process.env.ACTIVITY_DEV_LOGIN === "1" && local && !req.headers["cf-connecting-ip"];
}

wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  let room: Room | null = null;
  let conn: Conn | null = null;
  const err = (text: string) => send(ws, { type: "error", text });

  ws.on("message", async (raw) => {
    let msg: any;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === "join" && !room) {
      if (typeof msg.instanceId !== "string") return ws.close();
      try {
        let u: DiscordUser;
        const dev = !!msg.dev && devLoginAllowed(req);
        if (dev) {
          const name = String(msg.name ?? "Dev").slice(0, 20);
          u = { id: `dev:${name}`, username: name, global_name: name, avatar: null };
        } else {
          if (typeof msg.accessToken !== "string") return ws.close();
          // identidade vem do Discord, nunca do cliente
          u = await fetchUser(msg.accessToken);
        }
        const display = u.global_name ?? u.username;
        // ficha do jogador: nasce só pelo /ficha (aprovada pelos registradores). No teste local (dev) ainda
        // cria na hora, e dá para escolher a linhagem com ?lin= e ?pos=goleiro
        const char =
          repo.getCharacter(u.id) ??
          (dev
            ? repo.createCharacter({
                discordId: u.id,
                name: display,
                lineage: typeof msg.lin === "string" ? msg.lin : undefined,
                position: msg.pos === "goleiro" ? "goleiro" : "linha",
              })
            : null);
        if (!char) {
          const pending = repo.fichas.pendingOf(u.id);
          send(ws, { type: "noFicha", text: pending ? "Sua ficha está em análise. Assim que for aprovada, abra a atividade de novo." : "Você ainda não tem ficha. Use /ficha no canal de fichas do servidor e espere a aprovação." });
          return ws.close();
        }
        // a instância nunca usa o prefixo das salas oficiais
        const home = String(msg.instanceId).replace(/^(ev|bl):/, "inst:");
        conn = { userId: u.id, name: display, char, dev, drill: null, home };
        room = rooms.get(home) ?? null;
        if (!room) {
          room = newRoom(home);
          // sala nova começa no campo da área de quem abriu
          room.cfg.campo = char.area;
          rooms.set(room.id, room);
        }
        room.sockets.set(ws, conn);
        console.log(`[${room.id}] entrou ${u.username} (${room.sockets.size} conexões) · ${char.lineages.join("/")} nível ${char.level}`);
        // atalho de teste: ?mode= na URL já começa a partida
        if (room.phase === "lobby" && msg.start) {
          const cfg = parseCfg(msg.start, conn, room.cfg);
          if (typeof cfg !== "string") {
            newMatch(room, cfg);
            broadcast(room, null, null);
            return;
          }
        }
        if (room.phase === "match") {
          assignSlot(room, conn);
          if (room.match && (kickOf(room) || getPlayer(room.match, room.match.actor).human === conn.userId)) schedule(room);
          broadcast(room, null, null);
        }
        // ficha nova cai direto na aula; nos testes (dev), só com ?aula=1
        if (room.phase === "lobby" && (dev ? msg.aula : firstTime(conn))) startAula(room, ws, conn);
        lobbyAll(room);
      } catch (e) {
        console.error(e);
        ws.close();
      }
      return;
    }

    if (!room || !conn) return;
    const r = room;
    const c = conn;

    /** Troca a conexão de sala (instância ↔ partida oficial), como se tivesse saído de uma e entrado na outra. */
    const moveTo = (next: Room) => {
      if (next === r) return;
      leaveRoom(r, ws, c);
      room = next;
      next.sockets.set(ws, c);
      if (next.phase === "match" && next.match) {
        assignSlot(next, c);
        if (kickOf(next) || getPlayer(next.match, next.match.actor).human === c.userId) schedule(next);
        broadcast(next, null, null);
      }
      lobbyAll(next);
    };

    // na aula só valem as mensagens dela
    if (c.aula && msg.type !== "turn" && !String(msg.type).startsWith("aula_")) return;
    // no pega-pega e na Prova dos 100, só as mensagens deles
    if (c.pega && !String(msg.type).startsWith("pega_")) return;
    if (c.prova && !String(msg.type).startsWith("prova")) return;
    const inMatchNow = () => r.phase === "match" && !!r.match && !isOver(r) && r.match.players.some((p) => p.human === c.userId);

    switch (msg.type) {
      case "ev_join": {
        if (c.drill) return err("Saia do treino primeiro.");
        if (inMatchNow()) return err("Termine (ou saia) da partida atual primeiro.");
        const target = msg.src === "bl" ? blueLockRoomFor(Number(msg.matchId)) : eventRoomFor(Number(msg.matchId));
        if (typeof target === "string") {
          // redesenha o saguão: o botão "Entrar na partida" fica desligado depois do clique
          sendLobby(r, ws, c);
          return err(target);
        }
        moveTo(target);
        return;
      }
      case "pega_join": {
        if (busy(c) && !c.pega) return err("Saia do treino primeiro.");
        if (c.pega || r.event || inMatchNow()) return err("Termine (ou saia) da partida atual primeiro.");
        const room = blRooms.join(c.userId, c.name, ws, msg.matchId ? Number(msg.matchId) : null);
        if (typeof room === "string") return err(room);
        c.pega = room;
        releaseSlot(r, c.userId);
        return;
      }
      case "pega_move":
        if (c.pega) blRooms.move(c.pega, c.userId, msg.input ?? {});
        return;
      case "pega_accept":
        if (c.pega) blRooms.accept(c.pega, c.userId, msg.on !== false);
        return;
      case "pega_exit": {
        if (!c.pega) return;
        blRooms.leave(c.pega, c.userId, ws);
        c.pega = null;
        if (r.phase === "match") assignSlot(r, c), broadcast(r, null, null);
        sendLobby(r, ws, c);
        return;
      }
      case "prova_start": {
        if (busy(c) || r.event || inMatchNow()) return err("Termine (ou saia) da partida atual primeiro.");
        const res = repo.bluelock.provaStart(c.userId, msg.drill as DrillId);
        if (!res.ok) return err(res.error);
        c.prova = true;
        releaseSlot(r, c.userId);
        send(ws, { type: "prova", view: provaView(res.state), roll: null });
        return;
      }
      case "prova": {
        if (!c.prova) return;
        const res = repo.bluelock.provaShot(c.userId, Number(msg.option));
        if (!res.ok) return err(res.error);
        send(ws, { type: "prova", view: provaView(res.state), roll: { ...res.roll, who: c.name } });
        return;
      }
      case "prova_exit": {
        c.prova = false;
        if (r.phase === "match") assignSlot(r, c), broadcast(r, null, null);
        sendLobby(r, ws, c);
        return;
      }
      case "bl_prefs":
      case "bl_pair":
      case "bl_vote": {
        const ed = repo.bluelock.active();
        if (!ed) return err("Não há Blue Lock em andamento.");
        const res =
          msg.type === "bl_prefs"
            ? repo.bluelock.setPrefs(ed.id, c.userId, Array.isArray(msg.ids) ? msg.ids.map(String) : [])
            : msg.type === "bl_pair"
              ? repo.bluelock.setPair(ed.id, c.userId, String(msg.team))
              : repo.bluelock.vote(ed.id, c.userId, Number(msg.matchId), String(msg.ref), !!msg.keeper);
        if (!res.ok) return err(res.error);
        sendLobby(r, ws, c);
        return;
      }
      case "ev_accept": {
        const ev = r.event;
        if (!ev || !ev.window || ev.started) return;
        if (![...Object.values(ev.owners.A), ...Object.values(ev.owners.B), ...ev.bench].includes(c.userId)) return err("Só quem está escalado aceita a partida.");
        if (msg.on === false) ev.accepted.delete(c.userId);
        else ev.accepted.add(c.userId);
        lobbyAll(r);
        return;
      }
      case "ev_lineup": {
        const ev = repo.events.active();
        const entry = ev ? repo.events.entryOf(ev.id, c.userId) : null;
        if (!ev || !entry) return err("Você não está inscrito no evento.");
        const res = repo.events.setLineup(ev.id, entry.team, String(msg.slot), msg.id ? String(msg.id) : null, c.userId);
        if (!res.ok) return err(res.error);
        // vestiário aberto da escola: escalação nova já aparece lá
        for (const x of rooms.values()) if (x.event?.src === "ev" && !x.event.started && (x.event.home === entry.team || x.event.away === entry.team)) {
          const m = repo.events.match(x.event.matchId);
          if (m) x.event.owners = repo.events.slotOwners(m);
          lobbyAll(x);
        }
        sendLobby(r, ws, c);
        return;
      }
      case "ev_spot": {
        // posições iniciais: uma casa (slot + x + y) ou uma formação pronta (preset)
        const ev = repo.events.active();
        const entry = ev ? repo.events.entryOf(ev.id, c.userId) : null;
        if (!ev || !entry) return err("Você não está inscrito no evento.");
        const res = msg.preset ? repo.events.setSpotPreset(ev.id, entry.team, String(msg.preset), c.userId) : repo.events.setSpot(ev.id, entry.team, String(msg.slot), { x: Number(msg.x), y: Number(msg.y) }, c.userId);
        // recusado também redesenha: o campo volta ao que está salvo
        sendLobby(r, ws, c);
        if (!res.ok) return err(res.error);
        return;
      }
      case "afk_back": {
        r.afk.delete(c.userId);
        r.misses[c.userId] = 0;
        if (r.match && (kickOf(r) || (!r.match.finished && getPlayer(r.match, r.match.actor).human === c.userId))) schedule(r);
        broadcast(r, null, null);
        return;
      }
      case "turn": {
        if (c.aula) {
          if (msg.input && typeof msg.input === "object" && msg.input.action) aulaTurn(ws, c, msg.input as TurnInput);
          return;
        }
        const s = r.match;
        if (!s || c.drill || inInterval(r) || kickOf(r)) return;
        const actor = getPlayer(s, s.actor);
        if (s.finished || actor.human !== c.userId) return;
        if (Date.now() < r.readyAt - 150) return;
        if (!msg.input || typeof msg.input !== "object" || !msg.input.action) return;
        r.misses[c.userId] = 0;
        r.afk.delete(c.userId);
        // o motor valida tudo (partes inválidas viram "ficar parado")
        play(r, msg.input as TurnInput);
        return;
      }
      case "pen": {
        // `n`: a cobrança que estava na tela; um toque atrasado não vale para a próxima
        const pen = kickOf(r);
        if (!pen || busy(c) || msg.n !== kickNo(pen) || !isZone(msg.zone)) return;
        if (Date.now() < r.readyAt - 150) return;
        const uid = (id: string) => getPlayer(r.match!, id).human;
        if (uid(pen.shooter) === c.userId && pen.shot === null) pen.shot = msg.zone;
        else if (uid(pen.guard) === c.userId && pen.guess === null) pen.guess = msg.zone;
        else return;
        r.misses[c.userId] = 0;
        r.afk.delete(c.userId);
        schedule(r);
        broadcast(r, null, null);
        return;
      }
      case "start": {
        if (r.event) return;
        if (r.phase === "match" && r.match && !isOver(r)) return;
        const cfg = parseCfg(msg.cfg ?? msg, c, r.cfg);
        if (typeof cfg === "string") return err(cfg);
        r.pick = { mode: cfg.mode, kind: cfg.kind };
        newMatch(r, cfg);
        broadcast(r, null, null);
        lobbyAll(r);
        return;
      }
      case "room_cfg": {
        // troca de modo ou tipo no saguão vale para todos; lugares que deixam de existir voltam ao automático
        if (r.event) return;
        if (MODES.includes(msg.mode)) r.pick.mode = msg.mode;
        if (msg.kind === "bots" || msg.kind === "jogadores") r.pick.kind = msg.kind;
        for (const [id, seat] of r.seats) {
          const who = [...r.sockets.values()].find((x) => x.userId === id);
          if (!who || seatProblem(seat, who, r.pick.mode, r.pick.kind)) r.seats.delete(id);
        }
        lobbyAll(r);
        return;
      }
      case "seat": {
        if (r.event) return;
        // null = volta para o automático
        if (msg.seat == null) {
          r.seats.delete(c.userId);
          lobbyAll(r);
          return;
        }
        const seat = String(msg.seat);
        const problem = seatProblem(seat, c, r.pick.mode, r.pick.kind);
        if (problem) return err(problem);
        const owner = [...r.seats].find(([id, s]) => s === seat && id !== c.userId);
        if (owner) return err(`${nameIn(r, owner[0])} já escolheu esse lugar.`);
        r.seats.set(c.userId, seat);
        lobbyAll(r);
        return;
      }
      case "lobby": {
        // na sala oficial, "saguão" = voltar para a sala da instância (a partida segue com a IA)
        if (r.event) {
          const home = rooms.get(c.home) ?? newRoom(c.home);
          rooms.set(home.id, home);
          moveTo(home);
          return;
        }
        if (r.match && !isOver(r)) return;
        toLobby(r);
        return;
      }
      case "pick": {
        const cards = r.pending[c.userId];
        const idx = Number(msg.index);
        if (!cards || !(idx >= 0 && idx < cards.length)) return;
        delete r.pending[c.userId];
        repo.grant(c.userId, dropsToGrant([cards[idx]]), "carta");
        c.char = repo.getCharacter(c.userId) ?? c.char;
        const prog = r.progress[c.userId];
        if (prog) prog.picked = { index: idx, cards };
        send(ws, { type: "picked", index: idx, cards });
        return;
      }
      case "drill_start": {
        if (busy(c) || r.event) return;
        const st = startDrill(c, msg);
        if (typeof st === "string") return err(st);
        c.drill = st;
        releaseSlot(r, c.userId);
        send(ws, { type: "drill", view: drillView(st), roll: null, result: null });
        return;
      }
      case "drill": {
        const st = c.drill;
        if (!st || st.finished) return;
        const res = drillAttempt(st, Number(msg.option));
        if (!res) return;
        const roll: RollView = { ...res.roll, who: c.name };
        const result = st.finished ? finishDrill(c, st) : null;
        send(ws, { type: "drill", view: drillView(st), roll, result });
        return;
      }
      case "aula_start": {
        if (c.aula || c.drill || r.event) return;
        if (inMatchNow()) return err("Termine a partida atual primeiro.");
        const problem = startAula(r, ws, c);
        if (problem) return err(problem);
        return;
      }
      case "aula_next": {
        const a = c.aula;
        if (!a?.cleared || a.i >= a.plan.length - 1) return;
        openLesson(c, a.i + 1);
        sendAula(ws, c, null);
        return;
      }
      case "aula_exit": {
        if (!c.aula) return;
        c.aula = null;
        if (r.phase === "match") {
          assignSlot(r, c);
          broadcast(r, null, null);
        }
        sendLobby(r, ws, c);
        return;
      }
      case "drill_exit": {
        c.drill = null;
        if (r.phase === "match") {
          assignSlot(r, c);
          broadcast(r, null, null);
        }
        sendLobby(r, ws, c);
        return;
      }
    }
  });

  ws.on("close", () => {
    if (!room || !conn) return;
    if (conn.pega) blRooms.leave(conn.pega, conn.userId, ws);
    leaveRoom(room, ws, conn);
  });
});

/** Conexão sai da sala. Sala de instância vazia fecha; sala oficial segue com a IA até o fim (o relógio limpa). */
function leaveRoom(room: Room, ws: WebSocket, conn: Conn) {
  room.sockets.delete(ws);
  if (room.sockets.size === 0 && !room.event) {
    if (room.timer) clearTimeout(room.timer);
    rooms.delete(room.id);
    console.log(`[${room.id}] sala fechada`);
    return;
  }
  if (![...room.sockets.values()].some((x) => x.userId === conn.userId)) room.seats.delete(conn.userId);
  releaseSlot(room, conn.userId);
  broadcast(room, null, null);
  lobbyAll(room);
}

// reinício no meio de uma partida oficial: a sala se perdeu, a partida volta a abrir
const orphans = repo.events.releaseOrphans() + repo.bluelock.releaseOrphans();
if (orphans) console.log(`${orphans} partida(s) oficial(is) sem sala depois do reinício: abertas de novo`);

/** Pedido do portal ou atraso do processo que passar disso vai para o log. */
const LENTO_MS = 1500;
// o processo é um só: quando algo o segura, todo botão espera junto
let batida = performance.now();
setInterval(() => {
  const atraso = performance.now() - batida - 500;
  if (atraso > LENTO_MS) console.warn(`[lento] a Activity ficou ${Math.round(atraso)} ms sem responder`);
  batida = performance.now();
}, 500).unref();

httpServer.listen(PORT, () => {
  startReconcile(repo);
  console.log(`Activity rodando em http://localhost:${PORT} · banco: ${nomeDoBanco(DB_FILE)}${UNLOCK_ALL ? " · tudo liberado" : ""}`);
});
