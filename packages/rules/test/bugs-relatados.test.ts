// Bugs relatados no Discord: rebote do goleiro preso, assistência que não contava e drible no goleiro sem gol
// e bots que só tocavam a bola na frente de um goleiro forte.
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, createMatch, doDribble, doPass, doShot, dribbleChance, dribbleGuard, getPlayer, giveBall, modeOf, quickSetup, type Ctx, type MatchState } from '../src/index';

const match = (seed = 'bugs') => createMatch(quickSetup('5v5', { seed, plain: true }));

function place(s: MatchState, spots: Record<string, [number, number]>) {
  let i = 0;
  for (const p of s.players) {
    const spot = spots[p.id];
    p.pos = spot ? { x: spot[0], y: spot[1] } : { x: 6 + (i % 3), y: i++ < 3 ? 0 : 9 };
  }
}

function ctxOf(s: MatchState, rolls: number[]): Ctx {
  let k = 0;
  return { s, m: modeOf(s), rng: () => rolls[k++ % rolls.length], ev: [], goal: null, ok: null };
}

describe('rebote do goleiro', () => {
  it('goleiro bot que desliza para a casa da bola solta fica com ela (a bola não some embaixo dele)', () => {
    const s = match();
    const m = modeOf(s);
    const k = s.players.find((p) => p.keeper && p.team === 'B')!;
    const gx = m.width - 1;
    const y = m.goalRows[0];
    place(s, { [k.id]: [gx, y + 1], A1: [5, 1] });
    s.ball = { holder: null, pos: { x: gx, y } };
    s.actor = 'A1';
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(getPlayer(s, k.id).pos).toEqual({ x: gx, y });
    expect(s.ball.holder).toBe(k.id);
  });
});

describe('assistência', () => {
  it('conta mesmo quando quem recebeu demora alguns turnos para chutar', () => {
    const s = match();
    const m = modeOf(s);
    place(s, { A1: [m.width - 5, 4], A2: [m.width - 3, 5] });
    s.ball = { holder: 'A1', pos: { x: m.width - 5, y: 4 } };
    doPass(ctxOf(s, [0.01]), getPlayer(s, 'A1'), 'rasteiro', 'A2', undefined);
    expect(s.ball.holder).toBe('A2');
    s.turn += 6;
    // sem goleiro na frente
    const k = s.players.find((p) => p.keeper && p.team === 'B')!;
    k.statuses.push({ id: 'caido', turns: 1, uses: 0 } as never);
    doShot(ctxOf(s, [0.99]), getPlayer(s, 'A2'), 1);
    expect(getPlayer(s, 'A1').stats.assists).toBe(1);
  });

  it('não conta se a bola trocou de dono depois do passe', () => {
    const s = match();
    const m = modeOf(s);
    place(s, { A1: [m.width - 5, 4], A2: [m.width - 3, 5] });
    s.ball = { holder: 'A1', pos: { x: m.width - 5, y: 4 } };
    doPass(ctxOf(s, [0.01]), getPlayer(s, 'A1'), 'rasteiro', 'A2', undefined);
    expect(s.ball.holder).toBe('A2');
    const c = ctxOf(s, [0.99]);
    // perde e recupera a bola
    giveBall(c, getPlayer(s, 'B1'), getPlayer(s, 'B1').pos);
    giveBall(c, getPlayer(s, 'A2'), getPlayer(s, 'A2').pos);
    const k = s.players.find((p) => p.keeper && p.team === 'B')!;
    k.statuses.push({ id: 'caido', turns: 1, uses: 0 } as never);
    doShot(c, getPlayer(s, 'A2'), 1);
    expect(getPlayer(s, 'A1').stats.assists).toBe(0);
  });
});

describe('drible no goleiro', () => {
  it('passar pelo goleiro já empurra para o gol vazio', () => {
    const s = match();
    const m = modeOf(s);
    const k = s.players.find((p) => p.keeper && p.team === 'B')!;
    const y = m.goalRows[1];
    place(s, { [k.id]: [m.width - 2, y], A1: [m.width - 3, y] });
    s.ball = { holder: 'A1', pos: { x: m.width - 3, y } };
    const ctx = ctxOf(s, [0.99]);
    doDribble(ctx, getPlayer(s, 'A1'), 'finta', k.id);
    expect(ctx.goal).toBe('A');
    expect(s.score.A).toBe(1);
  });
});

describe('Defesa e Reflexo contra drible', () => {
  it('goleiro usa a média (nunca menos que a Defesa) +2; jogador de linha, só a Defesa', () => {
    const s = match();
    const k = s.players.find((p) => p.keeper && p.team === 'B')!, z = getPlayer(s, 'B1');
    const segura = (p: typeof k, defesa: number, reflexo: number) => { Object.assign(p.attrs, { defesa, reflexo }); return dribbleGuard(p); };
    expect([segura(k, 6, 10), segura(k, 6, 9), segura(k, 14, 8)]).toEqual([10, 10, 16]);
    expect(segura(z, 6, 20)).toBe(6);
  });

  it('a chance da tela conta a média (6 e 10 = 8) e o equipamento de Defesa (+2)', () => {
    const s = match();
    const m = modeOf(s);
    const k = s.players.find((p) => p.keeper && p.team === 'B')!, y = m.goalRows[1];
    place(s, { [k.id]: [m.width - 2, y], A1: [m.width - 3, y] });
    s.ball = { holder: 'A1', pos: { x: m.width - 3, y } };
    Object.assign(k.attrs, { defesa: 6, reflexo: 10 });
    k.gear = { defesa: 2 };
    const antes = dribbleChance(s, getPlayer(s, 'A1'), k.id, 'corte');
    k.gear = {};
    Object.assign(k.attrs, { defesa: 10, reflexo: 10 });
    expect(dribbleChance(s, getPlayer(s, 'A1'), k.id, 'corte')).toBeCloseTo(antes, 5);
  });
});

describe('bot na cara do gol', () => {
  for (const difficulty of ['facil', 'normal', 'dificil', 'infernal'] as const)
    it(`${difficulty}: chuta mesmo contra um goleiro muito forte, em vez de ficar tocando`, () => {
      const s = createMatch(quickSetup('5v5', { seed: 'goleiro-forte', plain: true, difficulty }));
      const m = modeOf(s);
      const k = s.players.find((p) => p.keeper && p.team === 'B')!;
      k.attrs.reflexo = 24;
      const y = m.goalRows[1];
      // A2 livre ao lado: antes o passe para ele sempre ganhava do chute
      place(s, { [k.id]: [m.width - 1, y], A1: [m.width - 3, y], A2: [m.width - 3, y + 2] });
      s.ball = { holder: 'A1', pos: { x: m.width - 3, y } };
      s.actor = 'A1';
      // rng alto: sem o plano aleatório das dificuldades baixas
      expect(botTurn(s, 'A1', () => 0.99).action.kind).toBe('chute');
    });
});
