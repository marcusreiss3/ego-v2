// Simula partidas só com bots pra checar regras: npx tsx scripts/sim.ts
import { applyAction, botAction, createGame, eq, type Game } from '@ego/rules/legacy';

function checkInvariants(g: Game) {
  for (const a of g.players)
    for (const b of g.players) if (a !== b && eq(a.pos, b.pos)) throw new Error(`colisão ${a.id} ${b.id} em ${a.pos.x},${a.pos.y}`);
  if (g.ball.holder) {
    const h = g.players.find((p) => p.id === g.ball.holder)!;
    if (!eq(h.pos, g.ball.pos)) throw new Error(`bola fora do portador ${h.id}`);
  }
}

const N = Number(process.argv[2] ?? 300);
const tally = { A: 0, B: 0, draw: 0 };
let goals = 0, turns = 0;
const actions: Record<string, number> = {};
for (let i = 0; i < N; i++) {
  const g = createGame();
  while (!g.finished) {
    const a = botAction(g, g.actor);
    actions[a.kind] = (actions[a.kind] ?? 0) + 1;
    applyAction(g, a);
    checkInvariants(g);
  }
  tally[g.winner!]++;
  goals += g.score.A + g.score.B;
  turns += g.turn;
}
console.log({ partidas: N, ...tally, golsPorJogo: +(goals / N).toFixed(2), turnosPorJogo: +(turns / N).toFixed(1), acoes: actions });
