import { createServer, type IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer as createVite } from "vite";
import { WebSocketServer, type WebSocket } from "ws";
import {
  DICE_BY_RARITY,
  DIFFICULTIES,
  DIFFICULTY_AREA,
  DRILL_DEFS,
  DRILL_LEVEL_AREA,
  DRILLS,
  HUMAN_TURN_MS,
  areaReached,
  friendlyReward,
  getLineage,
  matchReward,
  matchXp,
  levelFromXp,
  masteryFromXp,
  type BotDifficulty,
  type Drop,
  type DrillId,
  type ItemRarity,
  type MaterialId,
  type ModeId,
} from "@ego/content";
import { dayKey, openDb, talentFx, type CharacterRow, type Grant } from "@ego/db";
import {
  DIFFICULTY_LEVEL_OFFSET,
  applyTurn,
  botTurn,
  createDrill,
  createMatch,
  drillAttempt,
  drillChances,
  drillResult,
  gearBuffs,
  getPlayer,
  maxFolegoOf,
  quickSetup,
  type DrillState,
  type MatchEvent,
  type MatchState,
  type PlayerState,
  type RollView,
  type TurnInput,
} from "@ego/rules";
import { eventsMs } from "../client/timing";
import { handleSite, rememberPublicUrl } from "./site";

const PORT = Number(process.env.ACTIVITY_PORT ?? 5173);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Faltam DISCORD_CLIENT_ID e/ou DISCORD_CLIENT_SECRET no .env");
  process.exit(1);
}

const root = fileURLToPath(new URL("../client", import.meta.url));
const MODES: ModeId[] = ["3v3", "4v4", "5v5"];
const DB_FILE = process.env.ACTIVITY_DB ?? fileURLToPath(new URL("../../../data/ego.db", import.meta.url));
const repo = openDb(DB_FILE);
/** Libera todas as dificuldades e níveis de treino (testes; as áreas só avançam com as competições da fase 9). */
const UNLOCK_ALL = process.env.ACTIVITY_UNLOCK_ALL === "1";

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
type Conn = { userId: string; name: string; char: CharacterRow; dev: boolean; drill: DrillState | null; drillLineage?: string; drillRef?: string };
/** Tipo de partida: treino contra bots (com dificuldade e drops) ou entre jogadores (humanos alternando times). */
type MatchKind = "bots" | "jogadores";
/** `official`: partida oficial de evento (só o servidor marca; o cliente nunca escolhe). Não conta para missões de Campo. */
type MatchCfg = { mode: ModeId; kind: MatchKind; difficulty: BotDifficulty; official?: boolean };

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

type Room = {
  id: string;
  phase: "lobby" | "match";
  cfg: MatchCfg;
  sockets: Map<WebSocket, Conn>;
  match: MatchState | null;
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
};
const rooms = new Map<string, Room>();

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

// ---------- perfil e liberações ----------

function unlocked(c: Conn) {
  const all = UNLOCK_ALL || c.dev;
  return {
    difficulties: Object.fromEntries(DIFFICULTIES.map((d) => [d, all || areaReached(c.char.area, DIFFICULTY_AREA[d])])) as Record<BotDifficulty, boolean>,
    drillLevels: ([1, 2, 3] as const).map((l) => all || areaReached(c.char.area, DRILL_LEVEL_AREA[l])),
  };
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
  };
}

function sendLobby(room: Room, ws: WebSocket, c: Conn) {
  send(ws, {
    type: "lobby",
    phase: room.phase,
    cfg: room.cfg,
    profile: profile(c),
    players: [...new Set([...room.sockets.values()].map((x) => x.name))],
    inMatch: !!room.match?.players.some((p) => p.human === c.userId),
  });
}

function lobbyAll(room: Room) {
  for (const [ws, c] of room.sockets) sendLobby(room, ws, c);
}

// ---------- partida ----------

/** Ordem em que humanos de linha ocupam os lugares. Contra bots: todos no Azul. Entre jogadores: alternando. */
function humanSlots(mode: ModeId, kind: MatchKind): string[] {
  const n = mode === "3v3" ? 2 : mode === "4v4" ? 3 : 4;
  const out: string[] = [];
  for (let i = 1; i <= n; i++) kind === "bots" ? out.push(`A${i}`) : out.push(`A${i}`, `B${i}`);
  return out;
}

function broadcast(room: Room, events: MatchEvent[] | null, actor: string | null) {
  if (!room.match) return;
  room.seq++;
  for (const [ws, c] of room.sockets) {
    if (c.drill) continue;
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
    });
  }
}

/** Agenda o próximo turno: bot joga sozinho; humano tem HUMAN_TURN_MS (depois disso o bot joga por ele). */
function schedule(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  const s = room.match;
  if (!s || s.finished) {
    room.deadline = 0;
    return;
  }
  const actor = getPlayer(s, s.actor);
  const wait = Math.max(0, room.readyAt - Date.now());
  if (actor.human) {
    room.deadline = room.readyAt + HUMAN_TURN_MS;
    room.timer = setTimeout(() => play(room, botTurn(s)), wait + HUMAN_TURN_MS);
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
  for (const p of s.players.filter((x) => x.human)) {
    const uid = p.human!;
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
    } else coins = friendlyReward(result, p.stats.goals).coins;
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
}

function play(room: Room, input: TurnInput) {
  if (!room.match) return;
  const r = applyTurn(room.match, input);
  if (room.match.finished) finishMatch(room);
  room.feed = [r.summary, ...room.feed].slice(0, 6);
  room.readyAt = Date.now() + eventsMs(r.events);
  schedule(room);
  broadcast(room, r.events, r.actor);
}

/** A ficha entra no lugar do bot: atributos, linhagens, técnicas, perfil de dado e equipamento. */
function applyCharacter(p: PlayerState, c: Conn) {
  // a ficha pode ter mudado pelo bot (atributos, linhagens, equipamento)
  c.char = repo.getCharacter(c.userId) ?? c.char;
  const ch = c.char;
  const main = getLineage(ch.lineages[0]);
  const g = repo.gearOf(c.userId);
  p.human = c.userId;
  p.name = c.name;
  p.attrs = { ...ch.attrs };
  p.lineages = [...ch.lineages];
  p.loadout = [...ch.loadout];
  p.techs = { ...ch.techs };
  p.variants = { ...ch.variants };
  p.gear = { ...g.gear };
  const tal = talentFx(ch);
  p.gearFx = { folegoRegen: g.folegoRegen + tal.folegoRegen, fluxoGanho: g.fluxoGanho, sprintCusto: g.sprintCusto, cdReduce: tal.cdReduce, uniques: [...g.uniques] };
  p.buffs = gearBuffs(p);
  if (g.uniques.includes("fluxo_inicial")) p.fluxo = Math.max(p.fluxo, 25);
  // traços e Flow da ficha; o fôlego máximo muda com o Físico e os traços
  p.traits = [...(ch.traits ?? [])];
  p.flow = ch.flows?.equipped ?? null;
  const wasFull = p.folego >= p.folegoMax;
  p.folegoMax = maxFolegoOf(p);
  p.folego = wasFull ? p.folegoMax : Math.min(p.folego, p.folegoMax);
  if (main) {
    p.rarity = main.rarity;
    p.profile = { ...DICE_BY_RARITY[main.rarity] };
  }
}

/** Devolve o lugar ao bot original. */
function restoreBot(room: Room, p: PlayerState) {
  const o = room.match!.setup.players.find((x) => x.id === p.id);
  p.human = null;
  p.gear = {};
  p.gearFx = undefined;
  p.buffs = [];
  if (!o) return;
  p.name = o.name;
  p.attrs = { ...o.attrs };
  p.lineages = [...o.lineages];
  p.loadout = [...o.loadout];
  p.techs = { ...(o.techs ?? {}) };
  p.traits = [...(o.traits ?? [])];
  p.flow = o.flow ?? null;
  p.folegoMax = maxFolegoOf(p);
  p.folego = Math.min(p.folego, p.folegoMax);
  p.rarity = o.rarity;
  p.profile = { ...DICE_BY_RARITY[o.rarity] };
}

function assignSlot(room: Room, c: Conn) {
  const s = room.match;
  if (!s || c.drill || s.players.some((p) => p.human === c.userId)) return;
  const keeper = c.char.position === "goleiro";
  const slots = keeper ? (room.cfg.kind === "bots" ? ["AG"] : ["AG", "BG"]) : humanSlots(room.cfg.mode, room.cfg.kind);
  const free = slots.map((id) => getPlayer(s, id)).find((p) => !p.human);
  if (!free) return; // sala cheia: assiste
  applyCharacter(free, c);
  // a maestria vai para a linhagem principal de quando entrou em campo (trocar no meio não desvia o XP)
  room.startLineage[c.userId] ??= c.char.lineages[0];
  repo.progress.builds.setInMatch(c.userId, room.id);
}

function releaseSlot(room: Room, userId: string) {
  if ([...room.sockets.values()].some((c) => c.userId === userId && !c.drill)) return;
  const p = room.match?.players.find((x) => x.human === userId);
  if (!p) return;
  restoreBot(room, p);
  repo.progress.builds.setInMatch(userId, null);
  if (room.match!.actor === p.id) schedule(room);
}

const FOE_RARITY: Record<BotDifficulty, "rara" | "epica" | "lendaria"> = { facil: "rara", normal: "epica", dificil: "epica", infernal: "lendaria" };

function newMatch(room: Room, cfg: MatchCfg) {
  room.cfg = cfg;
  room.phase = "match";
  room.progress = {};
  room.pending = {};
  const conns = [...room.sockets.values()].filter((c) => !c.drill);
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
  room.matchRef = seed;
  room.startLineage = {};
  const seen = new Set<string>();
  for (const c of conns) {
    if (seen.has(c.userId)) continue;
    seen.add(c.userId);
    assignSlot(room, c);
  }
  room.feed = [`Nova partida ${cfg.mode}${cfg.kind === "bots" ? ` · bots ${cfg.difficulty}` : " · entre jogadores"}!`];
  room.readyAt = Date.now() + 900;
  schedule(room);
}

function toLobby(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  room.phase = "lobby";
  for (const p of room.match?.players ?? []) if (p.human) repo.progress.builds.setInMatch(p.human, null);
  room.match = null;
  room.pending = {};
  lobbyAll(room);
}

/** Valida a configuração pedida pelo cliente contra o que o jogador já liberou. */
function parseCfg(raw: any, c: Conn, fallback: MatchCfg): MatchCfg | string {
  const mode: ModeId = MODES.includes(raw?.mode) ? raw.mode : fallback.mode;
  const kind: MatchKind = raw?.kind === "jogadores" ? "jogadores" : "bots";
  const difficulty: BotDifficulty = DIFFICULTIES.includes(raw?.difficulty) ? raw.difficulty : fallback.difficulty;
  if (kind === "bots" && !unlocked(c).difficulties[difficulty]) return "Dificuldade ainda trancada";
  return { mode, kind, difficulty };
}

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

// ---------- HTTP + Vite ----------

const httpServer = createServer();

const vite = await createVite({
  root,
  configFile: false,
  appType: "spa",
  envDir: false,
  define: { __DISCORD_CLIENT_ID__: JSON.stringify(CLIENT_ID) },
  server: { middlewareMode: true, hmr: false, allowedHosts: true },
});

const publicUrl = { url: "" };

httpServer.on("request", async (req, res) => {
  rememberPublicUrl(req, repo, publicUrl);
  if (await handleSite(req, res, repo, devLoginAllowed)) return;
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
  vite.middlewares(req, res);
});

// ---------- WebSocket /ws ----------

const wss = new WebSocketServer({ noServer: true });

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
        conn = { userId: u.id, name: display, char, dev, drill: null };
        room = rooms.get(msg.instanceId) ?? null;
        if (!room) {
          room = { id: msg.instanceId, phase: "lobby", cfg: { mode: "5v5", kind: "bots", difficulty: "normal" }, sockets: new Map(), match: null, timer: null, readyAt: 0, deadline: 0, feed: [], seq: 0, progress: {}, pending: {}, matchRef: "", startLineage: {} };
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
          if (room.match && getPlayer(room.match, room.match.actor).human === conn.userId) schedule(room);
          broadcast(room, null, null);
        }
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

    switch (msg.type) {
      case "turn": {
        const s = r.match;
        if (!s || c.drill) return;
        const actor = getPlayer(s, s.actor);
        if (s.finished || actor.human !== c.userId) return;
        if (Date.now() < r.readyAt - 150) return;
        if (!msg.input || typeof msg.input !== "object" || !msg.input.action) return;
        // o motor valida tudo (partes inválidas viram "ficar parado")
        play(r, msg.input as TurnInput);
        return;
      }
      case "start": {
        if (r.phase === "match" && r.match && !r.match.finished) return;
        const cfg = parseCfg(msg.cfg ?? msg, c, r.cfg);
        if (typeof cfg === "string") return err(cfg);
        newMatch(r, cfg);
        broadcast(r, null, null);
        lobbyAll(r);
        return;
      }
      case "lobby": {
        if (r.match && !r.match.finished) return;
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
        if (c.drill) return;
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
    room.sockets.delete(ws);
    if (room.sockets.size === 0) {
      if (room.timer) clearTimeout(room.timer);
      rooms.delete(room.id);
      console.log(`[${room.id}] sala fechada`);
      return;
    }
    releaseSlot(room, conn.userId);
    broadcast(room, null, null);
    lobbyAll(room);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Activity rodando em http://localhost:${PORT} · banco: ${DB_FILE}${UNLOCK_ALL ? " · tudo liberado" : ""}`);
});
