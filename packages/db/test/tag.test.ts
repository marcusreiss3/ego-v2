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
  it('paga 2, 7, 14, 21 e 30 dias uma vez cada e repete tudo a cada 30', () => {
    const { t, db, com, shards } = mundo();
    const rolls = { ...db.getCharacter('a')!.freeRolls };
    const pagos: number[] = [];
    for (let d = 0; d <= 62; d++) {
      for (const p of db.tag.sync(com)) pagos.push(p.days);
      expect(db.tag.sync(com)).toEqual([]);
      t.now += DAY;
    }
    expect(pagos).toEqual([2, 7, 14, 21, 30, 32, 37, 44, 51, 60, 62]);
    expect(shards()).toBe(375 * 2);
    expect(db.getCharacter('a')!.freeRolls).toEqual({ linhagem: rolls.linhagem + 5 * 2 + 1, flow: rolls.flow + 2, traco: rolls.traco + 2 });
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

  it('tirar e voltar não repete marca da volta aberta; fechar os 30 dias libera todas', () => {
    const { t, db, com, sem } = mundo();
    const dias = (n: number) => {
      const pagos: number[] = [];
      for (let d = 0; d < n; d++) {
        for (const p of db.tag.sync(com)) pagos.push(p.days);
        t.now += DAY;
      }
      return pagos;
    };
    const parar = () => {
      db.tag.sync(sem);
      t.now += 2 * DAY;
      db.tag.sync(sem);
    };
    expect(dias(8)).toEqual([2, 7]);
    parar();
    expect(dias(8)).toEqual([]);
    parar();
    // recomeçou: 2 e 7 já foram pagas nesta volta; aos 30 ela fecha e as marcas voltam
    expect(dias(33)).toEqual([14, 21, 30, 32]);
    parar();
    expect(dias(8)).toEqual([7]);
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
