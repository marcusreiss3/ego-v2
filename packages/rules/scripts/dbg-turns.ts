// Depuração rápida: turnos por jogador, simetria A/B e conversão de chutes.
// Uso: node --import tsx scripts/dbg-turns.ts [modo] [plain|lineages] [partidas]
import type { ModeId } from '@ego/content';
import { applyTurn, botTurn, createMatch, quickSetup } from '../src/index';

const mode = (process.argv[2] ?? '5v5') as ModeId;
const plain = process.argv[3] === 'plain';
const N = Number(process.argv[4] ?? 10);
const turns: Record<string, number[]> = {};
let A = 0, B = 0, goals = 0, shots = 0;
const t0 = Date.now();
let totalTurns = 0;
for (let i = 0; i < N; i++) {
  const s = createMatch(quickSetup(mode, { seed: 'd' + i, plain }));
  while (!s.finished) applyTurn(s, botTurn(s));
  totalTurns += s.turn;
  for (const p of s.players) (turns[p.id] ??= []).push(p.stats.turns);
  if (s.winner === 'A') A++;
  else if (s.winner === 'B') B++;
  goals += s.score.A + s.score.B;
  for (const p of s.players) shots += p.stats.shots;
}
console.log(mode, plain ? 'plain' : 'lineages', 'A', A, 'B', B, 'gols/jogo', (goals / N).toFixed(2), 'chutes/jogo', (shots / N).toFixed(1), 'conversão', (goals / shots).toFixed(2), 'ms/turno', ((Date.now() - t0) / totalTurns).toFixed(1));
console.log(Object.entries(turns).map(([k, v]) => `${k}:${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}(min ${Math.min(...v)})`).join(' '));
