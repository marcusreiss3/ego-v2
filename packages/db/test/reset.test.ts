import { describe, expect, it } from 'vitest';
import { dayKey, nextReset, weekKey } from '../src/time';

describe('Renovação das missões', () => {
  it('diária à meia-noite e semanal no domingo 00:00 de São Paulo', () => {
    // quarta 16/12/2026 13:00 em São Paulo
    const t = Date.UTC(2026, 11, 16, 16);
    const d = nextReset('daily', t);
    const w = nextReset('weekly', t);
    expect(Math.abs(d - Date.UTC(2026, 11, 17, 3))).toBeLessThanOrEqual(1000);
    expect(Math.abs(w - Date.UTC(2026, 11, 20, 3))).toBeLessThanOrEqual(1000);
    expect(dayKey(d)).not.toBe(dayKey(t));
    expect(weekKey(w)).not.toBe(weekKey(t));
  });
});
