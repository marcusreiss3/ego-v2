import { describe, expect, it } from 'vitest';
import { applyTurn, createMatch, forceHalfEnd, getPlayer, penaltyChance, penaltyWinner, quickSetup, resolvePenalty, startPenalties, takePenalty, type PenaltyResult, type Team, type Zone } from '../src/index';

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

describe('falta na área', () => {
  /** B1 com a bola na área do Azul e A2 colado, na vez dele. */
  const cena = (seed: string, x = 1) => {
    const s = createMatch(quickSetup('5v5', { seed }));
    getPlayer(s, 'B1').pos = { x, y: 4 };
    getPlayer(s, 'A2').pos = { x, y: 3 };
    getPlayer(s, 'A2').attrs.defesa = 1;
    s.ball = { holder: 'B1', pos: { x, y: 4 } };
    s.actor = 'A2';
    return s;
  };
  const bote = (s: ReturnType<typeof cena>) => applyTurn(s, { action: { kind: 'desarme', target: 'B1' } });
  const comFalta = (pre?: (s: ReturnType<typeof cena>) => void) => {
    for (let i = 0; i < 500; i++) {
      const s = cena(`f${i}`);
      pre?.(s);
      bote(s);
      if (s.penalty) return s;
    }
    throw new Error('nenhuma falta');
  };

  it('só acontece dentro da própria área, numa parte dos botes errados', () => {
    let dentro = 0, fora = 0;
    for (let i = 0; i < 400; i++) {
      const a = cena(`a${i}`), b = cena(`a${i}`, 6);
      bote(a);
      bote(b);
      if (a.penalty) dentro++;
      if (b.penalty) fora++;
    }
    expect(fora).toBe(0);
    expect(dentro / 400).toBeGreaterThan(0.15);
    expect(dentro / 400).toBeLessThan(0.45);
  });

  it('quem sofreu bate, com a área livre e ninguém na mesma casa', () => {
    const s = comFalta();
    expect(s.penalty).toEqual({ shooter: 'B1', keeper: 'AG' });
    expect(getPlayer(s, 'B1').pos).toEqual({ x: 3, y: 5 });
    expect(getPlayer(s, 'AG').pos).toEqual({ x: 0, y: 5 });
    expect(new Set(s.players.map((p) => `${p.pos.x},${p.pos.y}`)).size).toBe(s.players.length);
    for (const p of s.players) if (p.id !== 'B1' && p.id !== 'AG') expect(p.pos.x).toBeGreaterThan(3);
  });

  it('gol conta no placar e dá a saída; defesa ou para fora deixa a bola com o goleiro', () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const s = comFalta((x) => (x.rng.s += i * 7919));
      const r = takePenalty(s, { shot: 3, guess: i % 2 ? 3 : 5 });
      const e = r.events.find((x) => x.t === 'penalti')!;
      if (e.t !== 'penalti') continue;
      vistos.add(e.result);
      expect(s.penalty).toBeNull();
      expect(s.score.B).toBe(e.result === 'gol' ? 1 : 0);
      expect(getPlayer(s, 'B1').stats.goals).toBe(e.result === 'gol' ? 1 : 0);
      expect(s.ball.holder).toBe(e.result === 'gol' ? 'A1' : 'AG');
    }
    expect(vistos.has('gol') && vistos.has('defesa')).toBe(true);
  });

  it('com o tempo esgotado o pênalti ainda é batido, e só depois o jogo acaba', () => {
    const turnos = comFalta((s) => { s.half = 2; s.setup.turnsPerHalf = 1; s.teamTurns = { A: 0, B: 1 }; });
    expect(turnos.finished).toBe(false);
    takePenalty(turnos);
    expect(turnos.finished).toBe(true);

    const relogio = comFalta((s) => { s.half = 2; s.setup.turnsPerHalf = 999; });
    expect(forceHalfEnd(relogio).stoppage).toBe(true);
    expect(relogio.finished).toBe(false);
    takePenalty(relogio);
    expect(relogio.finished).toBe(true);
    expect(relogio.stoppage).toBeNull();
  });
});
