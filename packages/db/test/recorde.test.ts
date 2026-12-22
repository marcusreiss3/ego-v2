import { expect, it } from 'vitest';
import { openDb } from '../src/index';

it('recorde de rolagem só sobe e não mexe no resto da ficha', () => {
  const db = openDb(':memory:');
  expect(db.recordRoll('u', { total: 20, face: 10, label: 'Chute' })).toBe(false);
  const antes = db.createCharacter({ discordId: 'u', name: 'Kenji', lineage: 'isagi' } as never);
  expect(db.recordRoll('u', { total: 20, face: 10, label: 'Chute' })).toBe(true);
  expect(db.recordRoll('u', { total: 20, face: 12, label: 'Passe' })).toBe(false);
  expect(db.recordRoll('u', { total: 27, face: 19, label: 'Passe' })).toBe(true);
  const { bestRoll, updatedAt: _u, ...resto } = db.getCharacter('u')!;
  expect(bestRoll).toMatchObject({ total: 27, face: 19, label: 'Passe' });
  const { updatedAt: _v, ...igual } = db.getCharacter('u') && JSON.parse(JSON.stringify(antes));
  expect(resto).toEqual(igual);
  db.close();
});
