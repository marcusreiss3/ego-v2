import { MAX_TRAIT_SLOTS, TRAIT_REROLL_COST, TRAIT_SLOT_COSTS } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

describe('Espaço de traço', () => {
  it('a compra só abre o espaço; o traço sai no giro, e não dá para abrir outro com um livre', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.grantShards('a', 1000, 'teste');
    expect(db.buyTraitSlot('a').ok).toBe(false); // o primeiro espaço ainda está livre
    expect(db.rollTrait('a', () => 0.999).ok).toBe(true);

    expect(db.buyTraitSlot('a').ok).toBe(true);
    const c = db.getCharacter('a')!;
    expect(c.traitSlots).toBe(2);
    expect(c.traits).toHaveLength(1);
    expect(db.shards('a').balance).toBe(1000 - TRAIT_SLOT_COSTS[0]);
    expect(db.buyTraitSlot('a').ok).toBe(false);

    db.rollTrait('a', () => 0.999);
    expect(db.getCharacter('a')!.traits).toHaveLength(2);
    expect(MAX_TRAIT_SLOTS).toBeGreaterThan(2);
  });
});

describe('Regiro de traço pago', () => {
  it('cobra Shards, troca o traço do espaço e não gasta giro grátis', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.rollTrait('a', () => 0.999);
    const antes = db.getCharacter('a')!;
    expect(db.rerollTrait('a', 0, () => 0.999, true).ok).toBe(false); // sem Shards
    db.grantShards('a', TRAIT_REROLL_COST + 10, 'teste');
    const r = db.rerollTrait('a', 0, () => 0.999, true);
    expect(r.ok).toBe(true);
    const c = db.getCharacter('a')!;
    expect(c.traits).toHaveLength(1);
    expect(c.traits[0]).not.toBe(antes.traits[0]);
    expect(c.freeRolls.traco).toBe(antes.freeRolls.traco);
    expect(db.shards('a').balance).toBe(10);
    expect(db.rerollTrait('a', 1, () => 0.999, true).ok).toBe(false); // espaço vazio
    expect(db.shards('a').balance).toBe(10);
  });
});
