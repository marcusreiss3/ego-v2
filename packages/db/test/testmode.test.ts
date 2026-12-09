import { allLineages, FLOWS, MAX_LEVEL, MAX_TRAIT_SLOTS, TRAITS } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

describe('modo teste da staff', () => {
  it('libera tudo e o reset volta exatamente ao estado de antes', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
    db.grantShards('u', 50, 'compra');
    const before = db.getCharacter('u')!;

    const on = db.testUnlock('u');
    expect(on.ok).toBe(true);
    const c = db.getCharacter('u')!;
    expect(c.testMode).toBe(true);
    expect(c.level).toBe(MAX_LEVEL);
    expect(Object.keys(c.owned).length).toBe(allLineages().length);
    expect(Object.keys(c.flows.owned).length).toBe(FLOWS.length);
    expect(c.traitSlots).toBe(MAX_TRAIT_SLOTS);
    expect(c.freePoints).toBeGreaterThan(0);
    expect(db.shards('u').balance).toBe(99999);
    expect(db.items('u').length).toBeGreaterThan(0);

    // repetir não duplica itens nem perde a cópia original
    const n = db.items('u').length;
    db.testUnlock('u');
    expect(db.items('u').length).toBe(n);

    // qualquer traço em qualquer espaço
    const mythic = TRAITS.find((t) => t.rarity === 'mitica')!;
    expect(db.testSetTrait('u', 2, mythic.id).ok).toBe(true);
    expect(db.getCharacter('u')!.traits).toContain(mythic.id);

    const off = db.testReset('u');
    expect(off.ok).toBe(true);
    const back = db.getCharacter('u')!;
    expect(back.level).toBe(before.level);
    expect(back.testMode).toBeUndefined();
    expect(back.owned).toEqual(before.owned);
    expect(back.traits).toEqual(before.traits);
    expect(back.coins).toBe(before.coins);
    expect(db.items('u').length).toBe(0);
    expect(db.shards('u').balance).toBe(50);
    expect(db.testSetTrait('u', 0, mythic.id).ok).toBe(false);
    expect(db.testReset('u').ok).toBe(false);
    db.close();
  });
});
