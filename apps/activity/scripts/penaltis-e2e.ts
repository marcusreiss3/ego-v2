// Teste de ponta a ponta dos pênaltis contra o servidor da Activity rodando:
// 1) disputa avulsa entre dois jogadores (um bate, o outro defende; a escolha de um nunca chega ao outro);
// 2) semifinal dos Regionais empatada: a disputa roda, segue mesmo se o jogador sair, e o resultado vai para o banco.
//
// Servidor: ACTIVITY_DEV_LOGIN=1 ACTIVITY_DB=<arquivo> EVENT_HALF_MS=1500 EVENT_INTERVAL_MS=500 corepack pnpm dev
// Uso: node --import tsx scripts/penaltis-e2e.ts <arquivo-do-banco> [porta]

import { openDb } from "@ego/db";
import WebSocket from "ws";

const file = process.argv[2];
const port = Number(process.argv[3] ?? 5173);
if (!file) throw new Error("passe o arquivo do banco (o mesmo do servidor)");
const repo = openDb(file);
const check = (ok: unknown, what: string) => { if (!ok) { console.error(`FALHOU: ${what}`); process.exit(1); } };
setTimeout(() => check(false, "tempo esgotado"), 170_000).unref();

function client(name: string, instanceId: string, onMsg: (msg: any, send: (m: object) => void, ws: WebSocket) => void) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const say = (m: object) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m));
  ws.on("open", () => say({ type: "join", dev: true, instanceId, name }));
  ws.on("message", (raw) => onMsg(JSON.parse(String(raw)), say, ws));
  return ws;
}
/** Escolhe quando a animação anterior termina. */
const choose = (msg: any, say: (m: object) => void) => {
  const p = msg.pen;
  if (p?.role && p.chose === null && !p.finished) setTimeout(() => say({ type: "pen", n: p.n, zone: (p.n * 5 + 1) % 6 }), Math.max(0, msg.deadline - 15_000 - msg.now) + 50);
};

async function avulsa() {
  const papeis = new Set<string>();
  await new Promise<void>((done) => {
    let started = false, ended = 0;
    const play = (name: string) => (msg: any, say: (m: object) => void, ws: WebSocket) => {
      if (msg.type === "lobby" && msg.players.length === 2 && !started) { started = true; say({ type: "start", cfg: { mode: "3v3", kind: "jogadores", difficulty: "normal", campo: "regional", pens: true } }); }
      if (msg.type !== "state") return;
      const p = msg.pen;
      check(p?.free, "disputa avulsa");
      check(!("shot" in p) && !("guess" in p), "escolha do adversário não vaza");
      if (p.role) papeis.add(`${name}:${p.role}`);
      choose(msg, say);
      if (p.finished) {
        check(msg.progress === null, "avulsa não paga recompensa");
        check(p.score[p.winner] > p.score[p.winner === "A" ? "B" : "A"], "tem vencedor");
        ws.close();
        if (++ended === 2) { console.log(`avulsa: ${p.score.A} × ${p.score.B} em ${p.kicks.length} cobranças`); done(); }
      }
    };
    client("PenAna", "pen-e2e", play("Ana"));
    client("PenBia", "pen-e2e", play("Bia"));
  });
  check(papeis.size === 4, `os dois batem e defendem (${[...papeis]})`);
}

async function oficial() {
  const uid = "dev:PenAna";
  const old = repo.events.active();
  if (old) repo.events.cancel(old.id);
  const ev = repo.events.create({ channelId: null, registrationMin: 60, firstMatchMin: 1, roundGapMin: 1 });
  if (!ev.ok) throw new Error(ev.error);
  const joined = repo.events.join(ev.event.id, uid, "akudo");
  if (!joined.ok) throw new Error(joined.error);
  repo.events.close(ev.event.id);
  const mine = (m: { home: string; away: string }) => m.home === "akudo" || m.away === "akudo";
  for (const m of repo.events.matches(ev.event.id)) {
    repo.events.claim(m.id);
    repo.events.finish(m.id, { scoreHome: m.home === "akudo" ? 9 : 0, scoreAway: m.away === "akudo" ? 9 : 0, pens: null, lines: [], simulated: true });
  }
  repo.events.advance(ev.event.id);
  repo.events.forceNext(ev.event.id);
  const semi = repo.events.matches(ev.event.id).find((m) => m.stage === "semi" && mine(m));
  check(semi, "semifinal criada");
  let joinedRoom = false, viu = 0, saiu = false;
  client("PenAna", "pen-e2e-2", (msg, say, ws) => {
    if (msg.type === "lobby" && !joinedRoom) { joinedRoom = true; say({ type: "ev_join", matchId: semi!.id }); }
    if (msg.type === "evroom" && msg.accept && !msg.accept.you) say({ type: "ev_accept" });
    if (msg.type === "error") console.log("erro:", msg.text);
    if (msg.type !== "state" || !msg.pen) return;
    choose(msg, say);
    check(msg.pen.finished || msg.progress === null, "sem recompensa antes do fim da disputa");
    // sai no meio: a disputa tem que terminar e gravar sozinha
    if (++viu >= 4 && !saiu) { saiu = true; ws.close(); }
  });
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000));
    const m = repo.events.match(semi!.id)!;
    if (m.status !== "encerrada") continue;
    console.log(`semifinal: ${m.scoreHome} × ${m.scoreAway} · pênaltis ${m.pensHome} × ${m.pensAway} · vence ${m.winner}`);
    check(m.scoreHome === m.scoreAway && viu > 0 && saiu, "a semifinal precisava empatar (rode de novo)");
    check(m.pensHome !== m.pensAway && m.winner === (m.pensHome! > m.pensAway! ? m.home : m.away), "pênaltis gravados");
    check(!m.simulated, "partida jogada, não simulada");
    return;
  }
}

await avulsa();
await oficial();
console.log("OK");
process.exit(0);
