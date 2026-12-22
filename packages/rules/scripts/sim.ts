// Simulador do motor v2: `corepack pnpm sim [partidas] [modo]`.
// Mede as metas da seção 4 do docs/PLANO.md por modo.

import type { ModeId } from '@ego/content';
import { applyTurn, botTurn, createMatch, DIFFICULTY_LEVEL_OFFSET, eq, quickSetup, type Difficulty, type MatchState, type QuickOpts } from '../src/index';

export interface SimReport {
  mode: ModeId;
  matches: number;
  goalsPerMatch: number;
  winA: number;
  winB: number;
  draws: number;
  shotRate: number;
  /** Pênaltis marcados por partida. */
  penalties: number;
  minTurnsPerPlayer: number;
  avgTurnsPerPlayer: number;
  actions: Record<string, number>;
  errors: string[];
}

function invariants(s: MatchState): string | null {
  for (const a of s.players) for (const b of s.players) if (a !== b && eq(a.pos, b.pos)) return `colisão ${a.id}/${b.id}`;
  if (s.ball.holder) {
    const h = s.players.find((p) => p.id === s.ball.holder)!;
    if (!eq(h.pos, s.ball.pos)) return `bola fora do portador ${h.id}`;
  }
  return null;
}

export function simulate(mode: ModeId, n: number, opts: QuickOpts = {}): SimReport {
  const r: SimReport = { mode, matches: n, goalsPerMatch: 0, winA: 0, winB: 0, draws: 0, shotRate: 0, penalties: 0, minTurnsPerPlayer: Infinity, avgTurnsPerPlayer: 0, actions: {}, errors: [] };
  let goals = 0, possessions = 0, shots = 0, turnsSum = 0, playersSum = 0;
  for (let i = 0; i < n; i++) {
    const s = createMatch(quickSetup(mode, { seed: `sim-${mode}-${i}`, ...opts }));
    let lastTeam = s.ball.holder ? s.players.find((p) => p.id === s.ball.holder)!.team : null;
    possessions++;
    for (let guard = 0; guard < 500 && !s.finished; guard++) {
      const input = botTurn(s);
      r.actions[input.action.kind] = (r.actions[input.action.kind] ?? 0) + 1;
      applyTurn(s, input);
      if (s.penalty) r.penalties += 1 / n;
      const err = invariants(s);
      if (err) { r.errors.push(`partida ${i} turno ${s.turn}: ${err}`); break; }
      const holderTeam = s.ball.holder ? s.players.find((p) => p.id === s.ball.holder)!.team : null;
      if (holderTeam && holderTeam !== lastTeam) { possessions++; lastTeam = holderTeam; }
    }
    if (!s.finished) r.errors.push(`partida ${i} não terminou`);
    goals += s.score.A + s.score.B;
    if (s.winner === 'A') r.winA++;
    else if (s.winner === 'B') r.winB++;
    else r.draws++;
    for (const p of s.players) {
      shots += p.stats.shots;
      if (p.keeper) continue;
      turnsSum += p.stats.turns;
      playersSum++;
      r.minTurnsPerPlayer = Math.min(r.minTurnsPerPlayer, p.stats.turns);
    }
  }
  r.goalsPerMatch = +(goals / n).toFixed(2);
  r.penalties = +r.penalties.toFixed(2);
  r.shotRate = +(shots / possessions).toFixed(2);
  r.avgTurnsPerPlayer = +(turnsSum / playersSum).toFixed(1);
  return r;
}

/** Confronto entre dificuldades (nível base 20 + deslocamento de cada dificuldade). */
export function versus(mode: ModeId, n: number, a: Difficulty, b: Difficulty): { a: number; b: number; draws: number } {
  const r = { a: 0, b: 0, draws: 0 };
  for (let i = 0; i < n; i++) {
    const s = createMatch(quickSetup(mode, {
      seed: `vs-${mode}-${i}`,
      teams: { A: { difficulty: a, level: 20 + DIFFICULTY_LEVEL_OFFSET[a] }, B: { difficulty: b, level: 20 + DIFFICULTY_LEVEL_OFFSET[b] } },
    }));
    for (let g = 0; g < 600 && !s.finished; g++) applyTurn(s, botTurn(s));
    if (s.winner === 'A') r.a++;
    else if (s.winner === 'B') r.b++;
    else r.draws++;
  }
  return r;
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/sim.ts');
if (isMain && process.argv[2] === 'versus') {
  const n = Number(process.argv[3] ?? 40);
  for (const mode of ['3v3', '4v4', '5v5'] as ModeId[]) console.log(mode, 'infernal x facil', JSON.stringify(versus(mode, n, 'infernal', 'facil')), 'normal x normal', JSON.stringify(versus(mode, n, 'normal', 'normal')));
} else if (isMain) {
  const n = Number(process.argv[2] ?? 200);
  const modes = (process.argv[3] ? [process.argv[3]] : ['3v3', '4v4', '5v5']) as ModeId[];
  for (const mode of modes) {
    const r = simulate(mode, n);
    console.log(JSON.stringify({ ...r, errors: r.errors.slice(0, 5), errorCount: r.errors.length }));
  }
}
