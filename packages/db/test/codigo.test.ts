import { CODES, FLOW_UNLOCK_LEVEL, SPIN_COST, findCode, xpForLevel } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

describe('Código de resgate', () => {
  it('aceita maiúsculas, minúsculas, com e sem acento', () => {
    for (const s of ['relançamento', 'RELANÇAMENTO', 'relancamento', 'Relancamento', ' RELANCAMENTO ']) expect(findCode(s)?.code.id).toBe('RELANCAMENTO');
    expect(findCode('relanc')).toBeNull();
  });

  it('só com ficha, uma vez por conta, e dá 2 giros de cada tipo', () => {
    const db = openDb(':memory:');
    expect(db.redeemCode('a', 'relancamento').ok).toBe(false); // sem ficha
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    const r = db.redeemCode('a', 'Relançamento');
    expect(r.ok).toBe(true);
    expect(db.getCharacter('a')!.freeRolls).toEqual({ linhagem: 2, flow: 2, traco: 2 });
    expect(db.redeemCode('a', 'RELANCAMENTO').ok).toBe(false);
    expect(db.getCharacter('a')!.freeRolls.linhagem).toBe(2);
    expect(db.redeemCode('a', 'xyz').ok).toBe(false);
  });

  it('o código antigo expira quando sai um novo', () => {
    CODES.push({ id: 'TESTE', label: 'TESTE', title: 't', rewards: { linhagem: 1, flow: 0, traco: 0 } });
    try {
      const db = openDb(':memory:');
      db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
      const r = db.redeemCode('a', 'relancamento');
      expect(r.ok).toBe(false);
      expect(!r.ok && r.error).toMatch(/expirou/);
      expect(db.redeemCode('a', 'teste').ok).toBe(true);
    } finally {
      CODES.pop();
    }
  });

  it('giro grátis de linhagem não gasta moeda e acaba', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    expect(db.spin('a', 1, undefined, true).ok).toBe(false);
    db.redeemCode('a', 'relancamento');
    const coins = db.getCharacter('a')!.coins;
    expect(db.spin('a', 10, undefined, true).ok).toBe(false);
    expect(db.spin('a', 1, undefined, true).ok).toBe(true);
    expect(db.spin('a', 1, undefined, true).ok).toBe(true);
    expect(db.spin('a', 1, undefined, true).ok).toBe(false);
    const c = db.getCharacter('a')!;
    expect(c.coins).toBe(coins);
    expect(c.freeRolls.linhagem).toBe(0);
    expect(coins < SPIN_COST || db.spin('a', 1).ok).toBe(true);
  });

  it('giro grátis de Flow não gasta Shards', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.grantXp('a', xpForLevel(FLOW_UNLOCK_LEVEL));
    db.redeemCode('a', 'relancamento');
    const r = db.rollFlow('a', 1, () => 0.5, true);
    expect(r.ok).toBe(true);
    expect(db.shards('a').balance).toBe(r.ok ? r.shards : -1);
    expect(db.getCharacter('a')!.freeRolls.flow).toBe(1);
  });

  it('giro de traço troca o traço do espaço; Mítico entra no mesmo espaço depois da escolha', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.rollTrait('a', () => 0.999); // comum
    const antes = db.getCharacter('a')!.traits[0];
    expect(db.rerollTrait('a', 0).ok).toBe(false); // sem giro
    db.redeemCode('a', 'relancamento');
    expect(db.rerollTrait('a', 1).ok).toBe(false); // espaço vazio
    const r = db.rerollTrait('a', 0, () => 0.999);
    expect(r.ok).toBe(true);
    let c = db.getCharacter('a')!;
    expect(c.traits).toHaveLength(1);
    expect(c.traits[0]).not.toBe(antes);
    expect(c.freeRolls.traco).toBe(1);

    const m = db.rerollTrait('a', 0, () => 0); // mítica
    expect(m.ok && m.roll.rarity).toBe('mitica');
    c = db.getCharacter('a')!;
    expect(c.traitPending?.slot).toBe(0);
    const escolha = c.traitPending!.choices[0];
    expect(db.chooseTrait('a', escolha).ok).toBe(true);
    c = db.getCharacter('a')!;
    expect(c.traits).toEqual([escolha]);
    expect(c.freeRolls.traco).toBe(0);
  });
});
