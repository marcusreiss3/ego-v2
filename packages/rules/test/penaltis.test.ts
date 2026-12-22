import { describe, expect, it } from 'vitest';
import { createMatch, getPlayer, penaltyChance, penaltyWinner, quickSetup, resolvePenalty, startPenalties, type PenaltyResult, type Team, type Zone } from '../src/index';

const kicks = (a: string, b: string) => {
  const of = (team: Team, s: string) => [...s].map((c) => ({ team, result: (c === 'g' ? 'gol' : 'fora') as PenaltyResult }));
  return [...of('A', a), ...of('B', b)];
};

describe('disputa de pênaltis jogável', () => {
  it('acaba assim que o outro lado não alcança mais', () => {
    expect(penaltyWinner(kicks('ggg', 'xx'))).toBeNull();
    expect(penaltyWinner(kicks('ggg', 'xxx'))).toBe('A');
    expect(penaltyWinner(kicks('xxgg', 'ggg'))).toBeNull();
    expect(penaltyWinner(kicks('xxggg', 'gggg'))).toBe('B');
  });

  it('nas alternadas só decide com a rodada completa', () => {
    expect(penaltyWinner(kicks('ggggg', 'ggggg'))).toBeNull();
    expect(penaltyWinner(kicks('gggggg', 'ggggg'))).toBeNull();
    expect(penaltyWinner(kicks('gggggx', 'ggggg'))).toBeNull();
    expect(penaltyWinner(kicks('gggggg', 'gggggx'))).toBe('A');
    expect(penaltyWinner(kicks('gggggx', 'gggggg'))).toBe('B');
  });

  it.each(['3v3', '4v4', '5v5', '6v6'] as const)('%s: vai até o fim, alterna os lados e ninguém divide casa', (mode) => {
    for (let i = 0; i < 40; i++) {
      const s = createMatch(quickSetup(mode, { seed: `m${i}` }));
      const placar = { ...s.score };
      const pen = startPenalties(s, `p${i}`);
      for (let k = 0; !pen.finished && k < 500; k++) {
        const team: Team = pen.team;
        expect(new Set(s.players.map((p) => `${p.pos.x},${p.pos.y}`)).size).toBe(s.players.length);
        expect(getPlayer(s, pen.shooter)).toMatchObject({ team, keeper: false });
        expect(getPlayer(s, pen.keeper).keeper).toBe(true);
        resolvePenalty(s, pen);
        if (!pen.finished) expect(pen.team).not.toBe(team);
      }
      expect(pen.finished).toBe(true);
      expect(pen.score[pen.winner!]).toBeGreaterThan(pen.score[pen.winner === 'A' ? 'B' : 'A']);
      expect(s.score).toEqual(placar);
    }
  });

  it('acertar o canto ajuda o goleiro e a conversão média fica perto de 75%', () => {
    const rate = (guess: Zone | null, shot: Zone | null) => {
      let g = 0;
      const n = 4000;
      for (let i = 0; i < n; i++) {
        const s = createMatch(quickSetup('5v5', { seed: 'x', level: 20 }));
        const pen = startPenalties(s, `r${i}`);
        pen.guess = guess;
        pen.shot = shot;
        resolvePenalty(s, pen);
        g += pen.kicks[0].result === 'gol' ? 1 : 0;
      }
      return g / n;
    };
    expect(rate(3, 3)).toBeLessThan(0.45);
    expect(rate(5, 3)).toBeGreaterThan(0.9);
    const media = rate(null, null);
    expect(media).toBeGreaterThan(0.68);
    expect(media).toBeLessThan(0.84);
    const s = createMatch(quickSetup('5v5', { seed: 'x', level: 20 }));
    const pen = startPenalties(s, 'c');
    expect(rate(null, 0)).toBeCloseTo(penaltyChance(getPlayer(s, pen.shooter), getPlayer(s, pen.keeper), 0), 1);
  });

  it('avulsa: os humanos do time se revezam para bater e defender', () => {
    const s = createMatch(quickSetup('5v5', { seed: 'h' }));
    getPlayer(s, 'A1').human = 'u1';
    getPlayer(s, 'A2').human = 'u2';
    const pen = startPenalties(s, 'h', true);
    const bateu: string[] = [], luvas: string[] = [];
    for (let i = 0; i < 6 && !pen.finished; i++) {
      if (pen.team === 'A') bateu.push(pen.shooter);
      else luvas.push(pen.guard);
      resolvePenalty(s, pen);
    }
    expect(bateu.slice(0, 3)).toEqual(['A1', 'A2', 'A1']);
    expect(luvas.slice(0, 3)).toEqual(['A1', 'A2', 'A1']);
  });
});
