import { BOOST_RULES, conferirTotal } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

describe('Boost do servidor', () => {
  it('1º boost: 250 Shards; 2º: +250, 1 giro de traço e 2 de linhagem; 3º: +250', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    expect(db.boost.add('a')!.reward).toEqual({ shards: 250, rolls: {} });
    expect(db.shards('a').balance).toBe(250);
    db.boost.add('a');
    expect(db.shards('a').balance).toBe(500);
    expect(db.getCharacter('a')!.freeRolls).toMatchObject({ linhagem: 2, traco: 1 });
    db.boost.add('a');
    expect(db.shards('a').balance).toBe(750);
    expect(db.boost.view('a').boosts).toBe(3);
  });

  it('sair e voltar não paga de novo; atLeast não conta em dobro', () => {
    const db = openDb(':memory:');
    db.boost.add('a');
    expect(db.boost.atLeast('a', 1)).toBeNull();
    db.boost.stop('a');
    expect(db.boost.atLeast('a', 1)!.reward.shards).toBe(0);
    expect(db.shards('a').balance).toBe(250);
  });

  it('sem ficha: Shards caem na hora, giros esperam a ficha', () => {
    const db = openDb(':memory:');
    const p = db.boost.add('a', 2)!;
    expect(p.waiting).toBe(true);
    expect(db.shards('a').balance).toBe(500);
    expect(db.boost.flushPending()).toEqual([]);
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    expect(db.boost.flushPending()).toEqual(['a']);
    expect(db.getCharacter('a')!.freeRolls).toMatchObject({ linhagem: 2, traco: 1 });
    expect(db.boost.flushPending()).toEqual([]);
  });

  it('bônus mensal: 200 por boost ativo, uma vez por mês, e para quando sai', () => {
    let t = 1_000_000;
    const db = openDb(':memory:', { now: () => t });
    db.boost.add('a', 2);
    expect(db.boost.payMonthly()).toEqual([]);
    t += BOOST_RULES.monthMs;
    const [m] = db.boost.payMonthly();
    expect(m.reward.shards).toBe(400);
    expect(db.boost.payMonthly()).toEqual([]);
    db.boost.stop('a');
    t += BOOST_RULES.monthMs * 2;
    expect(db.boost.payMonthly()).toEqual([]);
  });

  it('total do servidor mostra quem tirou só parte dos boosts', () => {
    const c = (o: Record<string, number>) => Object.entries(o).map(([id, boosts]) => ({ id, boosts }));
    expect(conferirTotal(c({ a: 2, b: 1 }), 3)).toEqual({ baixar: [], duvida: false });
    expect(conferirTotal(c({ a: 2, b: 1 }), 2)).toEqual({ baixar: [{ id: 'a', boosts: 1 }], duvida: false });
    expect(conferirTotal(c({ a: 4, b: 1 }), 3)).toEqual({ baixar: [{ id: 'a', boosts: 2 }], duvida: false });
    expect(conferirTotal(c({ a: 2, b: 2 }), 2)).toEqual({ baixar: [{ id: 'a', boosts: 1 }, { id: 'b', boosts: 1 }], duvida: false });
    // um dos dois tirou: não dá para saber qual
    expect(conferirTotal(c({ a: 2, b: 2 }), 3)).toEqual({ baixar: [], duvida: true });
    // boost sem dono conhecido
    expect(conferirTotal(c({ a: 1 }), 2)).toEqual({ baixar: [], duvida: true });
  });

  it('staff corrige a contagem', () => {
    const db = openDb(':memory:');
    db.boost.set('a', 3);
    expect(db.shards('a').balance).toBe(750);
    expect(db.boost.set('a', 1)).toBeNull();
    expect(db.shards('a').balance).toBe(750);
    db.boost.set('a', 0);
    expect(db.boost.active()).toEqual([]);
  });
});
