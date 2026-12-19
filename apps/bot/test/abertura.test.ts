import { expect, it } from 'vitest';
import { FICHA_OPENS_AT, fichaOpen } from '../src/ficha';

it('/ficha abre sozinho às 14:30 de Brasília', () => {
  expect(new Date(FICHA_OPENS_AT).toISOString()).toBe('2026-12-19T17:30:00.000Z');
  expect(fichaOpen(FICHA_OPENS_AT - 1)).toBe(false);
  expect(fichaOpen(FICHA_OPENS_AT)).toBe(true);
});
