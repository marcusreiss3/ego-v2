import { BOOST_RULES, conferirTotal } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, openDb } from '../src/index';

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

  it('passa a recompensa para outra conta, com ou sem ficha, e é tudo ou nada', () => {
    const reward = { shards: 500, rolls: { linhagem: 2, traco: 1 } };
    for (const [fichaA, fichaB] of [[false, true], [true, false], [true, true], [false, false]]) {
      const db = openDb(':memory:');
      if (fichaA) db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
      if (fichaB) db.createCharacter({ discordId: 'b', name: 'B', lineage: 'isagi' });
      const giros = (id: string) => db.getCharacter(id)?.freeRolls ?? db.boost.view(id).pending;
      db.boost.add('a', 2);
      db.boost.transfer('a', 'b', reward);
      expect([db.shards('a').balance, db.shards('b').balance]).toEqual([0, 500]);
      expect([giros('a').linhagem ?? 0, giros('a').traco ?? 0]).toEqual([0, 0]);
      expect(giros('b')).toMatchObject({ linhagem: 2, traco: 1 });
      // o boost continua sendo de quem impulsiona
      expect([db.boost.view('a').boosts, db.boost.view('b').boosts]).toEqual([2, 0]);
      expect(() => db.boost.transfer('a', 'b', reward)).toThrow();
    }
    // Shards já gastos: nada sai do lugar
    const db = openDb(':memory:');
    db.boost.add('a', 2);
    db.grantShards('a', -100, 'gasto');
    expect(() => db.boost.transfer('a', 'b', reward)).toThrow();
    expect([db.shards('a').balance, db.shards('b').balance]).toEqual([400, 0]);
    expect(db.boost.view('a').pending).toEqual({ linhagem: 2, traco: 1 });
  });

  it('contas ligadas: passa o antigo, os próximos e o mensal, somando os boosts', () => {
    let t = 1_000_000;
    const db = openDb(':memory:', { now: () => t });
    const saldo = () => [db.shards('alt').balance, db.shards('main').balance];
    db.boost.add('main');
    db.boost.add('alt');
    // um de cada: juntos são 2, então a principal ganha os giros do 2º
    expect(db.boost.link('alt', 'main')).toMatchObject({ ok: true, gasto: false, passou: { to: 'main', reward: { shards: 250, rolls: { traco: 1, linhagem: 2 } } } });
    expect(saldo()).toEqual([0, 500]);
    // repetir não passa de novo
    expect(db.boost.link('alt', 'main')).toEqual({ ok: true, passou: null, gasto: false });
    // o 2º da conta ligada é o 3º do grupo: sem giros
    expect(db.boost.add('alt')).toMatchObject({ discordId: 'alt', para: 'main', boosts: 2, reward: { shards: 250, rolls: {} } });
    expect(saldo()).toEqual([0, 750]);
    // e o próximo da principal também conta o grupo
    expect(db.boost.add('main')!.reward).toEqual({ shards: 250, rolls: {} });
    expect(db.boost.view('main').pending).toEqual({ traco: 1, linhagem: 2 });
    t += BOOST_RULES.monthMs;
    db.boost.payMonthly();
    expect(saldo()).toEqual([0, 1000 + 800]);
    // parar e voltar não paga de novo; desligada, o bônus volta para quem impulsiona
    db.boost.stop('alt');
    expect(db.boost.add('alt', 2)!.reward.shards).toBe(0);
    expect(db.boost.unlink('alt')).toBe('main');
    db.boost.stop('main');
    t += BOOST_RULES.monthMs;
    db.boost.payMonthly();
    expect(saldo()).toEqual([400, 1800]);
  });

  it('contas ligadas: recusa corrente e origem que já gastou; tenta de novo ao repetir', () => {
    const db = openDb(':memory:');
    db.boost.add('alt', 2);
    db.grantShards('alt', -100, 'gasto');
    expect(db.boost.link('alt', 'main')).toEqual({ ok: true, passou: null, gasto: true });
    expect([db.shards('alt').balance, db.shards('main').balance]).toEqual([400, 0]);
    expect(db.boost.view('alt').pending).toEqual({ traco: 1, linhagem: 2 });
    expect(db.boost.link('alt', 'alt').ok).toBe(false);
    expect(db.boost.link('main', 'x').ok).toBe(false);
    expect(db.boost.link('x', 'alt').ok).toBe(false);
    expect(db.boost.link('alt', 'x').ok).toBe(false);
    db.grantShards('alt', 100, 'devolvido');
    expect(db.boost.link('alt', 'main')).toMatchObject({ ok: true, passou: { reward: { shards: 500, rolls: { traco: 1, linhagem: 2 } } } });
  });

  it('transferências antigas não passam de novo quando a staff liga as contas', () => {
    const db = openDb(':memory:');
    const [de, para] = ['1573510701706903562', '505036023714021385'];
    db.boost.add(de);
    aplicarLancamentos(db);
    db.grantShards(de, 500, 'outra coisa');
    expect(db.boost.link(de, para)).toEqual({ ok: true, passou: null, gasto: false });
    expect([db.shards(de).balance, db.shards(para).balance]).toEqual([500, 500]);
  });

  it('lançamento da transferência pedida: roda uma vez só', () => {
    const [de, para] = ['1558336268587372608', '1520315448791662644'];
    const db = openDb(':memory:');
    db.boost.add(de, 2);
    expect(aplicarLancamentos(db).join()).toContain('traço transferidos');
    db.grantShards(de, 500, 'outra coisa');
    aplicarLancamentos(db);
    expect([db.shards(de).balance, db.shards(para).balance]).toEqual([500, 500 + 36]); // 36: salário da staff de 25/12
    expect(db.boost.view(para).pending).toEqual({ linhagem: 2, traco: 1 });
  });

  it('boost duplo contado como 1: paga o que faltou e passa tudo, uma vez só', () => {
    const [de, para] = ['1573510701706903562', '505036023714021385'];
    const db = openDb(':memory:');
    db.boost.add(de);
    aplicarLancamentos(db);
    aplicarLancamentos(db);
    expect([db.shards(de).balance, db.shards(para).balance]).toEqual([0, 500]);
    expect(db.boost.view(para).pending).toEqual({ linhagem: 2, traco: 1 });
    expect([db.boost.view(de).boosts, db.boost.view(para).boosts]).toEqual([2, 0]);
  });

  it('lançamento devolve uma vez só os giros perdidos na ficha', () => {
    const db = openDb(':memory:');
    const giros = { '1526021688838324360': 1, '1389063979799806123': 2, '788798093884653600': 1 };
    for (const discordId of Object.keys(giros)) db.createCharacter({ discordId, name: 'Karata', lineage: 'isagi' });
    aplicarLancamentos(db);
    aplicarLancamentos(db);
    for (const [id, n] of Object.entries(giros)) expect(db.getCharacter(id)!.freeRolls.linhagem).toBe(n);
  });
});
