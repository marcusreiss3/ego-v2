import { describe, expect, it } from 'vitest';
import { applyRosterLive, createMatch, forceHalfEnd, quickSetup, restoreSetupLive, rosterSetup, rosterSlots, shootout, simulateMatch, type RosterData } from '../src/index';

const star: RosterData = {
  name: 'Fulano',
  attrs: { finalizacao: 20, passe: 12, drible: 14, velocidade: 15, defesa: 6, fisico: 12, reflexo: 5 },
  lineages: ['isagi'],
  loadout: [],
  techs: {},
  variants: {},
  gear: {},
  gearFx: { uniques: [] },
  traits: [],
  flow: null,
  rarity: 'lendaria',
};

describe('partida oficial com fichas', () => {
  it('6v6: 5 na linha + goleiro por time, campo 17×13', () => {
    const s = createMatch(quickSetup('6v6', { seed: 'x' }));
    expect(s.players.filter((p) => p.team === 'A')).toHaveLength(6);
    expect(new Set(s.players.map((p) => p.name)).size).toBe(12);
    expect(rosterSlots('6v6').map((x) => x.slot)).toEqual(['G', '1', '2', '3', '4', '5']);
  });

  it('a ficha entra no lugar escalado e a IA joga a partida inteira', () => {
    const setup = rosterSetup('6v6', { seed: 'oficial', home: { slots: { '1': star }, level: 10 }, away: { slots: {}, level: 10 } });
    const p = setup.players.find((x) => x.id === 'A1')!;
    expect(p.name).toBe('Fulano');
    expect(p.attrs.finalizacao).toBe(20);
    expect(p.rarity).toBe('lendaria');
    expect(p.human).toBeNull();
    const s = simulateMatch(setup);
    expect(s.finished).toBe(true);
    expect(s.half).toBe(2);
  });

  it('quem sai devolve o lugar ao bot sem deixar visual, linhagem nem técnica', () => {
    const setup = quickSetup('3v3', { seed: 'volta' });
    const s = createMatch(setup);
    const p = s.players.find((x) => x.id === 'A1')!;
    const antes = structuredClone(p);
    applyRosterLive(p, { ...star, variants: { x: 'A' }, cosmetics: { aura: 'aura-rubra', trilha: 'trilha-cometa', entrada: 'entrada-fenix', comemoracao: 'comemoracao-coroa' } });
    expect(p.cosmetics?.aura).toBe('aura-rubra');
    restoreSetupLive(p, setup.players.find((x) => x.id === 'A1')!);
    expect(Object.values(p.cosmetics ?? {}).filter(Boolean)).toEqual([]);
    expect(p.variants).toEqual({});
    for (const k of ['name', 'attrs', 'lineages', 'loadout', 'rarity', 'profile'] as const) expect(p[k]).toEqual(antes[k]);
  });

  it('relógio encerra o tempo: 1º vai ao intervalo, 2º acaba o jogo', () => {
    const s = createMatch({ ...quickSetup('6v6', { seed: 'r' }), turnsPerHalf: 999 });
    const a = forceHalfEnd(s);
    expect(s.half).toBe(2);
    expect(a.events.some((e) => e.t === 'halftime')).toBe(true);
    const b = forceHalfEnd(s);
    expect(s.finished).toBe(true);
    expect(b.events.some((e) => e.t === 'end')).toBe(true);
  });

  it('pênaltis sempre têm vencedor e são reproduzíveis pela semente', () => {
    const s = createMatch(quickSetup('6v6', { seed: 'p' }));
    const a = shootout(s, 'pen-1');
    expect(a.A).not.toBe(a.B);
    expect(shootout(s, 'pen-1')).toEqual(a);
  });
});
