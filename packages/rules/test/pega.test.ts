import { PEGA, blBotIds, getBlBot } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { createPega, pegaPlaces, pegaTurn, pegaDist, pegaRanking, schoolBotRoster, simulatePega, type PegaEntry } from '../src/index';

const sala = (): PegaEntry[] => blBotIds('1', PEGA.size, new Set()).map((id, i) => ({ id: `p${i}`, name: `P${i}`, attrs: schoolBotRoster(getBlBot(id)!, 10).attrs }));

describe('pega-pega', () => {
  it('pontua por turno livre e por defesa; acertar alguém não dá ponto', () => {
    for (let k = 0; k < 30; k++) {
      const s = simulatePega(createPega('tempo', sala(), `t${k}`));
      expect(s.turn).toBe(PEGA.turns);
      for (const p of s.players) expect(p.score).toBe(s.turn - p.taggedTurns + p.dodges);
    }
  });
  it('quem termina marcado é o último sozinho; campanhas iguais dividem a colocação', () => {
    let empates = 0;
    for (let k = 0; k < 30; k++) {
      const s = simulatePega(createPega('tempo', sala(), `u${k}`));
      const r = pegaPlaces(s);
      expect(r.at(-1)).toMatchObject({ p: { id: s.tagged }, place: r.length });
      for (let i = 1; i < r.length - 1; i++) {
        const igual = r[i].p.score === r[i - 1].p.score && r[i].p.risk === r[i - 1].p.risk;
        expect(r[i].place).toBe(igual ? r[i - 1].place : i + 1);
        if (igual) empates++;
      }
    }
    expect(empates).toBeGreaterThan(0);
  });
  it('empate de pontos: fica na frente quem jogou mais perto do marcado', () => {
    const s = createPega('tempo', sala(), 'w');
    s.tagged = 'p0';
    s.players.forEach((p, i) => (p.pos = { x: i === 1 ? 5 : i === 0 ? 2 : 10, y: i === 0 || i === 1 ? 4 : (i - 2) % 9 }));
    const parado = Object.fromEntries(s.players.map((p) => [p.id, { to: null, weapon: 'drible' as const }]));
    pegaTurn(s, parado);
    expect(pegaDist(s.players[0].pos, s.players[1].pos)).toBe(PEGA.risk);
    expect(s.players[1]).toMatchObject({ score: 1, risk: 1 });
    expect(s.players[2]).toMatchObject({ score: 1, risk: 0 });
    expect(pegaRanking(s)[0].id).toBe('p1');
  });
  it('o último turno conta se a marca passou', () => {
    let passou = 0, ficou = 0;
    for (let k = 0; k < 40; k++) {
      const s = createPega('tempo', sala(), `v${k}`);
      while (s.turn < s.maxTurns - 1) pegaTurn(s, {});
      const antes = s.tagged;
      const ev = pegaTurn(s, {});
      const tag = ev.find((e) => e.t === 'tag');
      expect(s.tagged).toBe(tag?.t === 'tag' ? tag.to : antes);
      tag ? passou++ : ficou++;
    }
    expect(passou * ficou).toBeGreaterThan(0);
  });
});
