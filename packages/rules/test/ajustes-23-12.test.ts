// Ajustes pedidos depois da 1ª rodada dos Regionais: desarme errado, chute de longe e rodízio de turnos.
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, createMatch, doTackle, expireBeaten, getPlayer, hasStatus, modeOf, quickSetup, shotBase, upcomingActors, type Ctx, type MatchState } from '../src/index';

const match = (seed: string) => createMatch(quickSetup('6v6', { seed, plain: true }));
function ctxOf(s: MatchState, rolls: number[]): Ctx {
  let k = 0;
  return { s, m: modeOf(s), rng: () => rolls[k++ % rolls.length], ev: [], goal: null, ok: null };
}

describe('desarme errado', () => {
  it('deixa quem tentou Batido até o portador jogar', () => {
    const s = match('bote');
    s.players.forEach((p, i) => (p.pos = { x: i, y: 0 }));
    const a = getPlayer(s, 'A1'), b = getPlayer(s, 'B1');
    a.pos = { x: 8, y: 6 };
    b.pos = { x: 9, y: 6 };
    s.ball = { holder: 'A1', pos: { ...a.pos } };
    doTackle(ctxOf(s, [0]), b, 'A1');
    expect(s.ball.holder).toBe('A1');
    expect(hasStatus(b, 'batido')).toBe(true);
    s.turn++;
    expireBeaten(s, a);
    expect(hasStatus(b, 'batido')).toBe(false);
  });
});

describe('chute de longe', () => {
  it('cada casa depois de 5 tira 3; de perto nada muda', () => {
    const s = match('longe');
    const p = getPlayer(s, 'A1');
    const base = (d: number) => ((p.pos = { x: 16 - d, y: 6 }), shotBase(modeOf(s), p, 1, false, s) - p.attrs.finalizacao);
    expect([2, 3, 5, 6, 8].map((d) => base(d) + 0)).toEqual([0, -1, -3, -6, -12]);
  });
});

describe('rodízio', () => {
  it('ninguém joga muito mais que o resto do time, e repetir a vez é raro', () => {
    let repetidos = 0, turnos = 0, razao = 0;
    const N = 8;
    for (let i = 0; i < N; i++) {
      const s = match(`rodizio-${i}`);
      const ultimo: Record<string, string> = {};
      for (let g = 0; g < 800 && !s.finished; g++) {
        const t = s.actor[0];
        if (!s.penalty) {
          turnos++;
          if (ultimo[t] === s.actor) repetidos++;
          ultimo[t] = s.actor;
        }
        applyTurn(s, botTurn(s));
      }
      for (const t of ['A', 'B']) {
        const c = s.players.filter((p) => p.team === t && !p.keeper).map((p) => p.stats.turns);
        razao += Math.max(...c) / (c.reduce((x, y) => x + y, 0) / c.length) / (N * 2);
      }
    }
    expect(repetidos / turnos).toBeLessThan(0.08);
    expect(razao).toBeLessThan(1.35);
  }, 30_000);

  it('prever a fila não mexe na partida', () => {
    const s = match('fila');
    const antes = JSON.stringify(s);
    upcomingActors(s, 4);
    expect(JSON.stringify(s)).toBe(antes);
  });
});
