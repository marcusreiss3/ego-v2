// Cliente de teste: entra como jogador dev e joga os próprios turnos com a IA.
// Uso (servidor com ACTIVITY_DEV_LOGIN=1): node --import tsx scripts/wsbot.ts [segundos] [nome]
import WebSocket from "ws";
import { botAction, type Game } from "@ego/rules/legacy";

const secs = Number(process.argv[2] ?? 40);
const name = process.argv[3] ?? "Tester";
const ws = new WebSocket("ws://localhost:5173/ws");
let events = 0, myTurns = 0, last: Game | null = null;
const t0 = Date.now();

ws.on("open", () => ws.send(JSON.stringify({ type: "join", dev: true, instanceId: "dev", name })));
ws.on("message", (raw) => {
  const msg = JSON.parse(String(raw));
  if (msg.type !== "state") return console.log("msg", msg);
  const g: Game = msg.game;
  last = g;
  if (msg.event) {
    events++;
    console.log(`+${((Date.now() - t0) / 1000).toFixed(1)}s  [${g.score.A}x${g.score.B}] ${msg.event.summary}`);
  }
  if (g.actor === msg.you && !g.finished) {
    myTurns++;
    const a = botAction(g, g.actor);
    // espera a animação do lance anterior acabar
    setTimeout(() => ws.send(JSON.stringify({ type: "action", action: a })), 1200);
  }
});
ws.on("close", () => console.log("fechou"));
setTimeout(() => {
  console.log({ events, myTurns, turno: last?.turn, placar: last?.score });
  ws.close();
  process.exit(0);
}, secs * 1000);
