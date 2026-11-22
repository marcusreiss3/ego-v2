import { createServer, type IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer as createVite } from "vite";
import { WebSocketServer, type WebSocket } from "ws";
import {
  HUMAN_SLOTS,
  HUMAN_TURN_MS,
  applyAction,
  botAction,
  createGame,
  eventDuration,
  getP,
  validate,
  type Action,
  type Game,
  type TurnEvent,
} from "@ego/rules/legacy";

const PORT = Number(process.env.ACTIVITY_PORT ?? 5173);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Faltam DISCORD_CLIENT_ID e/ou DISCORD_CLIENT_SECRET no .env");
  process.exit(1);
}

const root = fileURLToPath(new URL("../client", import.meta.url));

// ---------- Discord ----------

type DiscordUser = { id: string; username: string; global_name: string | null; avatar: string | null };

async function exchangeCode(code: string): Promise<string> {
  const res = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID!,
      client_secret: CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
    }),
  });
  const data = (await res.json()) as { access_token?: string };
  if (!res.ok || !data.access_token) throw new Error(`token exchange falhou: ${JSON.stringify(data)}`);
  return data.access_token;
}

async function fetchUser(accessToken: string): Promise<DiscordUser> {
  const res = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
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

type Conn = { userId: string; name: string };
type Room = {
  id: string;
  sockets: Map<WebSocket, Conn>;
  game: Game;
  timer: NodeJS.Timeout | null;
  /** Antes disso o cliente ainda está animando o lance anterior. */
  readyAt: number;
  feed: string[];
};
const rooms = new Map<string, Room>();

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room: Room, event: TurnEvent | null) {
  for (const [ws, c] of room.sockets) {
    const you = room.game.players.find((p) => p.human === c.userId)?.id ?? null;
    send(ws, { type: "state", game: room.game, you, event, feed: room.feed, now: Date.now() });
  }
}

/** Agenda o próximo turno: bot joga sozinho; humano tem HUMAN_TURN_MS (depois disso o bot joga por ele). */
function schedule(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  const g = room.game;
  if (g.finished) return;
  const actor = getP(g, g.actor);
  const wait = Math.max(0, room.readyAt - Date.now());
  if (actor.human) {
    g.deadline = room.readyAt + HUMAN_TURN_MS;
    room.timer = setTimeout(() => play(room, botAction(g, g.actor)), wait + HUMAN_TURN_MS);
  } else {
    g.deadline = 0;
    room.timer = setTimeout(() => play(room, botAction(g, g.actor)), wait + 350);
  }
}

function play(room: Room, action: Action) {
  const ev = applyAction(room.game, action);
  room.feed = [ev.summary, ...room.feed].slice(0, 6);
  room.readyAt = Date.now() + eventDuration(ev);
  schedule(room);
  broadcast(room, ev);
}

function assignSlot(room: Room, c: Conn) {
  const g = room.game;
  const mine = g.players.find((p) => p.human === c.userId);
  if (mine) return;
  const free = HUMAN_SLOTS.map((id) => getP(g, id)).find((p) => !p.human);
  if (!free) return; // sala cheia: assiste
  free.human = c.userId;
  free.name = c.name;
}

function releaseSlot(room: Room, userId: string) {
  // ainda tem outra aba aberta do mesmo usuário?
  if ([...room.sockets.values()].some((c) => c.userId === userId)) return;
  const p = room.game.players.find((x) => x.human === userId);
  if (!p) return;
  p.human = null;
  p.name = p.botName;
  if (room.game.actor === p.id) schedule(room);
}

function newGame(room: Room) {
  const old = room.game;
  room.game = createGame();
  // humanos continuam nos mesmos lugares
  for (const p of old?.players ?? []) {
    if (!p.human) continue;
    const q = getP(room.game, p.id);
    q.human = p.human;
    q.name = p.name;
  }
  room.feed = ["Nova partida!"];
  room.readyAt = Date.now() + 800;
  schedule(room);
}

// ---------- HTTP + Vite ----------

const httpServer = createServer();

const vite = await createVite({
  root,
  configFile: false,
  appType: "spa",
  envDir: false,
  // só o client id vai pro navegador; o secret fica no servidor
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
        if (msg.dev && devLoginAllowed(req)) {
          const name = String(msg.name ?? "Dev").slice(0, 20);
          u = { id: `dev:${name}`, username: name, global_name: name, avatar: null };
        } else {
          if (typeof msg.accessToken !== "string") return ws.close();
          // identidade vem do Discord, nunca do cliente
          u = await fetchUser(msg.accessToken);
        }
        conn = { userId: u.id, name: u.global_name ?? u.username };
        room = rooms.get(msg.instanceId) ?? null;
        if (!room) {
          room = { id: msg.instanceId, sockets: new Map(), game: null as unknown as Game, timer: null, readyAt: 0, feed: [] };
          rooms.set(room.id, room);
          newGame(room);
        }
        room.sockets.set(ws, conn);
        assignSlot(room, conn);
        if (getP(room.game, room.game.actor).human === conn.userId) schedule(room);
        console.log(`[${room.id}] entrou ${u.username} (${room.sockets.size} conexões)`);
        broadcast(room, null);
      } catch (e) {
        console.error(e);
        ws.close();
      }
      return;
    }

    if (!room || !conn) return;

    if (msg.type === "action") {
      const g = room.game;
      const actor = getP(g, g.actor);
      if (g.finished || actor.human !== conn.userId) return;
      if (Date.now() < room.readyAt - 150) return;
      const a = msg.action as Action;
      if (!a || typeof a.kind !== "string" || !validate(g, actor.id, a)) return send(ws, { type: "invalid" });
      play(room, a);
      return;
    }

    if (msg.type === "restart" && room.game.finished) {
      newGame(room);
      broadcast(room, null);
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
    broadcast(room, null);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Activity rodando em http://localhost:${PORT}`);
});
