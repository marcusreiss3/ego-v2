// IA dos bots: escolhe movimento + ação para o jogador da vez (docs/PLANO.md fase 4).

import { getMode, type ModeConfig } from '@ego/content';
import { dribbleDest, holderOf } from './actions';
import { bestShotZone, dribbleChance, passChance, tackleChance, withPos } from './chances';
import { attackDir, attackGoalX, cheb, eq, getPlayer, goalDistance, inArea, inFinalThird, inWing, isFree, midY, opponents, ownGoalX, teammates } from './grid';
import type { Rng } from './rng';
import { hasStatus, modeOf, rngOf } from './state';
import { actionOptions, canSprint, moveCells } from './turn';
import type { ActionInput, Cell, Difficulty, DribbleType, MatchState, PlayerState, TurnInput, Zone } from './types';

interface Profile {
  /** Chance de jogar uma ação aleatória válida. */
  noise: number;
  shotMin: number;
  /** Quanto a IA lê o chute (goleiro) — usado nas estimativas. */
  read: number;
}

export const DIFFICULTY: Record<Difficulty, Profile> = {
  facil: { noise: 0.3, shotMin: 0.18, read: 0.25 },
  normal: { noise: 0.12, shotMin: 0.24, read: 0.33 },
  dificil: { noise: 0.04, shotMin: 0.28, read: 0.38 },
  infernal: { noise: 0, shotMin: 0.3, read: 0.42 },
};

const clampCell = (c: Cell, m: ModeConfig): Cell => ({ x: Math.max(0, Math.min(m.width - 1, c.x)), y: Math.max(0, Math.min(m.height - 1, c.y)) });

/** Melhor casa alcançável em direção a um alvo (desempata evitando adversários). */
function stepToward(s: MatchState, p: PlayerState, target: Cell, avoid = 0): Cell | null {
  const cells = moveCells(s, p.id);
  let best: Cell | null = null;
  let bestS = cheb(p.pos, target) + 0.01;
  const opp = opponents(s, p).filter((o) => !hasStatus(o, 'caido'));
  for (const c of cells) {
    const crowd = avoid ? opp.filter((o) => cheb(o.pos, c) <= 1).length * avoid : 0;
    const sc = cheb(c, target) + Math.abs(c.y - target.y) * 0.05 + crowd;
    if (sc < bestS) { bestS = sc; best = c; }
  }
  return best;
}

function laneFor(p: PlayerState, m: ModeConfig): number {
  const f = m.formation.find((x) => x.slot === p.id.slice(1));
  return f?.pos.y ?? midY(m);
}

// ---------- com a bola ----------

interface Plan { move: Cell | null; action: ActionInput; score: number }

function carrierPlans(s: MatchState, p: PlayerState, prof: Profile, rng: Rng): Plan[] {
  const m = modeOf(s);
  const plans: Plan[] = [];
  const goal = { x: attackGoalX(p.team, m), y: midY(m) };
  const dir = attackDir(p.team);
  const candidates: (Cell | null)[] = [null];
  const fwd = stepToward(s, p, goal, 1.5);
  if (fwd) candidates.push(fwd);
  const wide = stepToward(s, p, { x: p.pos.x + dir * 3, y: p.pos.y < midY(m) ? 0 : m.height - 1 }, 1.5);
  if (wide && (!fwd || !eq(wide, fwd))) candidates.push(wide);

  for (const mv of candidates) {
    const at = mv ?? p.pos;
    withPos(s, p, at, () => {
      const opts = actionOptions(s, p.id);
      const progress = (at.x - p.pos.x) * dir;
      // chute
      if (opts.shot) {
        const b = bestShotZone(s, p, prof.read);
        plans.push({ move: mv, action: { kind: 'chute', zone: b.zone }, score: b.chance >= prof.shotMin ? 2 + b.chance * 3 : b.chance * 2 });
      }
      // cruzamento para alguém na área
      if (opts.cross) {
        const defending = p.team === 'A' ? 'B' : 'A';
        const mates = teammates(s, p).filter((t) => !t.keeper && inArea(t.pos, defending, m));
        for (const t of mates) {
          const c = passChance(s, p, t.pos, 'alto', t);
          plans.push({ move: mv, action: { kind: 'cruzamento', style: 'alto', cell: { ...t.pos } }, score: 1 + c * 1.6 });
        }
      }
      // passes
      for (const id of opts.pass) {
        const t = getPlayer(s, id);
        if (t.keeper) continue;
        const style = cheb(t.pos, at) > 5 ? 'alto' : 'rasteiro';
        const c = passChance(s, p, t.pos, style, t);
        const gain = (t.pos.x - at.x) * dir;
        const danger = goalDistance(t.pos, t.team, m) <= m.shotMax ? 0.4 : 0;
        plans.push({ move: mv, action: { kind: 'passe', style, target: id }, score: c * (0.8 + gain * 0.12 + danger) });
      }
      // dribles
      for (const d of opts.dribble) {
        for (const type of d.types) {
          if (type === 'giro') continue;
          const c = dribbleChance(s, p, d.target, type);
          const o = getPlayer(s, d.target);
          const dest = dribbleDest(s, m, p, o, type);
          const gain = dest ? (dest.x - at.x) * dir : 0;
          plans.push({ move: mv, action: { kind: 'drible', type, target: d.target }, score: c * (0.9 + gain * 0.2) - (1 - c) * 0.5 });
        }
      }
      // só conduzir
      const pressed = opponents(s, p).some((o) => !hasStatus(o, 'caido') && cheb(o.pos, at) === 1);
      plans.push({ move: mv, action: pressed ? { kind: 'proteger' } : { kind: 'nada' }, score: 0.55 + progress * 0.08 - (pressed ? 0.25 : 0) });
    });
  }
  // ruído leve para não ficar previsível
  for (const pl of plans) pl.score += (rng() - 0.5) * 0.15;
  return plans;
}

// ---------- sem a bola ----------

function offBall(s: MatchState, p: PlayerState, prof: Profile): TurnInput {
  const m = modeOf(s);
  const holder = holderOf(s);
  const dir = attackDir(p.team);

  // goleiro humano AFK: fica no gol
  if (p.keeper) return { move: null, action: { kind: 'nada' } };

  if (!holder) {
    const mine = s.players.filter((x) => x.team === p.team && !x.keeper && !hasStatus(x, 'caido'));
    const nearest = mine.sort((a, b) => cheb(a.pos, s.ball.pos) - cheb(b.pos, s.ball.pos))[0];
    if (nearest?.id === p.id) return { move: stepToward(s, p, s.ball.pos), action: { kind: 'nada' } };
  }

  if (holder && holder.team === p.team) {
    const slot = p.id.slice(1);
    const role = m.formation.find((f) => f.slot === slot)?.role;
    const depth = role === 'zagueiro' ? -2 : role === 'atacante' ? 3 : 1;
    const tx = Math.max(1, Math.min(m.width - 2, holder.pos.x + dir * depth));
    let target = { x: tx, y: laneFor(p, m) };
    if (role === 'atacante' && inFinalThird(holder.pos, holder.team, m) && inWing(holder.pos, m)) {
      // ponta vai cruzar: atacante entra na área
      target = { x: attackGoalX(p.team, m) - dir * 1, y: midY(m) };
    }
    const mv = stepToward(s, p, clampCell(target, m), 0.6);
    return { move: mv, action: { kind: 'pedir' } };
  }

  // adversário com a bola
  const ref = holder?.pos ?? s.ball.pos;
  const defenders = s.players.filter((x) => x.team === p.team && !x.keeper && !hasStatus(x, 'caido'));
  const presser = [...defenders].sort((a, b) => cheb(a.pos, ref) - cheb(b.pos, ref))[0];
  if (holder && presser?.id === p.id) {
    // encosta pelo lado do próprio gol e tenta o desarme no mesmo turno
    const spots: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const c = { x: holder.pos.x + dx, y: holder.pos.y + dy };
        if ((dx || dy) && isFree(s, c, m)) spots.push(c);
      }
    const reach = moveCells(s, p.id).concat([p.pos]);
    const ok = spots.filter((c) => reach.some((r) => eq(r, c)));
    ok.sort((a, b) => (a.x - b.x) * dir - 0 || cheb(a, p.pos) - cheb(b, p.pos));
    const spot = ok[0];
    if (spot || cheb(p.pos, holder.pos) === 1) {
      const mv = spot && !eq(spot, p.pos) ? spot : null;
      const at = mv ?? p.pos;
      const c = withPos(s, p, at, () => (cheb(at, holder.pos) === 1 && !holder.keeper ? tackleChance(s, p, holder.id) : 0));
      if (c > 0.3) return { move: mv, action: { kind: 'desarme', target: holder.id } };
      return { move: mv, action: { kind: 'marcar', target: holder.id } };
    }
    return { move: stepToward(s, p, holder.pos), action: { kind: 'nada' } };
  }
  // fecha a faixa entre a bola e o próprio gol
  const slot = p.id.slice(1);
  const role = m.formation.find((f) => f.slot === slot)?.role;
  const back = role === 'zagueiro' ? 3 : 1;
  const tx = Math.max(1, Math.min(m.width - 2, ref.x - dir * back));
  const ty = Math.round(laneFor(p, m) * 0.6 + ref.y * 0.4);
  const mv = stepToward(s, p, { x: tx, y: ty });
  const at = mv ?? p.pos;
  const markable = opponents(s, p).find((o) => !o.keeper && cheb(o.pos, at) <= 1 && (ownGoalX(p.team, m) - o.pos.x) * -dir < 6);
  void prof;
  return { move: mv, action: markable ? { kind: 'marcar', target: markable.id } : { kind: 'nada' } };
}

// ---------- goleiro com a bola ----------

function keeperWithBall(s: MatchState, p: PlayerState): TurnInput {
  const opts = actionOptions(s, p.id);
  let best: { id: string; score: number } | null = null;
  for (const id of opts.pass) {
    const t = getPlayer(s, id);
    const c = passChance(s, p, t.pos, 'rasteiro', t);
    const sc = c * (1 + cheb(t.pos, p.pos) * 0.03);
    if (!best || sc > best.score) best = { id, score: sc };
  }
  return { move: null, action: best ? { kind: 'repor', target: best.id } : { kind: 'nada' } };
}

/** Decide o turno do jogador da vez. */
export function botTurn(s: MatchState, id: string = s.actor, rng: Rng = rngOf(s)): TurnInput {
  const p = getPlayer(s, id);
  const prof = DIFFICULTY[p.difficulty];
  const flow = p.fluxo >= 100 ? ({ use: 'estado' } as const) : null;
  if (p.keeper && s.ball.holder === p.id) return keeperWithBall(s, p);
  if (s.ball.holder === p.id) {
    const plans = carrierPlans(s, p, prof, rng);
    if (prof.noise && rng() < prof.noise && plans.length) {
      const pick = plans[Math.floor(rng() * plans.length)];
      return { move: pick.move, action: pick.action, flow };
    }
    plans.sort((a, b) => b.score - a.score);
    const pick = plans[0];
    const sprint = false;
    return { move: pick.move, sprint, action: pick.action, flow };
  }
  const t = offBall(s, p, prof);
  return { ...t, sprint: !!t.move && canSprint(p) && rng() < 0.1 ? false : false, flow };
}

export type { DribbleType, Zone };
export const _modeForTests = getMode;
