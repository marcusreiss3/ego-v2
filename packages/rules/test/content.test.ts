import { CAP_SUM, LINEAGES, getTechnique, treeCost, type Rarity } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, createMatch, eq, getPlayer, quickSetup } from '../src/index';

const KIT: Record<Rarity, { passives: number; actives: number; awakening: boolean }> = {
  comum: { passives: 1, actives: 1, awakening: false },
  rara: { passives: 1, actives: 2, awakening: false },
  epica: { passives: 1, actives: 3, awakening: false },
  lendaria: { passives: 1, actives: 3, awakening: true },
  mitica: { passives: 2, actives: 3, awakening: true },
};

describe('linhagens (conteúdo)', () => {
  it('são 21: 18 de linha e 3 de goleiro', () => {
    expect(LINEAGES.length).toBe(21);
    expect(LINEAGES.filter((l) => l.position === 'goleiro').map((l) => l.id).sort()).toEqual(['fukaku', 'gagamaru', 'renoir']);
  });

  for (const l of LINEAGES) {
    describe(l.name, () => {
      it('kit do tamanho da raridade', () => {
        const k = KIT[l.rarity];
        expect(l.passives.length).toBe(k.passives);
        expect(l.techniques.filter((t) => t.kind !== 'despertar').length).toBe(k.actives);
        expect(l.techniques.some((t) => t.kind === 'despertar')).toBe(k.awakening);
      });

      it('tetos somam o valor da raridade e respeitam o pico', () => {
        const main = (Object.entries(l.caps) as [string, number][])
          .filter(([k]) => (l.position === 'goleiro' ? k !== 'finalizacao' : k !== 'reflexo'))
          .map(([, v]) => v);
        expect(main.reduce((a, b) => a + b, 0)).toBe(CAP_SUM[l.rarity]);
        expect(Math.max(...main)).toBeLessThanOrEqual(17);
      });

      it('técnicas com dados coerentes e registradas', () => {
        for (const t of l.techniques) {
          expect(getTechnique(t.id)).toBe(t);
          if (t.kind === 'reacao') expect(t.trigger).toBeDefined();
          expect(t.cost).toBeGreaterThanOrEqual(0);
          expect(t.cost).toBeLessThanOrEqual(40);
          if (t.kind !== 'despertar') expect(t.cooldown).toBeGreaterThanOrEqual(2);
        }
      });

      it('árvore no tamanho esperado da raridade', () => {
        const cost = treeCost(l);
        const range: Record<Rarity, [number, number]> = { comum: [5, 8], rara: [12, 16], epica: [18, 25], lendaria: [24, 32], mitica: [26, 34] };
        expect(cost).toBeGreaterThanOrEqual(range[l.rarity][0]);
        expect(cost).toBeLessThanOrEqual(range[l.rarity][1]);
      });

      it('partida com o time todo dessa linhagem roda até o fim sem erro de regra', () => {
        const setup = l.position === 'goleiro'
          ? quickSetup('5v5', { seed: `lin-${l.id}`, level: 30, rarity: l.rarity })
          : quickSetup('5v5', { seed: `lin-${l.id}`, level: 30, rarity: l.rarity, teams: { A: { lineage: l.id } } });
        const s = createMatch(setup);
        for (let g = 0; g < 500 && !s.finished; g++) {
          applyTurn(s, botTurn(s));
          for (const a of s.players) for (const b of s.players) if (a !== b) expect(eq(a.pos, b.pos)).toBe(false);
          if (s.ball.holder) expect(eq(getPlayer(s, s.ball.holder).pos, s.ball.pos)).toBe(true);
        }
        expect(s.finished).toBe(true);
      });
    });
  }
});
