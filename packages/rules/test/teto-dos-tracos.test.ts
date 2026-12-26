// Sugestão do Discord (26/12): traço, passiva e técnica dividiam o mesmo teto de +3 e parte do bônus sumia.
import { describe, expect, it } from 'vitest';
import { buildSide, capMods, createMatch, getPlayer, quickSetup } from '../src/index';

function drible(traits: string[], prepara: (p: ReturnType<typeof getPlayer>) => void = () => {}) {
  const s = createMatch(quickSetup('6v6', { seed: 'teto', plain: true }));
  s.players.forEach((p, i) => (p.pos = { x: i, y: 0 }));
  const p = getPlayer(s, 'A1');
  p.lineages = [];
  p.gear = {};
  p.traits = traits;
  prepara(p);
  return capMods(buildSide(s, p, 'drible', { tag: 'drible' }).side.mods).total;
}
const tecnica = (value: number) => (p: ReturnType<typeof getPlayer>) => void p.buffs.push({ roll: 'drible', value, adv: 0, uses: 1, turns: 1, label: 'Técnica' });

describe('teto dos traços', () => {
  it('traço de +2 soma inteiro com uma técnica de +3', () => {
    expect(drible([], tecnica(3))).toBe(3);
    expect(drible(['monstro_interior'], tecnica(3))).toBe(5);
  });
  it('Monstro Interior rende os +3 do drible seguido além do +2', () => {
    expect(drible(['monstro_interior'], (p) => (p.flags.ritmo = 3))).toBe(5);
  });
  it('vários traços juntos não passam de +2', () => {
    expect(drible(['monstro_interior', 'controle_hipnotico', 'danca_caotica'])).toBe(2);
  });
  it('tudo somado continua em +6', () => {
    expect(drible(['monstro_interior'], (p) => { tecnica(3)(p); p.gear = { drible: 2 }; })).toBe(6);
  });
});
