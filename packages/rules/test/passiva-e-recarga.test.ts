// Relatos do Discord (23/12): "Passo a Mais" (Bachira) não rendia a casa extra e a recarga evoluída não diminuía.
import { describe, expect, it } from 'vitest';
import { getTechnique } from '@ego/content';
import { applyTurn, createMatch, doDribble, getPlayer, modeOf, quickSetup, techProblem, triggerReaction, type Ctx, type DribbleType, type MatchState } from '../src/index';

const match = () => {
  const s = createMatch(quickSetup('6v6', { seed: 'passiva', plain: true }));
  s.players.forEach((p, i) => (p.pos = { x: i, y: 0 }));
  return s;
};
function ctxOf(s: MatchState, rolls: number[]): Ctx {
  let k = 0;
  return { s, m: modeOf(s), rng: () => rolls[k++ % rolls.length], ev: [], goal: null, ok: null };
}

describe('Passo a Mais', () => {
  const driblar = (type: DribbleType, lineages: string[], acerta = true) => {
    const s = match();
    const a = getPlayer(s, 'A1'), b = getPlayer(s, 'B1');
    a.lineages = lineages;
    for (const k of ['drible', 'velocidade', 'fisico'] as const) a.attrs[k] = acerta ? 60 : -60;
    a.pos = { x: 5, y: 6 };
    b.pos = { x: 6, y: 6 };
    s.ball = { holder: 'A1', pos: { ...a.pos } };
    doDribble(ctxOf(s, [0.5]), a, type, 'B1');
    if (s.ball.holder === 'A1') expect(s.ball.pos).toEqual(a.pos);
    return a.pos;
  };
  it.each(['corte', 'finta', 'caneta', 'chapeu', 'arrancada'] as const)('%s certo termina 1 casa à frente do normal', (type) => {
    const normal = driblar(type, []);
    expect(normal).not.toEqual({ x: 5, y: 6 });
    expect(driblar(type, ['bachira'])).toEqual({ x: normal.x + 1, y: normal.y });
  });
  it('drible errado não anda', () => {
    expect(driblar('finta', ['bachira'], false)).toEqual({ x: 5, y: 6 });
  });
});

describe('recarga', () => {
  /** Quantas vezes do jogador a técnica fica travada, com o número que a tela mostra em cada uma. */
  const espera = (nivel: number) => {
    const s = match();
    const p = getPlayer(s, 'A1');
    p.lineages = ['bachira'];
    p.loadout = ['bachira.ginga'];
    p.techs = { 'bachira.ginga': nivel };
    const vez = (support: boolean) => {
      s.actor = 'A1';
      p.folego = 90;
      applyTurn(s, { move: null, action: { kind: 'nada' }, support: support ? { tech: 'bachira.ginga' } : null });
    };
    vez(true);
    const vistos: number[] = [];
    while (techProblem(s, p, 'bachira.ginga', 'apoio')) {
      vistos.push(p.cooldowns['bachira.ginga']);
      vez(false);
    }
    // livre na tela = o motor aceita
    vez(true);
    expect(p.cooldowns['bachira.ginga']).toBeGreaterThan(0);
    return vistos;
  };
  it('sem evolução espera 3 turnos; com a evolução II espera 2', () => {
    expect(espera(0)).toEqual([3, 2, 1]);
    expect(espera(2)).toEqual([2, 1]);
  });

  it('reação disparada também usa a recarga evoluída', () => {
    const s = match();
    const p = getPlayer(s, 'A1');
    const id = 'kaiser.tomar_jogada', def = getTechnique(id)!;
    p.techs = { [id]: 2 };
    p.armed = id;
    triggerReaction(ctxOf(s, [0.5]), p, def.trigger!);
    expect(p.cooldowns[id]).toBe(def.cooldown - 1);
  });
});
