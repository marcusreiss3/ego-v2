// Teste de ponta a ponta da partida oficial (Jogos Regionais) contra o servidor da Activity rodando.
// Monta um evento no banco, conecta dois jogadores de teste (login dev) na mesma escola, entra no vestiário,
// espera o apito (antecipado porque a escalação inteira chegou), deixa os dois ficarem AFK, passa pelo intervalo
// e confere o resultado gravado no banco.
//
// Servidor: ACTIVITY_DEV_LOGIN=1 ACTIVITY_DB=<arquivo> EVENT_HALF_MS=70000 EVENT_INTERVAL_MS=4000 corepack pnpm dev
// Uso: node --import tsx scripts/event-e2e.ts <arquivo-do-banco> [porta]

import { openDb } from "@ego/db";
import WebSocket from "ws";

const file = process.argv[2];
const port = Number(process.argv[3] ?? 5173);
if (!file) throw new Error("passe o arquivo do banco (o mesmo do servidor)");

const repo = openDb(file);
for (const n of ["Ana", "Bia"]) if (!repo.getCharacter(`dev:${n}`)) repo.createCharacter({ discordId: `dev:${n}`, name: n, lineage: "isagi" });
const old = repo.events.active();
if (old) repo.events.cancel(old.id);
const ev = repo.events.create({ channelId: null, registrationMin: 60, firstMatchMin: 1, roundGapMin: 30 });
if (!ev.ok) throw new Error(ev.error);
for (const n of ["Ana", "Bia"]) {
  const r = repo.events.join(ev.event.id, `dev:${n}`, "akudo");
  if (!r.ok) throw new Error(r.error);
}
repo.events.close(ev.event.id);
const match = repo.events.matches(ev.event.id).find((m) => m.home === "akudo" || m.away === "akudo")!;
console.log(`evento #${ev.event.id} · partida #${match.id}: ${match.home} × ${match.away} · escalação`, repo.events.lineupOf(ev.event.id, "akudo"));

const seen: Record<string, number> = {};
let halftime = false;
let interval = false;
let afk = false;
let done = false;

function client(name: string) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  ws.on("open", () => ws.send(JSON.stringify({ type: "join", dev: true, instanceId: `e2e-${name}`, name })));
  ws.on("message", (raw) => {
    const msg = JSON.parse(String(raw));
    seen[`${name}:${msg.type}`] = (seen[`${name}:${msg.type}`] ?? 0) + 1;
    if (msg.type === "lobby" && !seen[`${name}:joined`]) {
      seen[`${name}:joined`] = 1;
      const info = msg.event;
      console.log(`${name} no saguão · aba Eventos: escola ${info?.team?.name} · próxima ${info?.team?.next?.home.name}×${info?.team?.next?.away.name} · pode entrar ${info?.team?.next?.open}`);
      ws.send(JSON.stringify({ type: "ev_join", matchId: match.id }));
    }
    if (msg.type === "evroom" && seen[`${name}:evroom`] === 1) console.log(`${name} no vestiário · joga pelo lado ${msg.you} · presentes`, msg.lineups[msg.you ?? "A"].filter((s: { here: boolean }) => s.here).map((s: { name: string }) => s.name));
    if (msg.type === "error") console.log(`${name} erro: ${msg.text}`);
    if (msg.type === "state") {
      if (msg.events?.some((e: { t: string }) => e.t === "halftime")) halftime = true;
      if (msg.clock?.intervalUntil > msg.now) interval = true;
      if (msg.afk) afk = true;
      if (msg.match.finished && !done && name === "Ana") {
        done = true;
        setTimeout(() => {
          const m = repo.events.match(match.id)!;
          const mine = m.lines.filter((l) => l.discordId?.startsWith("dev:"));
          console.log(`\nfim: ${m.home} ${m.scoreHome} × ${m.scoreAway} ${m.away} · status ${m.status} · simulada ${m.simulated} · pênaltis ${m.pensHome ?? "-"}`);
          console.log(`linhas dos inscritos:`, mine.map((l) => `${l.name} slot ${l.slot} live=${l.live} gols=${l.stats.goals}`));
          console.log(`intervalo visto: ${halftime && interval} · AFK visto: ${afk} · ev:${msg.ev?.home.tag}×${msg.ev?.away.tag} · recompensa Ana: ${msg.progress ? `${msg.progress.coins} moedas, ${msg.progress.xp} XP` : "nenhuma"}`);
          console.log("mensagens:", seen);
          const ok = m.status === "encerrada" && !m.simulated && halftime && interval && afk && mine.length === 2;
          console.log(ok ? "\nOK" : "\nFALHOU");
          process.exit(ok ? 0 : 1);
        }, 500);
      }
    }
  });
  return ws;
}

client("Ana");
setTimeout(() => client("Bia"), 400);
setTimeout(() => {
  console.log("tempo esgotado", seen);
  process.exit(1);
}, 180_000);
