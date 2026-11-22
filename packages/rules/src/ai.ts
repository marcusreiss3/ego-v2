// IA dos bots: escolhe movimento + técnica de apoio + ação + reação + Fluxo (docs/PLANO.md fase 4).

import { getTechnique, type ModeConfig, type RollTag } from '@ego/content';
import { dribbleDest, holderOf } from './actions';
import { bestShotZone, dribbleChance, passChance, shotChance, tackleChance, withPos } from './chances';
import { effectiveTech } from './effects';
import { attackDir, attackGoalX, cheb, eq, getPlayer, goalDistance, inArea, inFinalThird, inWing, isFree, midY, opponents, teammates } from './grid';
import type { Rng } from './rng';
import { hasStatus, modeOf, rngOf } from './state';
import { actionOptions, moveCells, techProblem } from './turn';
import type { ActionInput, Cell, Difficulty, DribbleType, MatchState, PlayerState, TurnInput, Zone } from './types';

interface Profile {
  /** Chance de escolher um plano aleatório entre os 4 melhores. */
  noise: number;
  /** Chance mínima para chutar. */
  shotMin: number;
  /** Leitura do goleiro usada nas estimativas. */
  read: number;
  /** Quanto valoriza avançar (ambição). */
  ambition: number;
  /** Usa técnicas? */
  techs: boolean;
}

export const DIFFICULTY: Record<Difficulty, Profile> = {
  facil: { noise: 0.45, shotMin: 0.18, read: 0.25, ambition: 0.7, techs: false },
  normal: { noise: 0.18, shotMin: 0.25, read: 0.33, ambition: 1, techs: true },
  dificil: { noise: 0.06, shotMin: 0.27, read: 0.38, ambition: 1.1, techs: true },
  infernal: { noise: 0, shotMin: 0.28, read: 0.42, ambition: 1.2, techs: true },
};

/** Nível sugerido dos bots por dificuldade a partir de um nível base (Regional e treinos). */
export const DIFFICULTY_LEVEL_OFFSET: Record<Difficulty, number> = { facil: -8, normal: 0, dificil: 5, infernal: 10 };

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

// ---------- técnicas ----------

/** Quanto uma técnica melhora a chance de uma jogada (estimativa simples a partir dos efeitos). */
function techGain(p: PlayerState, techId: string, tag: RollTag): number {
  const def = effectiveTech(p, techId);
  if (!def) return 0;
  let g = 0;
  for (const e of def.effects) {
    if ((e.k === 'bonus') && (e.roll === tag || e.roll === 'qualquer')) g += e.value * 0.045;
    if (e.k === 'vantagem' && (e.roll === tag || e.roll === 'qualquer')) g += 0.15;
    if (e.k === 'desvantagemAlvo' && (e.roll === tag || e.roll === 'qualquer')) g += 0.12;
    if (e.k === 'ignorar') g += 0.08;
  }
  return g;
}

function techCostPenalty(p: PlayerState, techId: string): number {
  const def = getTechnique(techId);
  if (!def) return 1;
  // fôlego vale mais quando está acabando
  const scarce = p.folego - def.cost < 30 ? 0.12 : 0.03;
  return (def.cost / 100) * scarce * 3;
}

const actionTechs = (p: PlayerState, base: string) =>
  p.loadout.concat(p.copied ? [p.copied] : []).filter((id) => {
    const d = getTechnique(id);
    return d && d.kind === 'acao' && d.base === base;
  });

// ---------- com a bola ----------

interface Plan { move: Cell | null; action: ActionInput; score: number; tag: RollTag | null }

function carrierPlans(s: MatchState, p: PlayerState, prof: Profile): Plan[] {
  const m = modeOf(s);
  const plans: Plan[] = [];
  const goal = { x: attackGoalX(p.team, m), y: midY(m) };
  const dir = attackDir(p.team);
  const candidates: (Cell | null)[] = [null];
  const fwd = stepToward(s, p, goal, 1.5);
  if (fwd) candidates.push(fwd);
  const wideY = p.pos.y < midY(m) ? 0 : m.height - 1;
  const wide = stepToward(s, p, { x: p.pos.x + dir * 3, y: wideY }, 1.5);
  if (wide && (!fwd || !eq(wide, fwd))) candidates.push(wide);
  const inside = stepToward(s, p, { x: goal.x - dir * 2, y: midY(m) }, 0.8);
  if (inside && !candidates.some((c) => c && eq(c, inside))) candidates.push(inside);

  for (const mv of candidates) {
    const at = mv ?? p.pos;
    withPos(s, p, at, () => {
      const opts = actionOptions(s, p.id);
      const progress = (at.x - p.pos.x) * dir;
      const pressed = opponents(s, p).some((o) => !hasStatus(o, 'caido') && cheb(o.pos, at) === 1);

      // chute (com técnicas de chute)
      if (opts.shot) {
        const b = bestShotZone(s, p, prof.read);
        const good = b.chance >= prof.shotMin;
        const base = good ? 1.6 + b.chance * 3 : b.chance * 1.4;
        plans.push({ move: mv, action: { kind: 'chute', zone: b.zone }, score: base, tag: 'chute' });
        if (prof.techs)
          for (const t of actionTechs(p, 'chute')) {
            if (techProblem(s, p, t, 'acao', { zone: b.zone }) !== null) continue;
            const c = Math.min(0.95, b.chance + techGain(p, t, 'chute'));
            const sc = (c >= prof.shotMin * 0.85 ? 1.6 + c * 3 : c * 1.4) - techCostPenalty(p, t);
            plans.push({ move: mv, action: { kind: 'tecnica', tech: t, zone: b.zone }, score: sc, tag: 'chute' });
          }
      }
      // cruzamento para alguém na área
      if (opts.cross) {
        const defending = p.team === 'A' ? 'B' : 'A';
        for (const t of teammates(s, p).filter((x) => !x.keeper && inArea(x.pos, defending, m))) {
          const c = passChance(s, p, t.pos, 'alto', t);
          plans.push({ move: mv, action: { kind: 'cruzamento', style: 'alto', cell: { ...t.pos } }, score: 0.9 + c * 1.3 * prof.ambition, tag: 'cruzamento' });
        }
      }
      // passes
      for (const id of opts.pass) {
        const t = getPlayer(s, id);
        if (t.keeper) continue;
        const style = cheb(t.pos, at) > 5 ? 'alto' : 'rasteiro';
        const c = passChance(s, p, t.pos, style, t);
        const gain = (t.pos.x - at.x) * dir;
        // estimativa barata: chute no meio de onde o companheiro está
        const tShot = goalDistance(t.pos, t.team, m) <= m.shotMax ? shotChance(s, t, 1, false, prof.read) : 0;
        const value = 0.75 + gain * 0.1 * prof.ambition + tShot * 1.2 + (hasStatus(t, 'pedindo') ? 0.05 : 0);
        plans.push({ move: mv, action: { kind: 'passe', style, target: id }, score: c * value - (1 - c) * 0.35, tag: 'passe' });
        if (prof.techs && style === 'rasteiro')
          for (const tt of actionTechs(p, 'passe')) {
            if (techProblem(s, p, tt, 'acao', { target: id }) !== null) continue;
            const c2 = Math.min(0.95, c + techGain(p, tt, 'passe'));
            plans.push({ move: mv, action: { kind: 'tecnica', tech: tt, target: id }, score: c2 * value - (1 - c2) * 0.35 - techCostPenalty(p, tt), tag: 'passe' });
          }
      }
      // dribles (tipos e técnicas de drible)
      for (const d of opts.dribble) {
        const o = getPlayer(s, d.target);
        for (const type of d.types) {
          if (type === 'giro') continue;
          const c = dribbleChance(s, p, d.target, type);
          const dest = dribbleDest(s, m, p, o, type);
          const gain = dest ? (dest.x - at.x) * dir : 0;
          const bonus = type === 'caneta' || type === 'chapeu' ? 0.15 : 0;
          plans.push({ move: mv, action: { kind: 'drible', type, target: d.target }, score: c * (0.8 + gain * 0.18 * prof.ambition + bonus) - (1 - c) * 0.6, tag: 'drible' });
        }
        if (prof.techs)
          for (const tt of actionTechs(p, 'drible')) {
            if (techProblem(s, p, tt, 'acao', { target: d.target }) !== null) continue;
            const c = Math.min(0.95, dribbleChance(s, p, d.target, d.types.includes('finta') ? 'finta' : d.types[0]) + techGain(p, tt, 'drible'));
            plans.push({ move: mv, action: { kind: 'tecnica', tech: tt, target: d.target }, score: c * 1.15 - (1 - c) * 0.6 - techCostPenalty(p, tt), tag: 'drible' });
          }
      }
      // só conduzir
      plans.push({ move: mv, action: pressed ? { kind: 'proteger' } : { kind: 'nada' }, score: 0.5 + progress * 0.07 * prof.ambition - (pressed ? 0.3 : 0), tag: null });
    });
  }
  return plans;
}

// ---------- sem a bola ----------

function offBall(s: MatchState, p: PlayerState): TurnInput {
  const m = modeOf(s);
  const holder = holderOf(s);
  const dir = attackDir(p.team);

  if (p.keeper) return { move: null, action: { kind: 'nada' } };

  if (!holder) {
    const mine = s.players.filter((x) => x.team === p.team && !x.keeper && !hasStatus(x, 'caido'));
    const nearest = mine.sort((a, b) => cheb(a.pos, s.ball.pos) - cheb(b.pos, s.ball.pos))[0];
    if (nearest?.id === p.id) return { move: stepToward(s, p, s.ball.pos), action: { kind: 'nada' } };
  }

  if (holder && holder.team === p.team) {
    const role = m.formation.find((f) => f.slot === p.id.slice(1))?.role;
    const depth = role === 'zagueiro' ? -2 : role === 'atacante' ? 3 : 1;
    const tx = Math.max(1, Math.min(m.width - 2, holder.pos.x + dir * depth));
    let target = { x: tx, y: laneFor(p, m) };
    if (role !== 'zagueiro' && inFinalThird(holder.pos, holder.team, m) && inWing(holder.pos, m)) target = { x: attackGoalX(p.team, m) - dir * 1, y: midY(m) };
    else if (role === 'atacante' && inFinalThird(holder.pos, holder.team, m)) target = { x: attackGoalX(p.team, m) - dir * 2, y: midY(m) + (p.pos.y < midY(m) ? -1 : 1) };
    const mv = stepToward(s, p, clampCell(target, m), 0.6);
    return { move: mv, action: { kind: 'pedir' } };
  }

  const ref = holder?.pos ?? s.ball.pos;
  const defenders = s.players.filter((x) => x.team === p.team && !x.keeper && !hasStatus(x, 'caido'));
  const presser = [...defenders].sort((a, b) => cheb(a.pos, ref) - cheb(b.pos, ref))[0];
  if (holder && presser?.id === p.id) {
    const spots: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const c = { x: holder.pos.x + dx, y: holder.pos.y + dy };
        if ((dx || dy) && isFree(s, c, m)) spots.push(c);
      }
    const reach = moveCells(s, p.id).concat([p.pos]);
    const ok = spots.filter((c) => reach.some((r) => eq(r, c)));
    // prefere fechar pelo lado do próprio gol
    ok.sort((a, b) => (a.x - b.x) * dir || cheb(a, p.pos) - cheb(b, p.pos));
    const spot = ok[0];
    if (spot || cheb(p.pos, holder.pos) === 1) {
      const mv = spot && !eq(spot, p.pos) ? spot : null;
      const at = mv ?? p.pos;
      const c = withPos(s, p, at, () => (cheb(at, holder.pos) === 1 && !holder.keeper ? tackleChance(s, p, holder.id) : 0));
      if (c > 0.33) return { move: mv, action: { kind: 'desarme', target: holder.id } };
      return { move: mv, action: { kind: 'marcar', target: holder.id } };
    }
    return { move: stepToward(s, p, holder.pos), action: { kind: 'nada' } };
  }
  // fecha a faixa entre a bola e o próprio gol
  const role = m.formation.find((f) => f.slot === p.id.slice(1))?.role;
  const back = role === 'zagueiro' ? 3 : 1;
  const tx = Math.max(1, Math.min(m.width - 2, ref.x - dir * back));
  const ty = Math.round(laneFor(p, m) * 0.6 + ref.y * 0.4);
  const mv = stepToward(s, p, { x: tx, y: ty });
  const at = mv ?? p.pos;
  const markable = opponents(s, p).find((o) => !o.keeper && cheb(o.pos, at) <= 1);
  return { move: mv, action: markable ? { kind: 'marcar', target: markable.id } : { kind: 'nada' } };
}

// ---------- goleiro com a bola ----------

function keeperWithBall(s: MatchState, p: PlayerState, prof: Profile): TurnInput {
  const opts = actionOptions(s, p.id);
  let best: { id: string; score: number } | null = null;
  for (const id of opts.pass) {
    const t = getPlayer(s, id);
    const c = passChance(s, p, t.pos, 'rasteiro', t);
    const sc = c * (1 + cheb(t.pos, p.pos) * 0.03);
    if (!best || sc > best.score) best = { id, score: sc };
  }
  let action: ActionInput = best ? { kind: 'repor', target: best.id } : { kind: 'nada' };
  if (best && prof.techs)
    for (const t of actionTechs(p, 'passe'))
      if (techProblem(s, p, t, 'acao', { target: best.id }) === null && p.folego > 50) {
        action = { kind: 'tecnica', tech: t, target: best.id };
        break;
      }
  return { move: null, action, arm: pickReaction(s, p) };
}

// ---------- apoio, reação e Fluxo ----------

function pickSupport(s: MatchState, p: PlayerState, tag: RollTag | null, action: ActionInput): TurnInput['support'] {
  if (!tag) return null;
  for (const id of p.loadout) {
    const def = getTechnique(id);
    if (!def || def.kind !== 'apoio') continue;
    const helps = def.effects.some((e) => (e.k === 'bonus' || e.k === 'vantagem' || e.k === 'desvantagemAlvo') && (e.roll === tag || e.roll === 'qualquer'));
    const params: { target?: string; cell?: Cell } = {};
    if (def.target === 'aliado') continue;
    if (def.target === 'casa') continue;
    if (def.target === 'adversario') {
      if (action.kind === 'desarme') params.target = action.target;
      else continue;
    }
    if (!helps && !def.effects.some((e) => e.k === 'estado' || e.k === 'recurso')) continue;
    if (p.folego - def.cost < 35) continue;
    if (techProblem(s, p, id, 'apoio', params) === null) return { tech: id, ...params };
  }
  return null;
}

function pickReaction(s: MatchState, p: PlayerState): string | null {
  if (s.ball.holder && getPlayer(s, s.ball.holder).team === p.team) return null;
  for (const id of p.loadout) {
    const def = getTechnique(id);
    if (!def || def.kind !== 'reacao') continue;
    if (p.folego - def.cost < 30) continue;
    if (techProblem(s, p, id, 'reacao') === null) return id;
  }
  return null;
}

function pickFlow(s: MatchState, p: PlayerState, tag: RollTag | null): TurnInput['flow'] {
  if (p.fluxo < 100) return null;
  const aw = p.loadout.find((id) => getTechnique(id)?.kind === 'despertar');
  if (aw && techProblem(s, p, aw, 'despertar') === null) {
    const def = getTechnique(aw)!;
    const touches = def.effects.some((e) => (e.k === 'bonus' || e.k === 'vantagem') && (e.roll === tag || e.roll === 'qualquer'));
    const general = def.effects.some((e) => e.k === 'estado');
    if (touches || general) return { use: 'despertar', tech: aw };
  }
  return tag ? { use: 'estado' } : null;
}

/** Decide o turno do jogador da vez. */
export function botTurn(s: MatchState, id: string = s.actor, rng: Rng = rngOf(s)): TurnInput {
  const p = getPlayer(s, id);
  const prof = DIFFICULTY[p.difficulty];
  if (p.keeper && s.ball.holder === p.id) return keeperWithBall(s, p, prof);
  if (s.ball.holder === p.id) {
    const plans = carrierPlans(s, p, prof).sort((a, b) => b.score - a.score);
    let pick = plans[0];
    if (prof.noise && rng() < prof.noise) pick = plans[Math.floor(rng() * Math.min(4, plans.length))];
    const support = prof.techs ? pickSupport(s, p, pick.tag, pick.action) : null;
    const flow = prof.techs ? pickFlow(s, p, pick.tag) : p.fluxo >= 100 && pick.tag ? ({ use: 'estado' } as const) : null;
    return { move: pick.move, action: pick.action, support, flow };
  }
  const t = offBall(s, p);
  const tag: RollTag | null = t.action.kind === 'desarme' ? 'desarme' : null;
  return {
    ...t,
    support: prof.techs ? pickSupport(s, p, tag, t.action) : null,
    arm: prof.techs ? pickReaction(s, p) : null,
    flow: prof.techs ? pickFlow(s, p, tag) : null,
  };
}

export type { DribbleType, Zone };
export { shotChance };
