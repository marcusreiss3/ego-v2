import { getMode, type ModeId } from '@ego/content';
import { describe, expect, it } from 'vitest';
import {
  actionOptions,
  addStatus,
  applyTurn,
  botTurn,
  buildSide,
  createMatch,
  dribbleDest,
  eq,
  getPlayer,
  hasStatus,
  moveCells,
  moveRange,
  passDc,
  passInterceptors,
  quickSetup,
  sanitizeTurn,
  shotBase,
  zoneModifier,
  type MatchState,
} from '../src/index';

const MODES: ModeId[] = ['3v3', '4v4', '5v5'];
const match = (mode: ModeId = '5v5', seed = 'teste') => createMatch(quickSetup(mode, { seed, plain: true }));

/** Limpa o campo e coloca jogadores em posições fixas para testar uma regra isolada. */
function place(s: MatchState, spots: Record<string, [number, number]>) {
  let i = 0;
  for (const p of s.players) {
    const spot = spots[p.id];
    p.pos = spot ? { x: spot[0], y: spot[1] } : { x: i++, y: 0 };
  }
}

describe('montagem da partida', () => {
  for (const mode of MODES) {
    it(`${mode}: jogadores em casas distintas, bola com o atacante, ele começa`, () => {
      const s = match(mode);
      const m = getMode(mode);
      expect(s.players.length).toBe(2 * (m.outfield + 1));
      const keys = new Set(s.players.map((p) => `${p.pos.x},${p.pos.y}`));
      expect(keys.size).toBe(s.players.length);
      expect(s.ball.holder).toBe('A1');
      expect(s.actor).toBe('A1');
    });
  }
});

describe('movimento', () => {
  it('velocidade define o alcance; com a bola anda 1 a menos; teto do modo vale', () => {
    const s = match('5v5');
    const p = getPlayer(s, 'A2');
    p.attrs.velocidade = 3;
    expect(moveRange(s, p, false)).toBe(2);
    p.attrs.velocidade = 12;
    expect(moveRange(s, p, false)).toBe(4);
    p.attrs.velocidade = 20;
    expect(moveRange(s, p, true)).toBe(7); // 5 + 2 de corrida, teto 7 no 5v5
    const c = createMatch(quickSetup('3v3', { seed: 'x', plain: true }));
    const q = getPlayer(c, 'A2');
    q.attrs.velocidade = 20;
    expect(moveRange(c, q, true)).toBe(5); // teto 5 no 3v3
    const holder = getPlayer(s, 'A1');
    holder.attrs.velocidade = 12;
    expect(moveRange(s, holder, false)).toBe(3);
  });

  it('goleiro só anda dentro da área', () => {
    const s = match('5v5');
    const m = getMode('5v5');
    for (const c of moveCells(s, 'AG')) expect(c.x).toBeLessThan(m.areaDepth);
  });

  it('movimento inválido vira ficar parado; ação inválida vira nada', () => {
    const s = match('5v5');
    place(s, { A1: [2, 5] });
    s.ball = { holder: 'A1', pos: { x: 2, y: 5 } };
    const t = sanitizeTurn(s, { move: { x: 14, y: 10 }, action: { kind: 'chute', zone: 1 } });
    expect(t.move).toBeNull();
    expect(t.action.kind).toBe('nada'); // longe do gol
  });
});

describe('passe', () => {
  it('dificuldade: 8 + distância além de 3 (+3 se alto)', () => {
    expect(passDc({ x: 0, y: 0 }, { x: 3, y: 0 }, 'rasteiro')).toBe(8);
    expect(passDc({ x: 0, y: 0 }, { x: 6, y: 0 }, 'rasteiro')).toBe(11);
    expect(passDc({ x: 0, y: 0 }, { x: 6, y: 0 }, 'alto')).toBe(14);
  });

  it('interceptador em cima da linha sem penalidade; colado com penalidade do modo', () => {
    const s = match('5v5');
    place(s, { A1: [2, 5], A2: [8, 5], B1: [5, 5], B2: [5, 6] });
    s.ball = { holder: 'A1', pos: { x: 2, y: 5 } };
    const list = passInterceptors(s, getMode('5v5'), getPlayer(s, 'A1'), { x: 8, y: 5 });
    const onLine = list.find((i) => i.p.id === 'B1');
    const beside = list.find((i) => i.p.id === 'B2');
    expect(onLine?.penalty).toBe(0);
    expect(beside?.penalty).toBe(-4);
  });

  it('passe certo entrega a bola e registra a jogada', () => {
    const s = match('5v5', 'passe-ok');
    place(s, { A1: [5, 5], A2: [6, 5], AG: [0, 5], BG: [14, 5] });
    s.ball = { holder: 'A1', pos: { x: 5, y: 5 } };
    s.actor = 'A1';
    getPlayer(s, 'A1').attrs.passe = 20;
    const r = applyTurn(s, { action: { kind: 'passe', style: 'rasteiro', target: 'A2' } });
    expect(r.events.some((e) => e.t === 'roll')).toBe(true);
    expect(s.ball.holder).toBe('A2');
  });
});

describe('chute', () => {
  it('zona: certa +4, coluna oposta −4, resto 0', () => {
    expect(zoneModifier(0, 0)).toBe(4);
    expect(zoneModifier(0, 2)).toBe(-4);
    expect(zoneModifier(0, 5)).toBe(-4);
    expect(zoneModifier(1, 4)).toBe(0);
  });

  it('distância além de 2 e canto reduzem o ataque', () => {
    const s = match('5v5');
    const m = getMode('5v5');
    const p = getPlayer(s, 'A1');
    p.attrs.finalizacao = 10;
    p.pos = { x: 12, y: 5 }; // 2 casas do gol
    expect(shotBase(m, p, 1, false)).toBe(10);
    expect(shotBase(m, p, 0, false)).toBe(8);
    p.pos = { x: 9, y: 5 }; // 5 casas
    expect(shotBase(m, p, 1, false)).toBe(7);
    p.pos = { x: 8, y: 5 }; // 6 casas: de longe, cada casa tira 3
    expect(shotBase(m, p, 1, false)).toBe(4);
  });

  it('gol soma no placar e dá a saída para o outro time', () => {
    let scored = false;
    for (let i = 0; i < 40 && !scored; i++) {
      const s = match('5v5', `gol-${i}`);
      place(s, { A1: [13, 5], AG: [0, 5], BG: [14, 0] });
      s.ball = { holder: 'A1', pos: { x: 13, y: 5 } };
      s.actor = 'A1';
      getPlayer(s, 'A1').attrs.finalizacao = 20;
      applyTurn(s, { action: { kind: 'chute', zone: 1 } });
      if (s.score.A === 1) {
        scored = true;
        expect(s.ball.holder?.startsWith('B')).toBe(true);
      }
    }
    expect(scored).toBe(true);
  });
});

describe('drible', () => {
  it('cada tipo calcula a casa de chegada', () => {
    const s = match('5v5');
    const m = getMode('5v5');
    place(s, { A1: [5, 5], B1: [6, 5] });
    const p = getPlayer(s, 'A1'), o = getPlayer(s, 'B1');
    expect(dribbleDest(s, m, p, o, 'caneta')).toEqual({ x: 7, y: 5 });
    expect(dribbleDest(s, m, p, o, 'chapeu')).toEqual({ x: 8, y: 5 });
    expect(dribbleDest(s, m, p, o, 'arrancada')).toEqual({ x: 9, y: 5 });
    expect(dribbleDest(s, m, p, o, 'giro')).toEqual({ x: 5, y: 5 });
    expect(dribbleDest(s, m, p, o, 'corte')?.x).toBe(5);
  });

  it('opções de drible só com adversário colado', () => {
    const s = match('5v5');
    place(s, { A1: [5, 5], B1: [9, 9] });
    s.ball = { holder: 'A1', pos: { x: 5, y: 5 } };
    expect(actionOptions(s, 'A1').dribble.length).toBe(0);
  });
});

describe('estados', () => {
  it('Desequilibrado entra na conta e some depois de usado', () => {
    const s = match('5v5');
    const p = getPlayer(s, 'A2');
    addStatus(p, 'desequilibrado');
    const b = buildSide(s, p, 'passe');
    expect(b.side.mods.some((m) => m.label === 'Desequilibrado' && m.value === -2)).toBe(true);
    b.consume();
    expect(hasStatus(p, 'desequilibrado')).toBe(false);
  });

  it('Estado de Fluxo dá vantagem por 2 ações', () => {
    const s = match('5v5');
    const p = getPlayer(s, 'A2');
    addStatus(p, 'em_fluxo', 0, 2);
    const a = buildSide(s, p, 'passe');
    expect(a.side.adv).toBe(1);
    a.consume();
    expect(hasStatus(p, 'em_fluxo')).toBe(true);
    buildSide(s, p, 'passe').consume();
    expect(hasStatus(p, 'em_fluxo')).toBe(false);
  });

  it('Protegendo: o desarme enfrenta Físico + 3', () => {
    const s = match('5v5');
    place(s, { A1: [5, 5], B1: [6, 5] });
    s.ball = { holder: 'A1', pos: { x: 5, y: 5 } };
    addStatus(getPlayer(s, 'A1'), 'protegendo');
    expect(actionOptions(s, 'B1').tackle).toEqual(['A1']);
  });
});

describe('partida completa', () => {
  for (const mode of MODES) {
    it(`${mode}: bots jogam até o fim sem colisão e com a bola sempre no portador`, () => {
      for (let i = 0; i < 5; i++) {
        const s = match(mode, `full-${mode}-${i}`);
        for (let g = 0; g < 500 && !s.finished; g++) {
          applyTurn(s, botTurn(s));
          for (const a of s.players) for (const b of s.players) if (a !== b) expect(eq(a.pos, b.pos)).toBe(false);
          if (s.ball.holder) expect(eq(getPlayer(s, s.ball.holder).pos, s.ball.pos)).toBe(true);
        }
        expect(s.finished).toBe(true);
      }
    });
  }

  it('primeiro a N gols encerra a partida', () => {
    const s = createMatch(quickSetup('3v3', { seed: 'first', firstTo: 1 }));
    for (let g = 0; g < 500 && !s.finished; g++) applyTurn(s, botTurn(s));
    expect(s.finished).toBe(true);
    expect(Math.max(s.score.A, s.score.B) <= 1 || s.half === 2).toBe(true);
  });
});
