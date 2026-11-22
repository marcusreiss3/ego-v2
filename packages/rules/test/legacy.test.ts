import { describe, expect, it } from 'vitest';
import { applyAction, botAction, createGame, eq } from '../src/legacy/game';

describe('regras legadas (protótipo)', () => {
  it('partidas só de bots terminam sem colisão', () => {
    for (let i = 0; i < 20; i++) {
      const g = createGame();
      while (!g.finished) {
        applyAction(g, botAction(g, g.actor));
        for (const a of g.players) for (const b of g.players) if (a !== b) expect(eq(a.pos, b.pos)).toBe(false);
      }
      expect(g.winner).not.toBeNull();
    }
  }, 30_000);
});
