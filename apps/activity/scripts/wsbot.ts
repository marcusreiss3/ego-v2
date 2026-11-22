// Cliente de teste: entra como jogador dev e joga os próprios turnos com a IA do motor v2.
// Uso (servidor com ACTIVITY_DEV_LOGIN=1): node --import tsx scripts/wsbot.ts [segundos] [nome] [sala] [modo]
import WebSocket from "ws";
import { botTurn, type MatchState } from "@ego/rules";

const secs = Number(process.argv[2] ?? 40);
const name = process.argv[3] ?? "Tester";
const room = process.argv[4] ?? "dev";
const mode = process.argv[5] ?? "5v5";
const lin = process.argv[6];
const ws = new WebSocket("ws://localhost:5173/ws");
let events = 0, myTurns = 0, last: MatchState | null = null, lastSeq = -1;
const t0 = Date.now();

ws.on("open", () => ws.send(JSON.stringify({ type: "join", dev: true, instanceId: room, name, mode, lin })));
ws.on("message", (raw) => {
  const msg = JSON.parse(String(raw));
  if (msg.type !== "state") return;
  const s: MatchState = msg.match;
  last = s;
  if (msg.events) {
    events++;
    console.log(`+${((Date.now() - t0) / 1000).toFixed(1)}s  [${s.score.A}x${s.score.B}] ${msg.feed[0]}`);
  }
  if (s.actor === msg.you && !s.finished && msg.seq !== lastSeq) {
    lastSeq = msg.seq;
    myTurns++;
    const input = botTurn(s);
    // espera a animação do lance anterior acabar
    setTimeout(() => ws.send(JSON.stringify({ type: "turn", input })), 1500);
  }
});
ws.on("close", () => console.log("fechou"));
setTimeout(() => {
  console.log({ events, myTurns, turno: last?.turn, placar: last?.score });
  ws.close();
  process.exit(0);
}, secs * 1000);
