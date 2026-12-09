import {
  DIFFICULTIES,
  DRILL_ATTEMPTS,
  gearSummary,
  itemStats,
  matchReward,
  rollItem,
  rollSlot,
  streakMultiplier,
  upgradeChance,
  applyUpgrade,
  reforge,
  type Item,
} from '@ego/content';
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, createDrill, createMatch, drillAttempt, drillChances, drillResult, quickSetup, sprintCost, type MatchState } from '../src/index';

function lcg(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
}

describe('equipamentos', () => {
  it('rolagem respeita a raridade: secundários, penalidade da épica e efeito único da lendária', () => {
    const rng = lcg(11);
    for (let i = 0; i < 200; i++) {
      const c = rollItem(rng, 'chuteira', 'comum');
      expect(c.secondaries.length).toBe(0);
      expect(c.main).toMatchObject({ k: 'attr', v: 1 });
      const r = rollItem(rng, 'munhequeira', 'rara');
      expect(r.secondaries.length).toBe(1);
      const e = rollItem(rng, 'caneleira', 'epica');
      expect(e.penalty).toEqual({ k: 'sprintCusto', v: 2 });
      expect(e.main).toMatchObject({ v: 2 });
      const l = rollItem(rng, 'faixa', 'lendaria');
      expect(l.unique).toBe('fluxo_inicial');
      expect(l.secondaries.length).toBe(2);
      expect(l.quality).toBeGreaterThanOrEqual(0);
      expect(l.quality).toBeLessThanOrEqual(100);
    }
  });

  it('jogador de linha nunca recebe luvas', () => {
    const rng = lcg(5);
    for (let i = 0; i < 500; i++) expect(rollSlot(rng, false)).not.toBe('luvas');
  });

  it('bônus de atributo do equipamento fica limitado a +2 por atributo', () => {
    const rng = lcg(3);
    const items: Item[] = [];
    for (let i = 0; i < 6; i++) {
      const it = rollItem(rng, 'chuteira', 'epica');
      it.main = { k: 'attr', attr: 'finalizacao', v: 2 };
      items.push(it);
    }
    expect(gearSummary(items).gear.finalizacao).toBe(2);
  });

  it('aprimorar: +1 a +5 seguro, depois pode falhar e a garantia sobe a chance', () => {
    let it = rollItem(lcg(1), 'chuteira', 'rara');
    for (let i = 0; i < 5; i++) {
      expect(upgradeChance(it)).toBe(1);
      it = applyUpgrade(it, true);
    }
    expect(it.plus).toBe(5);
    expect(upgradeChance(it)).toBeLessThan(1);
    const before = upgradeChance(it);
    it = applyUpgrade(it, false);
    expect(it.plus).toBe(5);
    expect(upgradeChance(it)).toBeCloseTo(before + 0.15);
    // +5 dá efeito em vez de número
    expect(itemStats(it).some((s) => s.k === 'folegoRegen')).toBe(true);
  });

  it('reforjar troca só o secundário escolhido', () => {
    const rng = lcg(9);
    const it = rollItem(rng, 'chuteira', 'lendaria');
    const next = reforge(it, 0, rng);
    expect(next.secondaries[1]).toEqual(it.secondaries[1]);
    expect(next.main).toEqual(it.main);
  });
});

describe('equipamento na partida', () => {
  function withGear(fx: NonNullable<ReturnType<typeof quickSetup>['players'][number]['gearFx']>): MatchState {
    const setup = quickSetup('3v3', { seed: 'gear', plain: true });
    setup.players[0].gearFx = fx;
    return createMatch(setup);
  }

  it('corrida mais barata e nunca abaixo de 5', () => {
    const s = withGear({ sprintCusto: -2 });
    expect(sprintCost(s.players[0])).toBe(16);
    s.players[0].gearFx = { sprintCusto: -50 };
    expect(sprintCost(s.players[0])).toBe(5);
  });

  it('faixa lendária começa com Fluxo e item lendário dá vantagem na primeira rolagem', () => {
    const s = withGear({ uniques: ['fluxo_inicial', 'primeiro_chute'] });
    expect(s.players[0].fluxo).toBe(25);
    expect(s.players[0].buffs.some((b) => b.roll === 'chute' && b.adv === 1 && b.uses === 1)).toBe(true);
  });

  it('partida inteira com equipamento roda sem erro', () => {
    const setup = quickSetup('3v3', { seed: 'gear-full' });
    for (const p of setup.players) {
      p.gear = { finalizacao: 2, passe: 1 };
      p.gearFx = { folegoRegen: 2, fluxoGanho: 15, sprintCusto: -1, uniques: ['primeiro_drible', 'segundo_folego'] };
    }
    const s = createMatch(setup);
    let guard = 0;
    while (!s.finished && guard++ < 400) applyTurn(s, botTurn(s));
    expect(s.finished).toBe(true);
  });
});

describe('recompensas', () => {
  it('dificuldade maior dá mais moeda e mais drop', () => {
    const avg = (d: (typeof DIFFICULTIES)[number]) => {
      const rng = lcg(42);
      let coins = 0, drops = 0, high = 0;
      for (let i = 0; i < 400; i++) {
        const r = matchReward(rng, { difficulty: d, result: 'win', goals: 1, keeper: false, matchesToday: 20, streak: 1, area: 'copa' });
        coins += r.coins;
        drops += r.drops.length;
        high += r.drops.filter((x) => x.kind === 'item' && (x.item.rarity === 'epica' || x.item.rarity === 'lendaria')).length;
      }
      return { coins, drops, high };
    };
    const f = avg('facil'), inf = avg('infernal');
    expect(inf.coins).toBeGreaterThan(f.coins);
    expect(inf.drops).toBeGreaterThan(f.drops);
    expect(inf.high).toBeGreaterThan(f.high);
  });

  it('bônus de foco dobra os drops nas 10 primeiras partidas do dia', () => {
    const base = { difficulty: 'normal' as const, result: 'loss' as const, goals: 0, keeper: false, streak: 0, area: 'regional' as const };
    expect(matchReward(lcg(1), { ...base, matchesToday: 0 }).drops.length).toBe(2);
    expect(matchReward(lcg(1), { ...base, matchesToday: 10 }).drops.length).toBe(1);
  });

  it('Regional não dropa acima de rara e sempre oferece 3 cartas', () => {
    const rng = lcg(77);
    for (let i = 0; i < 300; i++) {
      const r = matchReward(rng, { difficulty: 'infernal', result: 'win', goals: 0, keeper: false, matchesToday: 0, streak: 1, area: 'regional' });
      expect(r.cards.length).toBe(3);
      for (const d of [...r.drops, ...r.cards]) expect(['comum', 'rara']).toContain(d.kind === 'item' ? d.item.rarity : d.rarity);
    }
  });

  it('sequência de vitórias multiplica até 3×', () => {
    expect(streakMultiplier(1)).toBe(1);
    expect(streakMultiplier(3)).toBe(2);
    expect(streakMultiplier(50)).toBe(3);
  });
});

describe('treinos focados', () => {
  const attrs = { finalizacao: 10, passe: 8, drible: 8, velocidade: 8, defesa: 6, fisico: 6, reflexo: 3 };

  it('8 tentativas, opção ousada tem menos chance e mais pontos', () => {
    const st = createDrill('finalizacao', 1, attrs, {}, undefined, 'teste');
    const [safe, , bold] = drillChances(st);
    expect(safe).toBeGreaterThan(bold);
    for (let i = 0; i < DRILL_ATTEMPTS; i++) expect(drillAttempt(st, i % 3)).not.toBeNull();
    expect(st.finished).toBe(true);
    expect(drillAttempt(st, 0)).toBeNull();
    expect(st.log.length).toBe(DRILL_ATTEMPTS);
    const r = drillResult(st);
    expect(r.material).toBe('travas');
    expect(r.qty).toBeGreaterThanOrEqual(1);
  });

  it('nível de treino mais alto é mais difícil e rende mais', () => {
    const a = createDrill('rondo', 1, attrs, {}, undefined, 'x');
    const c = createDrill('rondo', 3, attrs, {}, undefined, 'x');
    expect(drillChances(a)[1]).toBeGreaterThan(drillChances(c)[1]);
  });

  it('equipamento conta no treino', () => {
    const a = createDrill('circuito', 2, attrs, {}, undefined, 'g');
    const b = createDrill('circuito', 2, attrs, { drible: 2 }, undefined, 'g');
    expect(drillChances(b)[1]).toBeGreaterThan(drillChances(a)[1]);
  });
});
