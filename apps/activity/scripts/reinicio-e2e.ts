// Ponta a ponta: o servidor da Activity reinicia no meio de uma partida dos Regionais e os jogadores conseguem voltar;
// com a bola rolando, a saída de um jogador não joga o vestiário por cima da partida dos outros.
// Uso (sobe o servidor sozinho, num banco novo): node --import tsx scripts/reinicio-e2e.ts [porta]
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "@ego/db";
import WebSocket from "ws";

const port = Number(process.argv[2] ?? 5199);
const file = join(mkdtempSync(join(tmpdir(), "ego-reinicio-")), "t.db");
const repo = openDb(file);
for (const n of ["Ana", "Bia"]) repo.createCharacter({ discordId: `dev:${n}`, name: n, lineage: "isagi" });
const ev = repo.events.create({ channelId: null, registrationMin: 60, firstMatchMin: 1, roundGapMin: 30 });
if (!ev.ok) throw new Error(ev.error);
for (const n of ["Ana", "Bia"]) repo.events.join(ev.event.id, `dev:${n}`, "akudo");
repo.events.close(ev.event.id);
const id = repo.events.matches(ev.event.id).find((m) => m.home === "akudo" || m.away === "akudo")!.id;

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ate(que: string, ok: () => boolean, ms = 20_000) {
  for (const fim = Date.now() + ms; Date.now() < fim; await espera(100)) if (ok()) return console.log(`ok: ${que}`);
  srv.kill("SIGKILL");
  throw new Error(`não aconteceu: ${que}`);
}
let srv!: ChildProcess;
async function subir() {
  let no = false;
  srv = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], { env: { ...process.env, DISCORD_CLIENT_ID: "1", DISCORD_CLIENT_SECRET: "x", ACTIVITY_DEV_LOGIN: "1", ACTIVITY_DB: file, ACTIVITY_PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  srv.stdout!.on("data", (d) => (no ||= String(d).includes("rodando")));
  await ate("servidor no ar", () => no, 30_000);
}
function jogador(name: string) {
  const j = { tipos: [] as string[], ws: new WebSocket(`ws://localhost:${port}/ws`) };
  j.ws.on("open", () => j.ws.send(JSON.stringify({ type: "join", dev: true, instanceId: `r-${name}`, name })));
  j.ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type === "lobby" && !j.tipos.includes("lobby")) j.ws.send(JSON.stringify({ type: "ev_join", matchId: id }));
    j.tipos.push(m.type);
  });
  j.ws.on("error", () => undefined);
  return j;
}

await subir();
let a = jogador("Ana"), b = jogador("Bia");
await ate("partida começou para os dois", () => a.tipos.includes("state") && b.tipos.includes("state"));
await espera(500);
const antes = a.tipos.length;
b.ws.close();
await espera(1500);
const depois = a.tipos.slice(antes);
if (!depois.includes("state") || depois.includes("evroom")) { srv.kill("SIGKILL"); throw new Error(`saída da Bia mostrou à Ana: ${depois}`); }
console.log("ok: saída de um não cobre a partida do outro");
srv.kill("SIGKILL");
await espera(500);
if (repo.events.match(id)!.status !== "jogando") throw new Error("era para a partida ficar presa");
await subir();
a = jogador("Ana"); b = jogador("Bia");
await ate("depois do reinício os dois voltam à partida", () => a.tipos.includes("state") && b.tipos.includes("state"));
srv.kill("SIGKILL");
process.exit(0);
