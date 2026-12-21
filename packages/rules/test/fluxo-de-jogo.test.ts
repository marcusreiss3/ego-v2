// Fluxo de jogo: batido (fim do pingue-pongue de desarme), foco do portador, fila de turnos e acréscimos.
import { getMode } from '@ego/content';
import { describe, expect, it } from 'vitest';
import {
  actionOptions,
  advanceActor,
  applyTurn,
  attackLive,
  createMatch,
  doDribble,
  doTackle,
  forceHalfEnd,
  getPlayer,
  hasStatus,
  modeOf,
  moveCells,
  quickSetup,
  upcomingActors,
  type Ctx,
  type MatchState,
} from '../src/index';

const match = (seed = 'fluxo') => createMatch(quickSetup('5v5', { seed, plain: true }));

function place(s: MatchState, spots: Record<string, [number, number]>) {
  let i = 0;
  for (const p of s.players) {
    const spot = spots[p.id];
    p.pos = spot ? { x: spot[0], y: spot[1] } : { x: i++, y: 0 };
  }
}

/** Dados viciados: cada rolagem tira o próximo valor da lista. */
function ctxOf(s: MatchState, rolls: number[]): Ctx {
  let k = 0;
  return { s, m: modeOf(s), rng: () => rolls[k++ % rolls.length], ev: [], goal: null, ok: null };
}

describe('batido', () => {
  it('quem perde a bola no desarme não pode desarmar de volta no turno seguinte do time dele', () => {
    const s = match();
    place(s, { A1: [6, 5], B1: [7, 5] });
    s.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doTackle(ctxOf(s, [0.97, 0.01]), getPlayer(s, 'B1'), 'A1');
    expect(s.ball.holder).toBe('B1');
    const a1 = getPlayer(s, 'A1');
    expect(hasStatus(a1, 'batido')).toBe(true);
    expect(actionOptions(s, 'A1').tackle).toEqual([]);
  });

  it('drible certo deixa o marcador batido (o giro não)', () => {
    const s = match();
    place(s, { A1: [6, 5], B1: [7, 5] });
    s.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doDribble(ctxOf(s, [0.97, 0.01]), getPlayer(s, 'A1'), 'arrancada', 'B1');
    expect(s.ball.holder).toBe('A1');
    expect(hasStatus(getPlayer(s, 'B1'), 'batido')).toBe(true);
    expect(actionOptions(s, 'B1').tackle).toEqual([]);

    const t = match('giro');
    place(t, { A1: [6, 5], B1: [7, 5] });
    t.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doDribble(ctxOf(t, [0.97, 0.01]), getPlayer(t, 'A1'), 'giro', 'B1');
    expect(hasStatus(getPlayer(t, 'B1'), 'batido')).toBe(false);
  });

  it('driblado não anda até o driblador jogar de novo', () => {
    const s = match('parado');
    place(s, { A1: [6, 5], B1: [7, 5] });
    s.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doDribble(ctxOf(s, [0.97, 0.01]), getPlayer(s, 'A1'), 'arrancada', 'B1');
    const b1 = getPlayer(s, 'B1');
    expect(moveCells(s, 'B1')).toEqual([]);
    // um turno de outro jogador do time do driblador não solta o batido
    s.actor = 'A2';
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(hasStatus(b1, 'batido')).toBe(true);
    // o turno do driblador solta
    s.actor = 'A1';
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(hasStatus(b1, 'batido')).toBe(false);
    expect(moveCells(s, 'B1').length).toBeGreaterThan(0);
  });

  it('tem teto: some depois de 3 turnos do time do batido mesmo sem o driblador jogar', () => {
    const s = match('teto');
    place(s, { A1: [6, 5], B1: [7, 5] });
    s.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doDribble(ctxOf(s, [0.97, 0.01]), getPlayer(s, 'A1'), 'arrancada', 'B1');
    const b1 = getPlayer(s, 'B1');
    s.turn++; // o drible fecha o turno do A1
    for (let i = 0; i < 3; i++) {
      expect(hasStatus(b1, 'batido')).toBe(true);
      s.actor = 'B2';
      applyTurn(s, { move: null, action: { kind: 'nada' } });
    }
    expect(hasStatus(b1, 'batido')).toBe(false);
  });

  it('na defesa, o foco vai para quem não está batido', () => {
    const s = match('cobertura');
    place(s, { A1: [6, 5], B1: [7, 5], B2: [9, 5] });
    s.ball = { holder: 'A1', pos: { x: 6, y: 5 } };
    doDribble(ctxOf(s, [0.97, 0.01]), getPlayer(s, 'A1'), 'arrancada', 'B1');
    s.nextTeam = 'B';
    s.focusNext.B = true;
    advanceActor(s);
    expect(s.actor).not.toBe('B1');
  });

  it('sem autor (estado antigo) some quando o próximo turno do time dele termina', () => {
    const s = match();
    const b1 = getPlayer(s, 'B1');
    s.actor = s.players.find((p) => p.team === 'A' && !p.keeper)!.id;
    b1.statuses.push({ id: 'batido', turns: 0, uses: 0, since: s.turn });
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(hasStatus(b1, 'batido')).toBe(true); // o turno do A não conta
    const next = getPlayer(s, s.actor);
    expect(next.team).toBe('B');
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(hasStatus(b1, 'batido')).toBe(false);
  });
});

describe('ordem dos turnos', () => {
  it('com a bola, o portador tem foco a cada 2 turnos do time', () => {
    const s = match('foco');
    const holder = s.ball.holder!;
    const team = getPlayer(s, holder).team;
    const mine: string[] = [];
    for (let i = 0; i < 12 && mine.length < 4; i++) {
      const actor = getPlayer(s, s.actor);
      if (actor.team === team) mine.push(actor.id);
      applyTurn(s, { move: null, action: { kind: 'nada' } });
      if (s.ball.holder !== holder) break;
    }
    expect(mine.filter((id) => id === holder).length).toBeGreaterThanOrEqual(2);
  });

  it('a fila mostra os próximos e bate com quem joga de fato', () => {
    const s = match('fila');
    const fila = upcomingActors(s, 3);
    expect(fila).toHaveLength(3);
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(s.actor).toBe(fila[0].id);
  });
});

describe('acréscimos', () => {
  function atacando(s: MatchState) {
    const m = getMode(s.setup.mode);
    place(s, { A1: [m.width - 3, 1], B1: [2, 8] });
    s.ball = { holder: 'A1', pos: { x: m.width - 3, y: 1 } };
  }

  it('tempo acaba com ataque no terço final: o lance continua (até 3 ações do ataque)', () => {
    const s = createMatch(quickSetup('5v5', { seed: 'acr', plain: true }));
    s.setup.turnsPerHalf = 1;
    atacando(s);
    expect(attackLive(s)).toBe(true);
    s.teamTurns = { A: 1, B: 0 };
    s.actor = 'B1';
    const r = applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(s.half).toBe(1);
    expect(s.stoppage?.team).toBe('A');
    expect(r.events.some((e) => e.t === 'text' && /Acréscimos/.test(e.text))).toBe(true);
    let acoesAtaque = 0;
    for (let i = 0; i < 12 && s.half === 1; i++) {
      // ninguém mexe na bola: os acréscimos acabam no limite
      s.ball = { holder: 'A1', pos: { ...getPlayer(s, 'A1').pos } };
      // o lance continua com quem está com a bola; a defesa joga no meio sem gastar o limite
      if (getPlayer(s, s.actor).team === 'A') {
        expect(s.actor).toBe('A1');
        acoesAtaque++;
      }
      applyTurn(s, { move: null, action: { kind: 'nada' } });
    }
    expect(acoesAtaque).toBe(3);
    expect(s.half).toBe(2);
    expect(s.stoppage).toBeNull();
  });

  it('sem ataque em andamento, o tempo acaba na hora', () => {
    const s = createMatch(quickSetup('5v5', { seed: 'acr2', plain: true }));
    s.setup.turnsPerHalf = 1;
    place(s, { A1: [3, 5] });
    s.ball = { holder: 'A1', pos: { x: 3, y: 5 } };
    s.teamTurns = { A: 1, B: 0 };
    s.actor = 'B1';
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(s.half).toBe(2);
  });

  it('relógio da partida oficial também respeita os acréscimos', () => {
    const s = match('relogio');
    atacando(s);
    const r = forceHalfEnd(s);
    expect(r.stoppage).toBe(true);
    expect(s.half).toBe(1);
    // perdeu a bola: o tempo fecha no próximo turno
    s.ball = { holder: 'B1', pos: { ...getPlayer(s, 'B1').pos } };
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(s.half).toBe(2);
  });
});

describe('Flow de Velocidade', () => {
  it('toda casa que a tela oferece na vez do jogador é aceita pelo motor, até o Flow acabar', () => {
    const s = match('flow-vel');
    const p = s.players.find((x) => !x.keeper)!;
    p.flow = 'disparada';
    p.flags.flowHalf = s.half;
    p.flags.flowMove = 1;
    p.flags.flowMoveTurns = 2;
    const longe = [0, 0, 0].map(() => {
      s.actor = p.id;
      s.ball = { holder: null, pos: { x: 0, y: 0 } };
      p.pos = { x: 8, y: 4 };
      p.statuses = [];
      p.folego = p.folegoMax;
      const casas = moveCells(s, p.id);
      const dist = (c: { x: number; y: number }) => Math.max(Math.abs(c.x - 8), Math.abs(c.y - 4));
      const alvo = casas.reduce((a, b) => (dist(b) > dist(a) ? b : a));
      applyTurn(s, { move: alvo, action: { kind: 'nada' } });
      expect(p.pos).toEqual(alvo);
      return dist(alvo);
    });
    expect(longe[1]).toBe(longe[0]);
    expect(longe[2]).toBe(longe[0] - 1);
  });
});
