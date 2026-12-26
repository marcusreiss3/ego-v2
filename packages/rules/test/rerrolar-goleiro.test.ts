// Reflexo Felino e Muralha Divina: a falha crítica do goleiro na defesa é rolada de novo.
import { describe, expect, it } from 'vitest';
import { applyTurn, buildSide, createMatch, getPlayer, quickSetup, type MatchState } from '../src/index';

function chute(seed: string, traits: string[], gastos: Record<string, number> = {}) {
  const s: MatchState = createMatch(quickSetup('5v5', { seed, plain: true }));
  s.players.forEach((p, i) => { if (!p.keeper) p.pos = { x: i, y: 0 }; });
  const p = getPlayer(s, 'A1');
  const k = s.players.find((x) => x.keeper && x.team === 'B')!;
  p.pos = { x: k.pos.x - 3, y: k.pos.y };
  k.traits = traits;
  Object.assign(k.oncePerMatch, gastos);
  s.ball = { ...s.ball, holder: 'A1', pos: { ...p.pos } };
  s.actor = 'A1';
  applyTurn(s, { action: { kind: 'chute', zone: 1 } });
  return { k, gol: s.score.A > 0 };
}
const FELINO = 'rerrolar:traco:reflexo_felino';
const DIVINA = 'rerrolar:traco:muralha_divina';
const seeds = Array.from({ length: 1500 }, (_, i) => `rr-${i}`);

describe('rerrolagem do goleiro', () => {
  it('Reflexo Felino gasta o uso na falha crítica e salva parte dos chutes', () => {
    const r = seeds.map((x) => chute(x, ['reflexo_felino'])).filter((x) => x.k.oncePerMatch[FELINO] !== undefined);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.k.oncePerMatch[FELINO] === 0)).toBe(true);
    expect(r.some((x) => !x.gol)).toBe(true);
  });

  it('sem uso sobrando não rerrola', () => {
    for (const x of seeds) expect(chute(x, ['reflexo_felino'], { [FELINO]: 0 }).k.oncePerMatch[FELINO]).toBe(0);
  });

  it('Muralha Divina tem 2 usos, e continua valendo depois que o Reflexo Felino acaba', () => {
    const usos = seeds.map((x) => chute(x, ['reflexo_felino', 'muralha_divina'], { [FELINO]: 0 }).k.oncePerMatch[DIVINA]);
    expect(usos).toContain(1);
  });

  it('não vale para desarme, interceptação nem bloqueio', () => {
    const s = createMatch(quickSetup('5v5', { seed: 'x', plain: true }));
    const p = getPlayer(s, 'A1');
    p.traits = ['reflexo_felino'];
    for (const tag of ['desarme', 'interceptacao', 'bloqueio'] as const) expect(buildSide(s, p, 'defesa', { tag }).side.reroll).toBe(false);
    expect(buildSide(s, p, 'reflexo', { tag: 'defesa_gk' }).side.reroll).toBe(true);
  });
});
