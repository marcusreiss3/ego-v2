import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

const DAY = 86_400_000;
const HOUR = 3_600_000;

function mundo(ficha = true) {
  const t = { now: 1_800_000_000_000 };
  const db = openDb(':memory:', { now: () => t.now });
  if (ficha) db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
  const com = new Set(['a']);
  const sem = new Set<string>();
  return { t, db, com, sem, shards: () => db.shards('a').balance };
}

describe('Tag do servidor', () => {
  it('paga 2, 7, 14 e 30 dias uma vez cada, depois um bônus a cada 30', () => {
    const { t, db, com, shards } = mundo();
    const rolls = { ...db.getCharacter('a')!.freeRolls };
    const pagos: number[] = [];
    for (let d = 0; d <= 90; d++) {
      for (const p of db.tag.sync(com)) pagos.push(p.days);
      expect(db.tag.sync(com)).toEqual([]);
      t.now += DAY;
    }
    expect(pagos).toEqual([2, 7, 14, 30, 60, 90]);
    expect(shards()).toBe(50 + 75 + 150 + 100 + 100);
    expect(db.getCharacter('a')!.freeRolls).toEqual({ linhagem: rolls.linhagem + 1 + 1 + 2 + 1 + 1, flow: rolls.flow + 1, traco: rolls.traco + 1 });
  });

  it('até 24 horas sem a tag a sequência continua; mais que isso recomeça', () => {
    const { t, db, com, sem } = mundo();
    db.tag.sync(com);
    t.now += 5 * DAY;
    db.tag.sync(com);
    db.tag.sync(sem);
    expect(db.tag.view('a')).toMatchObject({ on: false, days: 5 });
    t.now += 20 * HOUR;
    db.tag.sync(com);
    expect(db.tag.view('a')).toMatchObject({ on: true, days: 5 });
    db.tag.sync(sem);
    t.now += 25 * HOUR;
    expect(db.tag.view('a')).toMatchObject({ on: false, since: null, days: 0 });
    db.tag.sync(com);
    expect(db.tag.view('a')).toMatchObject({ on: true, days: 0, paid: 2 });
  });

  it('tirar e voltar não paga a mesma marca de novo; o bônus de 30 dias volta a contar do zero', () => {
    const { t, db, com, sem, shards } = mundo();
    db.tag.sync(com);
    t.now += 30 * DAY;
    db.tag.sync(com);
    expect(shards()).toBe(275);
    db.tag.sync(sem);
    t.now += 2 * DAY;
    db.tag.sync(sem);
    db.tag.sync(com);
    t.now += 29 * DAY;
    expect(db.tag.sync(com)).toEqual([]);
    t.now += DAY;
    expect(db.tag.sync(com)[0]).toMatchObject({ days: 30, reward: { shards: 100 } });
    expect(shards()).toBe(375);
  });

  it('sem ficha: Shards na hora, giros esperam a ficha', () => {
    const { t, db, com, shards } = mundo(false);
    db.tag.sync(com);
    t.now += 7 * DAY;
    expect(db.tag.check('a', true)).toMatchObject({ days: 7, waiting: true });
    expect(shards()).toBe(50);
    expect(db.tag.flushPending()).toEqual([]);
    const antes = db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' }).freeRolls.linhagem;
    expect(db.tag.flushPending()).toEqual(['a']);
    expect(db.getCharacter('a')!.freeRolls.linhagem).toBe(antes + 2);
    expect(db.tag.flushPending()).toEqual([]);
  });
});
