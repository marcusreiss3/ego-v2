// Teste de ponta a ponta do Blue Lock contra o servidor da Activity: dois jogadores de teste fazem a semana inteira
// (pega-pega, 1ª Seleção, Prova dos 100, Batalha de Rivais com votação, 3ª Seleção, Wild Card e a final com troca no intervalo).
//
// Servidor: ACTIVITY_DEV_LOGIN=1 ACTIVITY_DB=<arquivo> EVENT_HALF_MS=9000 EVENT_INTERVAL_MS=1500 EVENT_GOLDEN_MS=5000 PEGA_TURN_MS=300 PEGA_WAIT_MS=1500 corepack pnpm dev
// Uso: node --import tsx scripts/bluelock-e2e.ts <arquivo-do-banco> [porta]

import { openDb } from "@ego/db";
import { botTurn } from "@ego/rules";
import WebSocket from "ws";

const file = process.argv[2];
const port = Number(process.argv[3] ?? 5173);
if (!file) throw new Error("passe o arquivo do banco (o mesmo do servidor)");
const repo = openDb(file);
const B = repo.bluelock;
const NAMES = ["Ana", "Bia"];
const old = B.active();
if (old) B.cancel(old.id);
const c = B.create({ channelId: null, test: true });
if (!c.ok) throw new Error(c.error);
const id = c.edition.id;
for (const [i, n] of NAMES.entries()) {
  if (!repo.getCharacter(`dev:${n}`)) repo.createCharacter({ discordId: `dev:${n}`, name: n, lineage: "isagi" });
  const r = B.join(id, `dev:${n}`, i ? "4" : "1");
  if (!r.ok) throw new Error(r.error);
}

type Msg = any; // eslint-disable-line
const last: Record<string, Record<string, Msg>> = {};
const socks: Record<string, WebSocket> = {};
const send = (n: string, m: object) => socks[n].send(JSON.stringify(m));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (what: string, f: () => boolean, ms = 90_000) => {
  const end = Date.now() + ms;
  while (!f()) {
    if (Date.now() > end) throw new Error(`tempo esgotado: ${what}`);
    await sleep(100);
  }
};
let ok = true;
let golden = false;
const check = (what: string, cond: unknown) => {
  console.log(`${cond ? "ok " : "FALHOU"} ${what}`);
  if (!cond) ok = false;
};
for (const n of NAMES) {
  last[n] = {};
  const ws = (socks[n] = new WebSocket(`ws://localhost:${port}/ws`));
  ws.on("open", () => send(n, { type: "join", dev: true, instanceId: `e2e-${n}`, name: n }));
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    last[n][m.type] = m;
    if (m.type === "error") console.log(`${n}: ${m.text}`);
    if (m.type === "state" && m.clock?.golden) golden = true;
    // na vez dele, joga como a IA jogaria
    if (m.type === "state" && m.you && m.match.actor === m.you && !m.match.finished) setTimeout(() => last[n].state === m && send(n, { type: "turn", input: botTurn(m.match) }), Math.max(0, m.deadline - m.now - 30_000) + 200);
    // pega-pega: fica parado e defende (ou ataca o primeiro)
    if (m.type === "pega" && m.phase === "jogo" && !m.ready.includes(m.you)) setTimeout(() => send(n, { type: "pega_move", input: { stance: "corpo", weapon: "chute", target: m.state.players.find((p: Msg) => p.id !== m.you && p.outAt == null)?.id } }), Math.max(0, m.openAt - Date.now()) + 5);
  });
}
await until("saguão", () => NAMES.every((n) => last[n].lobby));
const step = () => {
  B.openNow(id);
  return B.advance(id, { force: true }).step;
};
/** Joga ao vivo a próxima partida de cada um, simulando as outras. */
async function playMatches(phase: string) {
  const mine = new Map<number, string[]>();
  for (const n of NAMES) {
    const m = B.nextOf(id, `dev:${n}`);
    if (m && m.phase === phase) mine.set(m.id, [...(mine.get(m.id) ?? []), n]);
  }
  for (const [mid, who] of mine) {
    for (const n of who) send(n, { type: "ev_join", src: "bl", matchId: mid });
    await until(`vestiário #${mid}`, () => who.every((n) => last[n].evroom?.match.id === mid));
    for (const n of who) send(n, { type: "ev_accept", on: true });
  }
  for (const mid of mine.keys()) {
    await until(`fim da #${mid}`, () => B.match(mid)!.status === "encerrada");
    const m = B.match(mid)!;
    check(`${phase} #${mid}: ${m.home} ${m.scoreHome}×${m.scoreAway} ${m.away}${m.pensHome != null ? ` (pênaltis ${m.pensHome}×${m.pensAway})` : ""}, ao vivo, presentes ${m.lines.filter((l) => l.live).map((l) => l.name)}`, !m.simulated && m.lines.some((l) => l.live));
    for (const n of mine.get(mid)!) send(n, { type: "lobby" });
  }
  return [...mine.keys()];
}

check("inscrições fecham", step() === "fechou");
B.openNow(id);
for (const n of NAMES) send(n, { type: "pega_join" });
await until("fim do pega-pega", () => NAMES.every((n) => last[n].pega?.phase === "fim"));
check("teste gravado como presente", NAMES.every((n) => B.player(id, `dev:${n}`)!.data.pega?.[0].live));
for (const n of NAMES) send(n, { type: "pega_exit" });

check("times", step() === "times");
B.openNow(id);
await playMatches("s1");
for (const m of B.dueForSim(id, true)) B.simulate(m);
check("cortes", step() === "cortes");
B.openNow(id);
send("Ana", { type: "prova_start", drill: "finalizacao" });
await until("prova", () => !!last.Ana.prova);
for (let i = 0; i < 40 && !last.Ana.prova.view.finished; i++) {
  const before = last.Ana.prova;
  send("Ana", { type: "prova", option: 0 });
  await until("tentativa", () => last.Ana.prova !== before);
}
check(`prova terminada: ${last.Ana.prova.view.points} pontos`, last.Ana.prova.view.finished && B.player(id, "dev:Ana")!.data.prova!.finished);
send("Ana", { type: "prova_exit" });
send("Ana", { type: "bl_prefs", ids: ["dev:Bia"] });
await until("preferência", () => B.player(id, "dev:Ana")!.data.prefs?.length === 1);
check("trios", step() === "trios");
check("Ana e Bia no mesmo trio", B.player(id, "dev:Ana")!.data.team === B.player(id, "dev:Bia")!.data.team);
let voted = false;
for (let r = 0; r < 12 && B.get(id)!.status === "rivais"; r++) {
  B.openNow(id);
  await playMatches("rivais");
  for (const m of B.dueForSim(id, true)) B.simulate(m);
  B.advance(id);
  const v = B.openVote(B.get(id)!, "dev:Ana");
  if (v) {
    send("Ana", { type: "bl_vote", matchId: v.matchId, ref: B.get(id)!.data.teams![v.loser].line[0].ref, keeper: false });
    await until("voto", () => !!B.get(id)!.data.votes!.find((x) => x.matchId === v.matchId)!.votes["dev:Ana"]);
    voted = true;
  }
  B.advance(id, { force: true });
}
console.log(`   votação ao vivo: ${voted ? "sim" : "não houve (perderam)"}`);
check("3ª Seleção", B.get(id)!.status === "s3");
B.openNow(id);
await playMatches("cinco");
step();
B.openNow(id);
await playMatches("s3");
const wild = B.matches(id).find((m) => m.phase === "wild" && m.status === "agendada");
if (wild) {
  const who = NAMES.filter((n) => B.humansIn(wild).includes(`dev:${n}`));
  for (const n of who) send(n, { type: "pega_join", matchId: wild.id });
  await sleep(500);
  for (const n of who) send(n, { type: "pega_accept", on: true });
  await until("wild card", () => B.match(wild.id)!.status === "encerrada", 120_000);
  check("Wild Card ao vivo", !B.match(wild.id)!.simulated && !!B.match(wild.id)!.winner);
  for (const n of who) send(n, { type: "pega_exit" });
}
for (let i = 0; i < 6 && B.get(id)!.status === "s3"; i++) {
  for (const m of B.dueForSim(id, true)) B.simulate(m);
  step();
}
check("convocação", B.get(id)!.status === "final");
B.openNow(id);
const [fin] = await playMatches("final");
const f = B.match(fin)!;
check(`final com ${f.lines.length} linhas (dois tempos)`, f.lines.length === 18);
check("encerrado", B.advance(id).step === "encerrado");
console.log(`   gol de ouro visto: ${golden}`);
console.log(ok ? "\nOK" : "\nFALHOU");
process.exit(ok ? 0 : 1);
