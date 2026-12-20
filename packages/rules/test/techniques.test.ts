import { getMode, registerLineage, type LineageDef } from '@ego/content';
import { describe, expect, it } from 'vitest';
import {
  applyTurn,
  buildSide,
  createMatch,
  getPlayer,
  hasStatus,
  moveCells,
  passInterceptors,
  quickSetup,
  techProblem,
  applyStatus,
  type MatchState,
} from '../src/index';

const caps = { finalizacao: 15, passe: 15, drible: 15, velocidade: 15, defesa: 15, fisico: 15, reflexo: 15 };

const TESTE: LineageDef = {
  id: 'teste',
  name: 'Teste',
  rarity: 'lendaria',
  position: 'linha',
  style: 'teste',
  specialty: 'finalizacao',
  caps,
  passives: [
    { id: 'p1', name: 'Solitário', desc: '', effects: [{ k: 'bonus', roll: 'chute', value: 2, cond: 'sem_aliado_2' }] },
    { id: 'p2', name: 'Inabalável', desc: '', effects: [{ k: 'ignorar', regra: 'caido' }] },
    { id: 'p3', name: 'Rápido', desc: '', effects: [{ k: 'alcance', tipo: 'movimento', valor: 1 }] },
    { id: 'p4', name: 'Sortudo', desc: '', effects: [{ k: 'rerrolar', roll: 'qualquer', usos: 1 }] },
  ],
  techniques: [
    { id: 'teste.bomba', lineage: 'teste', name: 'Bomba', kind: 'acao', base: 'chute', cost: 20, cooldown: 3, desc: '', effects: [{ k: 'bonus', roll: 'chute', value: 3 }, { k: 'ignorar', regra: 'bloqueio' }] },
    { id: 'teste.foco', lineage: 'teste', name: 'Foco', kind: 'apoio', cost: 15, cooldown: 2, desc: '', effects: [{ k: 'vantagem', roll: 'passe' }] },
    { id: 'teste.corte', lineage: 'teste', name: 'Corte Felino', kind: 'reacao', trigger: 'passe_perto', cost: 20, cooldown: 3, desc: '', effects: [{ k: 'bonus', roll: 'interceptacao', value: 3 }] },
    { id: 'teste.visao', lineage: 'teste', name: 'Visão', kind: 'despertar', cost: 0, cooldown: 0, desc: '', effects: [{ k: 'estado', alvo: 'aliados_2', estado: 'embalado' }] },
  ],
  tree: [],
};
const AURA: LineageDef = {
  ...TESTE,
  id: 'lider',
  passives: [{ id: 'a', name: 'Liderança', desc: '', effects: [{ k: 'aura', raio: 2, roll: 'desarme', value: 1 }] }],
  techniques: [],
};
registerLineage(TESTE);
registerLineage(AURA);

function setup(): MatchState {
  const s = createMatch(quickSetup('5v5', { seed: 'tech', plain: true }));
  const p = getPlayer(s, 'A1');
  p.lineages = ['teste'];
  p.loadout = ['teste.bomba', 'teste.foco', 'teste.corte', 'teste.visao'];
  return s;
}

function place(s: MatchState, spots: Record<string, [number, number]>) {
  let i = 0;
  for (const p of s.players) {
    const spot = spots[p.id];
    p.pos = spot ? { x: spot[0], y: spot[1] } : { x: i++, y: 0 };
  }
}

describe('passivas', () => {
  it('bônus com condição: +2 no chute só sem aliado a 2 casas', () => {
    const s = setup();
    place(s, { A1: [10, 5], A2: [2, 2] });
    const p = getPlayer(s, 'A1');
    expect(buildSide(s, p, 10, { tag: 'chute' }).side.mods.some((m) => m.label === 'Passiva' && m.value === 2)).toBe(true);
    place(s, { A1: [10, 5], A2: [11, 5] });
    expect(buildSide(s, p, 10, { tag: 'chute' }).side.mods.some((m) => m.label === 'Passiva')).toBe(false);
  });

  it('alcance extra de movimento', () => {
    const s = setup();
    place(s, { A1: [7, 5] });
    s.ball = { holder: null, pos: { x: 0, y: 10 } };
    const p = getPlayer(s, 'A1');
    p.attrs.velocidade = 6; // 3 casas + 1 da passiva
    const far = moveCells(s, 'A1').reduce((mx, c) => Math.max(mx, Math.abs(c.x - 7)), 0);
    expect(far).toBe(4);
  });

  it('aura: aliado a até 2 casas ganha +1 no desarme', () => {
    const s = setup();
    getPlayer(s, 'A4').lineages = ['lider'];
    place(s, { A2: [5, 5], A4: [6, 6] });
    const side = buildSide(s, getPlayer(s, 'A2'), 'defesa', { tag: 'desarme' });
    expect(side.side.mods.some((m) => m.label === 'Liderança' && m.value === 1)).toBe(true);
  });

  it('rerrolagem de falha crítica disponível 1 vez', () => {
    const s = setup();
    const b = buildSide(s, getPlayer(s, 'A1'), 'passe', { tag: 'passe' });
    expect(b.side.reroll).toBe(true);
    b.side.onReroll?.();
    expect(buildSide(s, getPlayer(s, 'A1'), 'passe', { tag: 'passe' }).side.reroll).toBe(false);
  });
});

describe('técnicas', () => {
  it('técnica de ação: valida alcance, paga fôlego e entra em recarga', () => {
    const s = setup();
    place(s, { A1: [12, 5], AG: [0, 5], BG: [14, 5] });
    s.ball = { holder: 'A1', pos: { x: 12, y: 5 } };
    s.actor = 'A1';
    const p = getPlayer(s, 'A1');
    expect(techProblem(s, p, 'teste.bomba', 'acao', { zone: 1 })).toBeNull();
    const r = applyTurn(s, { action: { kind: 'tecnica', tech: 'teste.bomba', zone: 1 } });
    expect(r.events.some((e) => e.t === 'tech' && e.tech === 'teste.bomba')).toBe(true);
    const roll = r.events.find((e) => e.t === 'roll' && e.roll.label === 'Chute');
    expect(roll && roll.t === 'roll' && roll.roll.mods.some((m) => m.label === 'Bomba')).toBe(true);
    expect(p.cooldowns['teste.bomba']).toBeGreaterThan(0);
    expect(techProblem(s, p, 'teste.bomba', 'acao', { zone: 1 })).toMatch(/Recarga/);
  });

  it('sem fôlego a técnica não sai', () => {
    const s = setup();
    const p = getPlayer(s, 'A1');
    p.folego = 5;
    expect(techProblem(s, p, 'teste.foco', 'apoio')).toMatch(/Fôlego/);
  });

  it('técnica de apoio vira vantagem na próxima rolagem do tipo', () => {
    const s = setup();
    place(s, { A1: [5, 5], A2: [7, 5], AG: [0, 5], BG: [14, 5] });
    s.ball = { holder: 'A1', pos: { x: 5, y: 5 } };
    s.actor = 'A1';
    const r = applyTurn(s, { support: { tech: 'teste.foco' }, action: { kind: 'passe', style: 'rasteiro', target: 'A2' } });
    const roll = r.events.find((e) => e.t === 'roll' && e.roll.label === 'Passe');
    expect(roll && roll.t === 'roll' && roll.roll.die.adv).toBe(1);
  });

  it('reação armada aumenta o alcance de interceptação e dispara uma vez', () => {
    const s = setup();
    const m = getMode('5v5');
    place(s, { B1: [2, 5], B2: [8, 5], A1: [5, 7], AG: [0, 0], BG: [14, 0] });
    const a1 = getPlayer(s, 'A1');
    // sem armar: a 2 casas da linha não intercepta
    expect(passInterceptors(s, m, getPlayer(s, 'B1'), { x: 8, y: 5 }).some((i) => i.p.id === 'A1')).toBe(false);
    a1.armed = 'teste.corte';
    a1.armedCost = 20;
    expect(passInterceptors(s, m, getPlayer(s, 'B1'), { x: 8, y: 5 }).some((i) => i.p.id === 'A1')).toBe(true);
  });

  it.each(['sae.milimetrico', 'bachira.calcanhar', 'gagamaru.goleiro_linha'])('%s: ninguém corta o passe no caminho', (tech) => {
    let certos = 0;
    for (let i = 0; i < 40; i++) {
      const s = createMatch(quickSetup('5v5', { seed: `corte-${i}`, plain: true }));
      place(s, { A1: [5, 5], A2: [9, 5], B1: [7, 5] });
      const p = getPlayer(s, 'A1');
      p.lineages = [tech.split('.')[0]];
      p.loadout = [tech];
      s.ball = { holder: 'A1', pos: { x: 5, y: 5 } };
      s.actor = 'A1';
      expect(passInterceptors(s, getMode('5v5'), p, { x: 9, y: 5 }).map((x) => x.p.id)).toContain('B1');
      const r = applyTurn(s, { action: { kind: 'tecnica', tech, target: 'A2' } });
      expect(r.events.some((e) => e.t === 'tech' && e.tech === tech)).toBe(true);
      expect(r.events.some((e) => e.t === 'roll' && e.roll.label === 'Interceptação')).toBe(false);
      if (r.events.some((e) => e.t === 'roll' && e.roll.label === 'Passe' && e.roll.success)) certos++;
    }
    expect(certos).toBeGreaterThan(0);
  });

  it('Despertar: precisa do Fluxo cheio e só 1 vez por tempo', () => {
    const s = setup();
    place(s, { A1: [7, 5], A2: [8, 5], AG: [0, 5], BG: [14, 5] });
    s.ball = { holder: 'A1', pos: { x: 7, y: 5 } };
    s.actor = 'A1';
    const p = getPlayer(s, 'A1');
    expect(techProblem(s, p, 'teste.visao', 'despertar')).toMatch(/Fluxo/);
    p.fluxo = 100;
    applyTurn(s, { flow: { use: 'despertar', tech: 'teste.visao' }, action: { kind: 'nada' } });
    expect(hasStatus(getPlayer(s, 'A2'), 'embalado')).toBe(true);
    expect(p.fluxo).toBe(0);
    p.fluxo = 100;
    p.cooldowns = {};
    expect(techProblem(s, p, 'teste.visao', 'despertar')).toMatch(/já usado/);
  });

  it('imunidade: quem ignora Caído não cai', () => {
    const s = setup();
    const p = getPlayer(s, 'A1');
    expect(applyStatus(s, p, 'caido', 1)).toBe(false);
    expect(hasStatus(p, 'caido')).toBe(false);
  });
});
