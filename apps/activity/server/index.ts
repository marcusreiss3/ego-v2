import { createServer, type IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer as createVite } from "vite";
import { WebSocketServer, type WebSocket } from "ws";
import { DICE_BY_RARITY, HUMAN_TURN_MS, getLineage, matchXp, type ModeId } from "@ego/content";
import { openDb, type CharacterRow } from "@ego/db";
import {
  applyTurn,
  botTurn,
  createMatch,
  getPlayer,
  quickSetup,
  type MatchEvent,
  type MatchState,
  type PlayerState,
  type TurnInput,
} from "@ego/rules";
import { eventsMs } from "../client/timing";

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

// ---------- Salas (uma partida por instância da Activity) ----------

type Conn = { userId: string; name: string; char: CharacterRow };
/** Progresso de fim de partida por usuário (mostrado na tela final). */
type Progress = { xp: number; level: number; levelsUp: number; xpInto: number };
type Room = {
  id: string;
  mode: ModeId;
  sockets: Map<WebSocket, Conn>;
  match: MatchState;
  timer: NodeJS.Timeout | null;
  /** Antes disso o cliente ainda está animando o lance anterior. */
  readyAt: number;
  /** Prazo do turno humano (0 = bot). */
  deadline: number;
  feed: string[];
  seq: number;
  progress: Record<string, Progress>;
};
const rooms = new Map<string, Room>();

/** Ordem em que humanos de linha ocupam os lugares (atacantes primeiro, alternando os times). */
function humanSlots(mode: ModeId): string[] {
  const n = mode === "3v3" ? 2 : mode === "4v4" ? 3 : 4;
  const out: string[] = [];
  for (let i = 1; i <= n; i++) out.push(`A${i}`, `B${i}`);
  return out;
}

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room: Room, events: MatchEvent[] | null, actor: string | null) {
  room.seq++;
  for (const [ws, c] of room.sockets) {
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
      progress: room.progress[c.userId] ?? null,
    });
  }
}

/** Agenda o próximo turno: bot joga sozinho; humano tem HUMAN_TURN_MS (depois disso o bot joga por ele). */
function schedule(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  const s = room.match;
  if (s.finished) {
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

/** Fim de partida: XP para cada humano, grava ficha e partida. */
function finishMatch(room: Room) {
  const s = room.match;
  const record = { mode: room.mode, scoreA: s.score.A, scoreB: s.score.B, winner: s.winner ?? "draw", players: [] as { discordId: string; team: "A" | "B"; stats: object; xp: number }[] };
  for (const p of s.players.filter((x) => x.human)) {
    const result = s.winner === "draw" ? "draw" : s.winner === p.team ? "win" : "loss";
    const xp = matchXp(p.stats, result);
    const r = repo.grantXp(p.human!, xp);
    if (r) {
      room.progress[p.human!] = { xp, level: r.after.level, levelsUp: r.levelsUp, xpInto: r.after.xp };
      // a ficha atualizada vale para a próxima partida
      for (const c of room.sockets.values()) if (c.userId === p.human) c.char = r.after;
    }
    record.players.push({ discordId: p.human!, team: p.team, stats: p.stats, xp });
  }
  if (record.players.length) repo.recordMatch(record);
}

function play(room: Room, input: TurnInput) {
  const r = applyTurn(room.match, input);
  if (room.match.finished) finishMatch(room);
  room.feed = [r.summary, ...room.feed].slice(0, 6);
  room.readyAt = Date.now() + eventsMs(r.events);
  schedule(room);
  broadcast(room, r.events, r.actor);
}

/** A ficha entra no lugar do bot: atributos, linhagens, técnicas e perfil de dado. */
function applyCharacter(p: PlayerState, c: Conn) {
  const ch = c.char;
  const main = getLineage(ch.lineages[0]);
  p.human = c.userId;
  p.name = c.name;
  p.attrs = { ...ch.attrs };
  p.lineages = [...ch.lineages];
  p.loadout = [...ch.loadout];
  p.techs = { ...ch.techs };
  p.variants = { ...ch.variants };
  if (main) {
    p.rarity = main.rarity;
    p.profile = { ...DICE_BY_RARITY[main.rarity] };
  }
}

/** Devolve o lugar ao bot original. */
function restoreBot(room: Room, p: PlayerState) {
  const o = room.match.setup.players.find((x) => x.id === p.id);
  p.human = null;
  if (!o) return;
  p.name = o.name;
  p.attrs = { ...o.attrs };
  p.lineages = [...o.lineages];
  p.loadout = [...o.loadout];
  p.techs = { ...(o.techs ?? {}) };
  p.rarity = o.rarity;
  p.profile = { ...DICE_BY_RARITY[o.rarity] };
}

function assignSlot(room: Room, c: Conn) {
  const s = room.match;
  if (s.players.some((p) => p.human === c.userId)) return;
  const slots = c.char.position === "goleiro" ? ["AG", "BG"] : humanSlots(room.mode);
  const free = slots.map((id) => getPlayer(s, id)).find((p) => !p.human);
  if (!free) return; // sala cheia: assiste
  applyCharacter(free, c);
}

function releaseSlot(room: Room, userId: string) {
  if ([...room.sockets.values()].some((c) => c.userId === userId)) return;
  const p = room.match.players.find((x) => x.human === userId);
  if (!p) return;
  restoreBot(room, p);
  if (room.match.actor === p.id) schedule(room);
}

function newMatch(room: Room, mode: ModeId) {
  room.mode = mode;
  room.progress = {};
  // nível dos bots acompanha a média dos humanos (mínimo 5)
  const conns = [...room.sockets.values()];
  const avg = conns.length ? Math.round(conns.reduce((a, c) => a + c.char.level, 0) / conns.length) : 10;
  // ACTIVITY_FIRST_TO (só para testes): encerra no N-ésimo gol
  const firstTo = Number(process.env.ACTIVITY_FIRST_TO) || null;
  room.match = createMatch(quickSetup(mode, { seed: `${room.id}-${Date.now()}`, level: Math.max(5, avg), rarity: "epica", firstTo }));
  const seen = new Set<string>();
  for (const c of conns) {
    if (seen.has(c.userId)) continue;
    seen.add(c.userId);
    assignSlot(room, c);
  }
  room.feed = [`Nova partida ${mode}!`];
  room.readyAt = Date.now() + 900;
  schedule(room);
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

httpServer.on("request", async (req, res) => {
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
        // ficha do jogador: cria na primeira vez (no teste local dá para escolher a linhagem com ?lin= e ?pos=goleiro)
        const char =
          repo.getCharacter(u.id) ??
          repo.createCharacter({
            discordId: u.id,
            name: display,
            lineage: dev && typeof msg.lin === "string" ? msg.lin : undefined,
            position: dev && msg.pos === "goleiro" ? "goleiro" : "linha",
          });
        conn = { userId: u.id, name: display, char };
        room = rooms.get(msg.instanceId) ?? null;
        if (!room) {
          const mode: ModeId = MODES.includes(msg.mode) ? msg.mode : "5v5";
          room = { id: msg.instanceId, mode, sockets: new Map(), match: null as unknown as MatchState, timer: null, readyAt: 0, deadline: 0, feed: [], seq: 0, progress: {} };
          rooms.set(room.id, room);
          room.sockets.set(ws, conn);
          newMatch(room, mode);
        } else {
          room.sockets.set(ws, conn);
          assignSlot(room, conn);
        }
        if (getPlayer(room.match, room.match.actor).human === conn.userId) schedule(room);
        console.log(`[${room.id}] entrou ${u.username} (${room.sockets.size} conexões) · ${char.lineages.join("/")} nível ${char.level}`);
        broadcast(room, null, null);
      } catch (e) {
        console.error(e);
        ws.close();
      }
      return;
    }

    if (!room || !conn) return;

    if (msg.type === "turn") {
      const s = room.match;
      const actor = getPlayer(s, s.actor);
      if (s.finished || actor.human !== conn.userId) return;
      if (Date.now() < room.readyAt - 150) return;
      if (!msg.input || typeof msg.input !== "object" || !msg.input.action) return;
      // o motor valida tudo (partes inválidas viram "ficar parado")
      play(room, msg.input as TurnInput);
      return;
    }

    if (msg.type === "restart" && room.match.finished) {
      newMatch(room, MODES.includes(msg.mode) ? msg.mode : room.mode);
      broadcast(room, null, null);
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
  });
});

httpServer.listen(PORT, () => {
  console.log(`Activity rodando em http://localhost:${PORT} · banco: ${DB_FILE}`);
});
