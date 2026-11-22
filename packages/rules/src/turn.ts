// Turno completo: mover → (apoio) → ação → (armar reação), com Fluxo (docs/PLANO.md 3.2).

import { FLOW, STAMINA } from '@ego/content';
import {
  afterGoal,
  doCross,
  doDribble,
  doPass,
  doShot,
  doTackle,
  dribbleDest,
  gainFlow,
  giveBall,
  holderOf,
  type Ctx,
} from './actions';
import {
  cheb,
  eq,
  getPlayer,
  goalDistance,
  inArea,
  inFinalThird,
  inWing,
  isFree,
  line,
  ownGoalX,
  teammates,
} from './grid';
import { addStatus, advanceActor, baseMoveRange, hasStatus, kickoff, modeOf, removeStatus, rngOf } from './state';
import type { ActionInput, Cell, MatchState, PlayerState, TurnInput, TurnResult } from './types';

// ---------- movimento ----------

/** Casas que o jogador alcança neste turno (sem e com corrida). */
export function moveRange(s: MatchState, p: PlayerState, sprint: boolean): number {
  const m = modeOf(s);
  let r = baseMoveRange(p);
  if (s.ball.holder === p.id) r -= 1;
  if (sprint) r += STAMINA.sprintCells;
  return Math.max(0, Math.min(m.moveCap, r));
}

export function canSprint(p: PlayerState): boolean {
  return p.folego >= STAMINA.sprintCost;
}

export function moveCells(s: MatchState, id: string, sprint = false): Cell[] {
  const m = modeOf(s);
  const p = getPlayer(s, id);
  const r = moveRange(s, p, sprint && canSprint(p));
  const out: Cell[] = [];
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++) {
      const c = { x: p.pos.x + dx, y: p.pos.y + dy };
      if ((dx || dy) && isFree(s, c, m) && (!p.keeper || inArea(c, p.team, m))) out.push(c);
    }
  return out;
}

// ---------- o que dá pra fazer ----------

export interface ActionOptions {
  carrier: boolean;
  pass: string[];
  cross: boolean;
  shot: boolean;
  dribble: { target: string; types: import('./types').DribbleType[] }[];
  tackle: string[];
  mark: string[];
  keeper: boolean;
}

/** Ações possíveis a partir da posição atual (chame depois de simular o movimento). */
export function actionOptions(s: MatchState, id: string): ActionOptions {
  const m = modeOf(s);
  const p = getPlayer(s, id);
  const carrier = s.ball.holder === id;
  const opp = s.players.filter((o) => o.team !== p.team);
  const holder = holderOf(s);
  return {
    carrier,
    pass: carrier ? teammates(s, p).map((t) => t.id) : [],
    cross: carrier && !p.keeper && inWing(p.pos, m) && inFinalThird(p.pos, p.team, m),
    shot: carrier && !p.keeper && goalDistance(p.pos, p.team, m) <= m.shotMax,
    dribble: carrier && !p.keeper
      ? opp
          .filter((o) => cheb(o.pos, p.pos) === 1 && !hasStatus(o, 'caido'))
          .map((o) => ({ target: o.id, types: (['corte', 'finta', 'caneta', 'chapeu', 'arrancada', 'giro'] as const).filter((t) => dribbleDest(s, m, p, o, t)) }))
          .filter((d) => d.types.length)
      : [],
    tackle: !carrier && holder && holder.team !== p.team && !holder.keeper && cheb(holder.pos, p.pos) === 1 ? [holder.id] : [],
    mark: !carrier ? opp.filter((o) => !o.keeper && cheb(o.pos, p.pos) <= 1).map((o) => o.id) : [],
    keeper: p.keeper,
  };
}

export function validateAction(s: MatchState, id: string, a: ActionInput): boolean {
  const m = modeOf(s);
  const p = getPlayer(s, id);
  const o = actionOptions(s, id);
  switch (a.kind) {
    case 'nada':
    case 'proteger':
      return a.kind === 'nada' || o.carrier;
    case 'pedir':
      return !o.carrier;
    case 'passe':
      if (!o.carrier) return false;
      if (a.style === 'espaco') return !!a.cell && isFree(s, a.cell, m) && cheb(a.cell, p.pos) >= 1;
      return !!a.target && o.pass.includes(a.target);
    case 'cruzamento':
      return o.cross && !!a.cell && inArea(a.cell, p.team === 'A' ? 'B' : 'A', m);
    case 'chute':
      return o.shot && a.zone >= 0 && a.zone <= 5;
    case 'drible':
      return o.dribble.some((d) => d.target === a.target && d.types.includes(a.type));
    case 'desarme':
      return o.tackle.includes(a.target);
    case 'marcar':
      return o.mark.includes(a.target);
    case 'repor':
      return p.keeper && o.carrier && o.pass.includes(a.target);
    case 'comandar': {
      if (!p.keeper) return false;
      const t = s.players.find((x) => x.id === a.target);
      if (!t || t.team !== p.team || t.keeper) return false;
      return !a.cell || (cheb(a.cell, t.pos) === 1 && isFree(s, a.cell, m));
    }
    case 'ler':
      return p.keeper && a.zone >= 0 && a.zone <= 5;
    case 'tecnica':
      return false; // fase 2
  }
}

// ---------- aplicar ----------

function startOfTurn(p: PlayerState): void {
  p.folego = Math.min(STAMINA.max, p.folego + STAMINA.regenPerTurn);
  removeStatus(p, 'fora_posicao');
  removeStatus(p, 'protegendo');
  removeStatus(p, 'pedindo');
  for (const k of Object.keys(p.cooldowns)) if (p.cooldowns[k] > 0) p.cooldowns[k]--;
}

function endOfTurn(p: PlayerState): void {
  const h = p.statuses.find((x) => x.id === 'humilhado');
  if (h) {
    h.turns -= 1;
    if (h.turns < 0) removeStatus(p, 'humilhado');
  }
}

function doMove(ctx: Ctx, p: PlayerState, to: Cell, sprint: boolean): void {
  const s = ctx.s;
  if (sprint) p.folego -= STAMINA.sprintCost;
  const withBall = s.ball.holder === p.id;
  const path = line(p.pos, to).slice(1);
  let stop = path.length;
  if (!withBall && !s.ball.holder) {
    const i = path.findIndex((c) => eq(c, s.ball.pos));
    if (i >= 0) stop = i + 1;
  }
  const real = path.slice(0, stop);
  if (!real.length) return;
  p.pos = { ...real[real.length - 1] };
  ctx.ev.push({ t: 'move', id: p.id, path: real, withBall });
  if (withBall) s.ball.pos = { ...p.pos };
  else if (!s.ball.holder && eq(p.pos, s.ball.pos)) {
    giveBall(ctx, p, p.pos);
    ctx.ev.push({ t: 'text', text: `${p.name} domina a bola`, tone: 'good' });
  }
}

function resolveAction(ctx: Ctx, p: PlayerState, a: ActionInput): string {
  switch (a.kind) {
    case 'nada':
      return `${p.name} se posicionou`;
    case 'proteger':
      addStatus(p, 'protegendo');
      ctx.ev.push({ t: 'status', id: p.id, status: 'protegendo', on: true });
      return `${p.name} protege a bola`;
    case 'pedir':
      addStatus(p, 'pedindo');
      ctx.ev.push({ t: 'status', id: p.id, status: 'pedindo', on: true });
      return `${p.name} pede a bola`;
    case 'marcar': {
      const t = getPlayer(ctx.s, a.target);
      addStatus(t, 'marcado', 0, 0, p.id);
      ctx.ev.push({ t: 'status', id: t.id, status: 'marcado', on: true });
      return `${p.name} marca ${t.name}`;
    }
    case 'passe':
      return doPass(ctx, p, a.style, a.target, a.cell);
    case 'repor':
      return doPass(ctx, p, 'rasteiro', a.target, undefined, [{ source: 'habilidade', value: 1, label: 'Reposição' }]);
    case 'cruzamento':
      return doCross(ctx, p, a.style, a.cell);
    case 'chute':
      return doShot(ctx, p, a.zone);
    case 'drible':
      return doDribble(ctx, p, a.type, a.target);
    case 'desarme':
      return doTackle(ctx, p, a.target);
    case 'comandar': {
      const t = getPlayer(ctx.s, a.target);
      if (a.cell) {
        t.pos = { ...a.cell };
        ctx.ev.push({ t: 'move', id: t.id, path: [{ ...a.cell }], withBall: false });
      } else addStatus(t, 'comandado');
      return `${p.name} organiza ${t.name}`;
    }
    case 'ler':
      p.keeperGuess = a.zone;
      return `${p.name} estuda o atacante`;
    case 'tecnica':
      return `${p.name} se posicionou`;
  }
}

/** Goleiros bot (sem a bola) deslizam 1 casa na direção da bola, dentro da linha do gol. */
function keepersTrack(ctx: Ctx): void {
  const m = ctx.m;
  for (const k of ctx.s.players.filter((p) => p.keeper && !p.human)) {
    if (ctx.s.ball.holder === k.id) continue;
    const ty = Math.max(m.goalRows[0], Math.min(m.goalRows[m.goalRows.length - 1], ctx.s.ball.pos.y));
    const target = { x: ownGoalX(k.team, m), y: k.pos.y + Math.sign(ty - k.pos.y) };
    if (eq(target, k.pos) || !isFree(ctx.s, target, m)) continue;
    k.pos = target;
    ctx.ev.push({ t: 'move', id: k.id, path: [target], withBall: false });
  }
}

function finish(s: MatchState, ctx: Ctx): void {
  s.finished = true;
  s.winner = s.score.A > s.score.B ? 'A' : s.score.B > s.score.A ? 'B' : 'draw';
  ctx.ev.push({ t: 'end', winner: s.winner });
}

/** Valida o turno inteiro; inválido vira "ficar parado". */
export function sanitizeTurn(s: MatchState, input: TurnInput): TurnInput {
  const p = getPlayer(s, s.actor);
  let move = input.move ?? null;
  const sprint = !!input.sprint && canSprint(p);
  if (move && !moveCells(s, p.id, sprint).some((c) => eq(c, move!))) move = null;
  // a ação é validada a partir da posição depois do movimento
  const saved = { pos: { ...p.pos }, ball: { ...s.ball, pos: { ...s.ball.pos } } };
  if (move) {
    p.pos = { ...move };
    if (s.ball.holder === p.id) s.ball.pos = { ...move };
    else if (!s.ball.holder && line(saved.pos, move).some((c) => eq(c, s.ball.pos))) {
      // pegou a bola no caminho: para nela
      p.pos = { ...s.ball.pos };
      s.ball.holder = p.id;
    }
  }
  const ok = validateAction(s, p.id, input.action);
  p.pos = saved.pos;
  s.ball = saved.ball;
  const flow = input.flow && input.flow.use === 'estado' && p.fluxo >= FLOW.max ? input.flow : null;
  return { move, sprint: sprint && !!move, action: ok ? input.action : { kind: 'nada' }, flow, support: null, arm: null };
}

export function applyTurn(s: MatchState, raw: TurnInput): TurnResult {
  if (s.finished) return { actor: s.actor, events: [], summary: 'Partida encerrada' };
  const m = modeOf(s);
  const ctx: Ctx = { s, m, rng: rngOf(s), ev: [], goal: null };
  const p = getPlayer(s, s.actor);
  startOfTurn(p);
  const input = sanitizeTurn(s, raw);
  p.stats.turns++;

  if (input.flow?.use === 'estado') {
    p.fluxo = 0;
    addStatus(p, 'em_fluxo', 0, FLOW.stateActions);
    ctx.ev.push({ t: 'status', id: p.id, status: 'em_fluxo', on: true });
    ctx.ev.push({ t: 'text', text: `${p.name} entra no Fluxo!`, tone: 'good' });
  }
  if (input.move) doMove(ctx, p, input.move, !!input.sprint);
  const summary = resolveAction(ctx, p, input.action);
  endOfTurn(p);

  s.turn++;
  s.teamTurns[p.team]++;
  if (ctx.goal) {
    const firstTo = s.setup.firstTo;
    if (firstTo && s.score[ctx.goal] >= firstTo) {
      finish(s, ctx);
      return { actor: p.id, events: ctx.ev, summary };
    }
    afterGoal(ctx);
  } else keepersTrack(ctx);

  if (s.teamTurns.A >= m.turnsPerHalf && s.teamTurns.B >= m.turnsPerHalf) {
    if (s.half === 1) {
      s.half = 2;
      s.teamTurns = { A: 0, B: 0 };
      ctx.ev.push({ t: 'halftime' });
      ctx.ev.push({ t: 'text', text: 'Intervalo', tone: 'info' });
      kickoff(s, 'B');
      return { actor: p.id, events: ctx.ev, summary };
    }
    finish(s, ctx);
    return { actor: p.id, events: ctx.ev, summary };
  }
  if (!ctx.goal) advanceActor(s);
  return { actor: p.id, events: ctx.ev, summary };
}

export { holderOf };
