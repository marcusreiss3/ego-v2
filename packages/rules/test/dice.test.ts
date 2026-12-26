import { describe, expect, it } from 'vitest';
import { capMods, check, checkChance, faceProbs, opposed, opposedChance, rawCheckChance, rollDie, type Adv, type DiceProfile, type Mod } from '../src/dice';
import { rngFrom } from '../src/rng';

const PROFILES: DiceProfile[] = [
  { critMin: 20, noFumble: false },
  { critMin: 19, noFumble: false },
  { critMin: 19, noFumble: true },
];
const ADVS: Adv[] = [-1, 0, 1];

describe('dado', () => {
  it('probabilidades das faces somam 1 (normal, vantagem, desvantagem)', () => {
    for (const a of ADVS) expect(faceProbs(a).reduce((x, y) => x + y, 0)).toBeCloseTo(1, 10);
  });

  it('vantagem aumenta e desvantagem diminui a chance', () => {
    const base = rawCheckChance(5, 15);
    expect(rawCheckChance(5, 15, undefined, 1)).toBeGreaterThan(base);
    expect(rawCheckChance(5, 15, undefined, -1)).toBeLessThan(base);
  });

  it('chance de checagem fica sempre entre 5% e 95%', () => {
    for (const p of PROFILES)
      for (const a of ADVS)
        for (let bonus = -10; bonus <= 30; bonus += 3)
          for (let dc = -5; dc <= 40; dc += 3) {
            const c = checkChance(bonus, dc, p, a);
            expect(c).toBeGreaterThanOrEqual(0.05);
            expect(c).toBeLessThanOrEqual(0.95);
          }
  });

  it('disputa fica perto de 5%–95% em qualquer diferença de atributo', () => {
    for (const a of ADVS)
      for (let atk = 0; atk <= 25; atk += 5)
        for (let def = 0; def <= 25; def += 5) {
          const c = opposedChance({ attr: atk, mods: [], adv: a, profile: PROFILES[0] }, { attr: def, mods: [], adv: 0, profile: PROFILES[0] });
          expect(c).toBeGreaterThanOrEqual(0.04);
          expect(c).toBeLessThanOrEqual(0.96);
        }
  });

  it('mítica nunca tira falha crítica', () => {
    const rng = rngFrom({ s: 7 });
    for (let i = 0; i < 2000; i++) {
      const d = rollDie(rng, PROFILES[2], -1);
      expect(d.fumble).toBe(false);
      expect(d.face).toBeGreaterThanOrEqual(2);
    }
  });

  it('crítico em 19–20 para lendária/mítica', () => {
    const rng = rngFrom({ s: 11 });
    let crit = 0;
    for (let i = 0; i < 20000; i++) if (rollDie(rng, PROFILES[1]).crit) crit++;
    expect(crit / 20000).toBeGreaterThan(0.09);
    expect(crit / 20000).toBeLessThan(0.11);
  });

  it('check: frequência bate com a chance e o dado mostrado é coerente', () => {
    const rng = rngFrom({ s: 99 });
    const bonus = 4, dc = 15;
    const chance = checkChance(bonus, dc);
    let ok = 0;
    for (let i = 0; i < 20000; i++) {
      const r = check(rng, bonus, dc);
      if (r.success) ok++;
      // coerência: sucesso => crítico ou total >= dc; falha => falha crítica ou total < dc
      if (r.success) expect(r.die.crit || r.total >= dc).toBe(true);
      else expect(r.die.fumble || r.total < dc).toBe(true);
    }
    expect(Math.abs(ok / 20000 - chance)).toBeLessThan(0.015);
  });

  it('disputa: frequência bate com a chance calculada', () => {
    const rng = rngFrom({ s: 5 });
    const atk = { attr: 8, mods: [], adv: 0 as Adv, profile: PROFILES[0] };
    const def = { attr: 6, mods: [], adv: 0 as Adv, profile: PROFILES[0] };
    const chance = opposedChance(atk, def);
    let ok = 0;
    for (let i = 0; i < 20000; i++) if (opposed(rng, atk, def).success) ok++;
    expect(Math.abs(ok / 20000 - chance)).toBeLessThan(0.015);
  });
});

describe('teto de modificadores', () => {
  const m = (source: Mod['source'], value: number): Mod => ({ source, value, label: source });

  it('situação limitada a ±3', () => {
    expect(capMods([m('situacao', 2), m('situacao', 2)]).total).toBe(3);
    expect(capMods([m('situacao', -2), m('situacao', -3)]).total).toBe(-3);
  });

  it('habilidade limitada a +3, equipamento a +2 (+1 na ranqueada)', () => {
    expect(capMods([m('habilidade', 5)]).total).toBe(3);
    expect(capMods([m('equipamento', 5)]).total).toBe(2);
    // traço soma por fora do teto de habilidade, com o seu próprio
    expect(capMods([m('habilidade', 3), m('traco', 2)]).total).toBe(5);
    expect(capMods([m('habilidade', 3), m('traco', 4)]).total).toBe(5);
    expect(capMods([m('situacao', 3), m('habilidade', 3), m('traco', 2), m('equipamento', 2)]).total).toBe(6);
    expect(capMods([m('equipamento', 5)], true).total).toBe(1);
  });

  it('total extra nunca passa de +6', () => {
    const all = [m('situacao', 9), m('habilidade', 9), m('equipamento', 9)];
    expect(capMods(all).total).toBe(6);
  });

  it('o corte do teto aparece na conta', () => {
    const r = capMods([m('situacao', 5)]);
    expect(r.parts.some((p) => p.label === 'teto')).toBe(true);
    expect(r.parts.reduce((s, p) => s + p.value, 0)).toBe(3);
  });
});
