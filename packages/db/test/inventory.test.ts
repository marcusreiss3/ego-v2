import { rollItem } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

function setup() {
  const db = openDb(':memory:');
  db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
  return db;
}

describe('inventário e forja', () => {
  it('drop entra no inventário, moedas passam pelo ledger e o que está em uso não é trocado sozinho', () => {
    const db = setup();
    const weak = rollItem(Math.random, 'chuteira', 'comum');
    const strong = rollItem(Math.random, 'chuteira', 'lendaria');
    db.grant('u', { coins: 100, items: [weak], materials: { travas: 5 } }, 'teste');
    expect(db.getCharacter('u')!.equipped.chuteira).toBe(weak.id);
    db.grant('u', { items: [strong] }, 'teste');
    const c = db.getCharacter('u')!;
    expect(c.equipped.chuteira).toBe(weak.id);
    expect(c.coins).toBe(100);
    expect(c.materials.travas).toBe(5);
    expect(db.items('u').length).toBe(2);
    expect(db.ledger('u')[0]).toMatchObject({ delta: 100, balance: 100 });
    expect(db.equip('u', strong.id).ok).toBe(true);
    expect(db.gearOf('u').uniques.length).toBe(1);
    db.close();
  });

  it('luvas não vão para jogador de linha', () => {
    const db = setup();
    const gloves = rollItem(Math.random, 'luvas', 'rara');
    db.grant('u', { items: [gloves] }, 'teste');
    expect(db.getCharacter('u')!.equipped.luvas).toBeUndefined();
    expect(db.equip('u', gloves.id).ok).toBe(false);
    db.close();
  });

  it('aprimorar cobra material sempre e moeda só no sucesso', () => {
    const db = setup();
    const it = rollItem(Math.random, 'caneleira', 'comum');
    db.grant('u', { coins: 10_000, materials: { couro: 500 }, items: [it] }, 'teste');
    for (let i = 0; i < 5; i++) {
      const r = db.upgrade('u', it.id, () => 0.99);
      expect(r.ok && r.success).toBe(true); // +1 a +5 é seguro
    }
    const before = db.getCharacter('u')!;
    const fail = db.upgrade('u', it.id, () => 0.999);
    expect(fail.ok && fail.success).toBe(false);
    const after = db.getCharacter('u')!;
    expect(after.coins).toBe(before.coins);
    expect(after.materials.couro!).toBeLessThan(before.materials.couro!);
    expect(db.items('u')[0].fails).toBe(1);
    db.close();
  });

  it('sem moedas ou material não aprimora nem reforja', () => {
    const db = setup();
    const it = rollItem(Math.random, 'munhequeira', 'rara');
    db.grant('u', { items: [it] }, 'teste');
    expect(db.upgrade('u', it.id).ok).toBe(false);
    expect(db.reforge('u', it.id, 0).ok).toBe(false);
    db.close();
  });

  it('desmontar em massa soma o rendimento e não leva peça em uso', () => {
    const db = setup();
    const [a, b, c] = [1, 2, 3].map(() => rollItem(Math.random, 'chuteira', 'rara'));
    db.grant('u', { items: [a, b, c] }, 'teste'); // a primeira veste o espaço vazio
    expect(db.dismantleMany('u', [a.id, b.id]).ok).toBe(false);
    expect(db.dismantleMany('u', [b.id, 'nao-existe']).ok).toBe(false);
    expect(db.dismantleMany('u', []).ok).toBe(false);
    expect(db.items('u').length).toBe(3);
    const r = db.dismantleMany('u', [b.id, c.id, c.id]);
    expect(r.ok).toBe(true);
    expect(db.items('u').map((i) => i.id)).toEqual([a.id]);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(2);
    expect(db.getCharacter('u')!.equipped.chuteira).toBe(a.id);
    db.close();
  });

  it('reforjar e desmontar', () => {
    const db = setup();
    const it = rollItem(seq(0.1, 0.5, 0.9, 0.3), 'chuteira', 'epica');
    db.grant('u', { coins: 1000, materials: { fragmento: 50 }, items: [it] }, 'teste');
    expect(db.reforge('u', it.id, 0).ok).toBe(true);
    const d = db.dismantle('u', it.id);
    expect(d.ok).toBe(true);
    const c = db.getCharacter('u')!;
    expect(c.equipped.chuteira).toBeUndefined();
    expect(c.materials.essencia_epica).toBe(1);
    expect(db.items('u').length).toBe(0);
    db.close();
  });

  it('conta partidas do dia e sequência de vitórias', () => {
    const db = setup();
    expect(db.countMatch('u', 'win', true)).toEqual({ matchesToday: 0, streak: 1 });
    expect(db.countMatch('u', 'win', true)).toEqual({ matchesToday: 1, streak: 2 });
    expect(db.countMatch('u', 'loss', true)).toEqual({ matchesToday: 2, streak: 0 });
    db.close();
  });

  it('ficha antiga sem campos novos ganha valores padrão', () => {
    const db = setup();
    const c = db.getCharacter('u')!;
    expect(c.coins).toBe(0);
    expect(c.area).toBe('regional');
    db.close();
  });
});

describe('carimbo do portal', () => {
  it('muda quando a ficha, o saldo ou a mochila mudam, e fica igual sem mudança', () => {
    const db = setup();
    const a = db.siteStamp('u');
    expect(db.siteStamp('u')).toBe(a);
    db.grant('u', { coins: 10 }, 'teste');
    const b = db.siteStamp('u');
    expect(b).not.toBe(a);
    db.grant('u', { items: [rollItem(Math.random, 'chuteira', 'comum')] }, 'teste');
    expect(db.siteStamp('u')).not.toBe(b);
    db.close();
  });
});
