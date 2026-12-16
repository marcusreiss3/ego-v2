import { MAX_TRAIT_SLOTS, TRAIT_SLOT_COST } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

describe('Espaço de traço', () => {
  it('a compra só abre o espaço; o traço sai no giro, e não dá para abrir outro com um livre', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.grantShards('a', TRAIT_SLOT_COST * 3, 'teste');
    expect(db.buyTraitSlot('a').ok).toBe(false); // o primeiro espaço ainda está livre
    expect(db.rollTrait('a', () => 0.999).ok).toBe(true);

    expect(db.buyTraitSlot('a').ok).toBe(true);
    const c = db.getCharacter('a')!;
    expect(c.traitSlots).toBe(2);
    expect(c.traits).toHaveLength(1);
    expect(db.shards('a').balance).toBe(TRAIT_SLOT_COST * 2);
    expect(db.buyTraitSlot('a').ok).toBe(false);

    db.rollTrait('a', () => 0.999);
    expect(db.getCharacter('a')!.traits).toHaveLength(2);
    expect(MAX_TRAIT_SLOTS).toBeGreaterThan(2);
  });
});
