// O que a tela mostra antes de confirmar: fôlego no fim do turno e casa onde o drible termina.
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, createMatch, dribbleDest, folegoAfter, getPlayer, modeOf, quickSetup, sanitizeTurn, withPos } from '../src/index';

describe('prévia do turno', () => {
  it('bate com o que o motor faz, em partidas inteiras de bots com técnicas', () => {
    let turnos = 0, tecnicas = 0, dribles = 0;
    for (let i = 0; i < 30; i++) {
      const s = createMatch(quickSetup('5v5', { seed: `previa${i}`, level: 40, rarity: (['lendaria', 'mitica', 'epica'] as const)[i % 3] }));
      while (!s.finished && turnos < 9000) {
        const input = sanitizeTurn(s, botTurn(s));
        const p = getPlayer(s, s.actor);
        const antes = JSON.stringify(s);
        const previsto = folegoAfter(s, input);
        expect(JSON.stringify(s)).toBe(antes);
        const a = input.action;
        const dest = a.kind === 'drible' ? withPos(s, p, input.move ?? p.pos, () => dribbleDest(s, modeOf(s), p, getPlayer(s, a.target), a.type)) : null;
        const { score, half } = structuredClone(s);
        const goleiro = a.kind === 'drible' && getPlayer(s, a.target).keeper;
        applyTurn(s, input);
        turnos++;
        if (s.score.A + s.score.B !== score.A + score.B || s.half !== half || s.finished || s.penalty) continue;
        const passou = a.kind === 'drible' && s.ball.holder === p.id;
        if (passou && dest && !goleiro && !input.support && !input.flow) { expect(p.pos).toEqual(dest); dribles++; }
        // o voleio do Kaiser tira 10 se errar: depende do dado, fica de fora da previsão
        if (a.kind === 'tecnica' && a.tech === 'kaiser.voleio') continue;
        if (a.kind === 'tecnica') tecnicas++;
        expect(p.folego, JSON.stringify(input)).toBeCloseTo(previsto, 5);
      }
    }
    expect(turnos).toBeGreaterThan(300);
    expect(tecnicas).toBeGreaterThan(10);
    expect(dribles).toBeGreaterThan(5);
  }, 30_000);
});
