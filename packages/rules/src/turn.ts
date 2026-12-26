// Turno completo: mover → (apoio) → ação → (armar reação), com Fluxo e Despertar (docs/PLANO.md 3.2 e 7.1).

import { ACTION_STAMINA, ATTR_TAGS, FLOW, STAMINA, getFlow, getTechnique, staminaRegen, traitStamina, type Effect, type FlowTrigger, type RollTag, type TechDef } from '@ego/content';
import {
  afterGoal,
  doCross,
  doDribble,
  doPass,
  doShot,
  doTackle,
  dropBall,
  dribbleDest,
  gainFlow,
  giveBall,
  holderOf,
  moveTo,
  scoreGoal,
  type Ctx,
} from './actions';
import type { Mod } from './dice';
import { applyEffects, condHolds, effectiveTech, hasSpecial, passiveEffects, rangeBonus } from './effects';
import { attackDir, attackGoalX, cheb, eq, getPlayer, goalDistance, inArea, inFinalThird, inWing, isFree, line, midY, opponents, ownGoalX, playerAt, teammates } from './grid';
import { rollPenalty } from './penaltis';
import { addStatus, advanceActor, baseMoveRange, expireBeaten, hasStatus, isExhausted, isTired, kickoff, modeOf, removeStatus, rngOf } from './state';
import type { ActionInput, Cell, DribbleType, MatchState, PlayerState, Team, TurnInput, TurnResult, Zone } from './types';

// ---------- movimento ----------

/** Casas que o jogador alcança neste turno (sem e com corrida), sem contar o bônus de linha reta. */
export function moveRange(s: MatchState, p: PlayerState, sprint: boolean): number {
  const m = modeOf(s);
  let r = baseMoveRange(p) + rangeBonus(s, p, 'movimento');
  if (s.ball.holder === p.id) r -= 1;
  // Flow de Velocidade: casas a mais enquanto durar
  if ((p.flags.flowMoveTurns ?? 0) > 0) r += p.flags.flowMove ?? 0;
  // Exausto: −1 casa
  if (isExhausted(p)) r -= 1;
  if (sprint) r += STAMINA.sprintCells;
  return Math.max(0, Math.min(m.moveCap, r));
}

/** Custo da corrida com o equipamento e os traços (nunca abaixo de 5). */
export function sprintCost(p: PlayerState): number {
  return Math.max(5, STAMINA.sprintCost + (p.gearFx?.sprintCusto ?? 0) + traitStamina(p.traits).sprint);
}

/** Exausto não corre. */
export function canSprint(p: PlayerState): boolean {
  return p.folego >= sprintCost(p) && !isExhausted(p);
}

/** Fôlego recuperado no começo do turno (sem o descanso). */
export function folegoRegenOf(p: PlayerState): number {
  const tired = isTired(p);
  // equipamento + talentos + traços somam no máximo STAMINA.regenExtraCap ("Segundo Fôlego" lendário fica fora do teto)
  const extra = Math.min(STAMINA.regenExtraCap, (p.gearFx?.folegoRegen ?? 0) + traitStamina(p.traits).regen);
  return staminaRegen(p.attrs.fisico) + extra + (tired && p.gearFx?.uniques?.includes('segundo_folego') ? 6 : 0);
}

/** Fôlego gasto ao andar N casas (a primeira é de graça; a corrida é cobrada à parte). */
export function moveStamina(cells: number): number {
  return Math.max(0, cells - STAMINA.freeCells);
}

/** Fôlego que uma ação básica gasta. */
export function actionStamina(a: ActionInput): number {
  switch (a.kind) {
    case 'passe':
      return ACTION_STAMINA[`passe_${a.style}`] ?? 3;
    case 'drible':
      return a.type === 'chapeu' || a.type === 'arrancada' ? ACTION_STAMINA.drible_forte : ACTION_STAMINA.drible;
    default:
      return ACTION_STAMINA[a.kind] ?? 0;
  }
}

const clampFolego = (p: PlayerState, v: number) => Math.max(0, Math.min(p.folegoMax ?? STAMINA.max, v));

// ---------- Flow ----------

export function flowTriggerHolds(s: MatchState, p: PlayerState, trigger: FlowTrigger): boolean {
  const m = modeOf(s);
  const foeTeam = p.team === 'A' ? 'B' : 'A';
  const holder = s.ball.holder ? getPlayer(s, s.ball.holder) : null;
  const mine = s.score[p.team], theirs = s.score[foeTeam];
  switch (trigger) {
    case 'na_area_adv':
      return inArea(p.pos, foeTeam, m);
    case 'com_bola':
      return holder?.id === p.id;
    case 'pressionado':
      return holder?.id === p.id && opponents(s, p).some((o) => !o.keeper && !hasStatus(o, 'caido') && cheb(o.pos, p.pos) <= 1);
    case 'time_com_bola':
      return !!holder && holder.team === p.team && holder.id !== p.id;
    case 'adversario_perto':
      return !!holder && holder.team !== p.team && cheb(holder.pos, p.pos) <= 2;
    case 'bola_na_area':
      return inArea(s.ball.pos, p.team, m);
    case 'cansado':
      return p.folego < (p.folegoMax ?? STAMINA.max) * 0.4;
    case 'placar_atras':
      return mine < theirs;
    case 'placar_igual_2t':
      return s.half === 2 && mine === theirs;
    case 'segundo_tempo_com_bola':
      return s.half === 2 && holder?.id === p.id;
    case 'fluxo_alto':
      return p.fluxo >= 60;
  }
}

/** Entra no Flow equipado se a condição acontecer (1× por tempo). */
function checkFlow(ctx: Ctx, p: PlayerState): void {
  const f = getFlow(p.flow);
  if (!f || p.flags.flowHalf === ctx.s.half) return;
  if (!flowTriggerHolds(ctx.s, p, f.trigger)) return;
  p.flags.flowHalf = ctx.s.half;
  if (f.attr === 'velocidade') {
    p.flags.flowMove = f.buff.value;
    p.flags.flowMoveTurns = f.buff.turns;
  } else
    for (const roll of ATTR_TAGS[f.attr])
      p.buffs.push({ roll, value: f.buff.value, adv: f.buff.adv ? 1 : 0, uses: f.buff.uses, turns: f.buff.turns, label: `Flow: ${f.name}` });
  if (f.buff.folego) p.folego = clampFolego(p, p.folego + f.buff.folego);
  ctx.ev.push({ t: 'text', text: `${p.name} entra no FLOW — ${f.name}!`, tone: 'good' });
}

/** Área onde o goleiro pode andar (área + alcance extra de passiva). */
function keeperCanStand(s: MatchState, p: PlayerState, c: Cell): boolean {
  const m = modeOf(s);
  if (inArea(c, p.team, m)) return true;
  const extra = rangeBonus(s, p, 'goleiro_area');
  if (!extra) return false;
  const gx = ownGoalX(p.team, m);
  const depth = p.team === 'A' ? c.x - (m.areaDepth - 1) : m.width - m.areaDepth - c.x;
  return depth <= extra && Math.abs(c.x - gx) < m.areaDepth + extra && c.y >= m.areaRows[0] - extra && c.y <= m.areaRows[1] + extra;
}

export function moveCells(s: MatchState, id: string, sprint = false): Cell[] {
  const m = modeOf(s);
  const p = getPlayer(s, id);
  // Batido fica para trás: não anda até quem passou por ele jogar de novo
  if (hasStatus(p, 'batido')) return [];
  const r = moveRange(s, p, sprint && canSprint(p));
  const straight = rangeBonus(s, p, 'movimento_reta');
  const rr = Math.min(m.moveCap, r + straight);
  const out: Cell[] = [];
  for (let dx = -rr; dx <= rr; dx++)
    for (let dy = -rr; dy <= rr; dy++) {
      if (!dx && !dy) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      const isStraight = dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy);
      if (d > r && !(isStraight && d <= rr)) continue;
      const c = { x: p.pos.x + dx, y: p.pos.y + dy };
      if (isFree(s, c, m) && (!p.keeper || keeperCanStand(s, p, c))) out.push(c);
    }
  return out;
}

// ---------- o que dá pra fazer ----------

export interface ActionOptions {
  carrier: boolean;
  pass: string[];
  cross: boolean;
  shot: boolean;
  dribble: { target: string; types: DribbleType[] }[];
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
    tackle: !carrier && holder && holder.team !== p.team && !holder.keeper && !hasStatus(p, 'batido') && cheb(holder.pos, p.pos) === 1 ? [holder.id] : [],
    mark: !carrier ? opp.filter((o) => !o.keeper && cheb(o.pos, p.pos) <= 1).map((o) => o.id) : [],
    keeper: p.keeper,
  };
}

// ---------- técnicas ----------

export type TechSlot = 'acao' | 'apoio' | 'reacao' | 'despertar';

/** O jogador tem essa técnica montada (ou copiada)? */
function owns(p: PlayerState, id: string): boolean {
  return p.loadout.includes(id) || p.copied === id;
}

/** Motivo para não poder usar (null = pode). */
export function techProblem(s: MatchState, p: PlayerState, id: string, slot: TechSlot, params: { target?: string; cell?: Cell; zone?: Zone } = {}): string | null {
  const def = effectiveTech(p, id);
  if (!def) return 'Técnica desconhecida';
  if (!owns(p, id)) return 'Técnica fora da montagem';
  if (def.kind !== slot) return 'Tipo de técnica errado';
  if ((p.cooldowns[id] ?? 0) > 0) return `Recarga: ${p.cooldowns[id]} turno(s)`;
  if (slot === 'despertar') {
    if (p.fluxo < FLOW.max) return 'Fluxo não está cheio';
    if (p.awakenedHalf === s.half) return 'Despertar já usado neste tempo';
  } else if (p.folego < def.cost) return 'Fôlego insuficiente';
  if (slot === 'reacao') return null;
  const m = modeOf(s);
  const range = def.range ?? 99;
  if (def.target === 'aliado') {
    const t = params.target ? s.players.find((x) => x.id === params.target) : null;
    if (!t || t.team !== p.team || t.id === p.id || cheb(t.pos, p.pos) > range) return 'Escolha um aliado no alcance';
  }
  if (def.target === 'adversario') {
    const t = params.target ? s.players.find((x) => x.id === params.target) : null;
    if (!t || t.team === p.team || cheb(t.pos, p.pos) > range) return 'Escolha um adversário no alcance';
  }
  if (def.target === 'casa') {
    if (!params.cell || !isFree(s, params.cell, m) || cheb(params.cell, p.pos) > range) return 'Escolha uma casa no alcance';
  }
  // técnica de ação apoiada numa jogada: a jogada precisa ser possível
  const o = actionOptions(s, p.id);
  switch (def.base) {
    case 'chute':
      if (!o.shot) return 'Fora do alcance de chute';
      break;
    case 'passe':
      if (!o.carrier || !params.target || !o.pass.includes(params.target)) return 'Escolha um aliado para o passe';
      break;
    case 'cruzamento':
      if (!o.cross || !params.cell || !inArea(params.cell, p.team === 'A' ? 'B' : 'A', m)) return 'Cruzamento só da ponta, no terço final, para a área';
      break;
    case 'drible':
      if (!params.target || !o.dribble.some((d) => d.target === params.target)) return 'Encoste num adversário para driblar';
      break;
    case 'desarme':
      if (!params.target || !o.tackle.includes(params.target)) return 'Encoste no portador para desarmar';
      break;
  }
  return null;
}

/** Bônus/vantagem/regras da técnica viram um buff de 1 uso para a jogada base. */
function techBuff(p: PlayerState, def: TechDef, tag: RollTag): void {
  const mods = def.effects.filter((e) => !e.cond || e.cond);
  let value = 0, adv: -1 | 0 | 1 = 0, foeAdv = false;
  const ign: NonNullable<PlayerState['buffs'][number]['ignores']> = [];
  for (const e of mods) {
    if (e.k === 'bonus' && (e.roll === tag || e.roll === 'qualquer')) value += e.value;
    if (e.k === 'vantagem' && (e.roll === tag || e.roll === 'qualquer')) adv = 1;
    if (e.k === 'desvantagemAlvo' && (e.roll === tag || e.roll === 'qualquer')) foeAdv = true;
    if (e.k === 'ignorar') ign.push(e.regra);
  }
  if (value || adv || foeAdv || ign.length) p.buffs.push({ roll: tag, value, adv, foeAdv, ignores: ign, uses: 1, turns: 1, label: def.name });
}

const BASE_TAG: Record<string, RollTag> = { chute: 'chute', passe: 'passe', cruzamento: 'cruzamento', drible: 'drible', desarme: 'desarme' };

function payTech(p: PlayerState, def: TechDef, slot: TechSlot, s: MatchState): void {
  if (slot === 'despertar') {
    p.fluxo = 0;
    p.awakenedHalf = s.half;
  } else p.folego -= def.cost;
  // +1 porque o fim desta mesma vez já desconta; talento de recarga tira até ficar em 1
  p.cooldowns[def.id] = (def.cooldown > 0 ? Math.max(1, def.cooldown - (p.gearFx?.cdReduce ?? 0)) : def.cooldown) + 1;
  if (p.copied === def.id) {
    p.copied = null;
  }
}

/** Efeitos que não são bônus de jogada (estado, mover, recurso, marcar casa...). */
const immediate = (effects: Effect[]) => effects.filter((e) => !['bonus', 'vantagem', 'desvantagemAlvo', 'ignorar', 'aoSucesso', 'aoFalhar'].includes(e.k));

/** Drible que uma técnica de drible usa: o pedido, se couber; senão o primeiro que cabe (undefined = nenhum). */
export function techDribble(s: MatchState, p: PlayerState, o: PlayerState, wanted?: DribbleType): DribbleType | undefined {
  const types = (['finta', 'corte', 'arrancada', 'caneta', 'chapeu', 'giro'] as DribbleType[]).filter((t) => dribbleDest(s, modeOf(s), p, o, t));
  return wanted && types.includes(wanted) ? wanted : types[0];
}

/** Antes da rolagem de uma técnica apoiada numa jogada: o bônus dela e os efeitos imediatos. */
function castTech(ctx: Ctx, p: PlayerState, def: TechDef, params: { target?: string; cell?: Cell }): void {
  const tag = BASE_TAG[def.base!];
  techBuff(p, def, tag);
  applyEffects(ctx.s, p, immediate(def.effects), { target: params.target ? getPlayer(ctx.s, params.target) : null, cell: params.cell ?? null, label: def.name, tag },
    (text) => ctx.ev.push({ t: 'text', text, tone: 'info' }), (who, to) => moveTo(ctx, who, to));
}

function runTech(ctx: Ctx, p: PlayerState, id: string, slot: TechSlot, params: { target?: string; cell?: Cell; zone?: Zone; type?: DribbleType }): string {
  const s = ctx.s;
  const def = effectiveTech(p, id)!;
  payTech(p, def, slot, s);
  ctx.ev.push({ t: 'tech', id: p.id, tech: id, awakening: slot === 'despertar' });
  // passiva de copiar: quem tem e está perto aprende a técnica (1×/partida)
  if (slot === 'acao' || slot === 'despertar')
    for (const o of s.players)
      if (o.id !== p.id && hasSpecial(o, 'copiar_tecnica') !== null && cheb(o.pos, p.pos) <= 2 && !(o.oncePerMatch.copiar === 0)) {
        o.copied = id;
        o.oncePerMatch.copiar = 0;
        ctx.ev.push({ t: 'text', text: `${o.name} copia ${def.name}!`, tone: 'info' });
      }
  const target = params.target ? getPlayer(s, params.target) : null;
  const log = (text: string) => ctx.ev.push({ t: 'text', text, tone: 'info' });
  const mv = (who: PlayerState, to: Cell) => moveTo(ctx, who, to);
  const base = def.base && def.base !== 'nenhuma' ? def.base : null;

  if (!base) {
    // apoio / Despertar sem jogada: bônus viram buff para a próxima rolagem do tipo indicado
    applyEffects(s, p, def.effects, { target, cell: params.cell ?? null, label: def.name }, log, mv);
    return `${p.name} usa ${def.name}`;
  }
  castTech(ctx, p, def, params);
  ctx.ok = null;
  let summary = '';
  const extra: Mod[] = [];
  switch (base) {
    case 'chute':
      summary = doShot(ctx, p, (params.zone ?? 1) as Zone, false, extra);
      break;
    case 'passe':
      summary = doPass(ctx, p, 'rasteiro', params.target, undefined, extra);
      break;
    case 'cruzamento':
      summary = doCross(ctx, p, 'alto', params.cell!, extra);
      break;
    case 'drible': {
      const o = getPlayer(s, params.target!);
      summary = doDribble(ctx, p, techDribble(s, p, o, params.type)!, params.target!, extra);
      break;
    }
    case 'desarme':
      summary = doTackle(ctx, p, params.target!, extra, def.effects.some((e) => e.k === 'especial') || def.name.toLowerCase().includes('carrinho'));
      break;
  }
  // buff que sobrou (jogada não rolou) some
  p.buffs = p.buffs.filter((b) => b.label !== def.name);
  for (const e of def.effects)
    if ((e.k === 'aoSucesso' && ctx.ok) || (e.k === 'aoFalhar' && ctx.ok === false)) applyEffects(s, p, e.efeitos, { target, cell: params.cell ?? null, label: def.name }, log, mv);
  return summary || `${p.name} usa ${def.name}`;
}

// ---------- validação ----------

export function validateAction(s: MatchState, id: string, a: ActionInput): boolean {
  const m = modeOf(s);
  const p = getPlayer(s, id);
  const o = actionOptions(s, id);
  switch (a.kind) {
    case 'nada':
      return true;
    case 'proteger':
      return o.carrier;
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
      return techProblem(s, p, a.tech, 'acao', a) === null;
  }
}

// ---------- aplicar ----------

function startOfTurn(s: MatchState, p: PlayerState): void {
  p.folego = clampFolego(p, p.folego + folegoRegenOf(p));
  removeStatus(p, 'fora_posicao');
  removeStatus(p, 'protegendo');
  removeStatus(p, 'pedindo');
  // reação armada que não disparou: devolve metade do fôlego
  if (p.armed) {
    p.folego = clampFolego(p, p.folego + Math.floor(p.armedCost / 2));
    p.armed = null;
    p.armedCost = 0;
  }
  for (const b of p.buffs) b.turns -= 1;
  p.buffs = p.buffs.filter((b) => b.turns > 0 && b.uses > 0);
  void s;
}

function endOfTurn(p: PlayerState): void {
  // no fim da vez, e não no começo: assim a recarga que a tela mostra (e trava) é a mesma que o motor confere
  for (const k of Object.keys(p.cooldowns)) if (p.cooldowns[k] > 0) p.cooldowns[k]--;
  // no fim da vez, e não no começo: as casas a mais que a tela oferece são as que o motor aceita
  if ((p.flags.flowMoveTurns ?? 0) > 0) p.flags.flowMoveTurns--;
  const h = p.statuses.find((x) => x.id === 'humilhado');
  if (h) {
    h.turns -= 1;
    if (h.turns < 0) removeStatus(p, 'humilhado');
  }
}

function doMove(ctx: Ctx, p: PlayerState, to: Cell, sprint: boolean): void {
  const s = ctx.s;
  if (sprint) p.folego -= sprintCost(p);
  const withBall = s.ball.holder === p.id;
  const path = line(p.pos, to).slice(1);
  let stop = path.length;
  if (!withBall && !s.ball.holder && isFree(s, s.ball.pos, ctx.m)) {
    const i = path.findIndex((c) => eq(c, s.ball.pos));
    if (i >= 0) stop = i + 1;
  }
  const real = path.slice(0, stop);
  if (!real.length) return;
  const foeTeam = p.team === 'A' ? 'B' : 'A';
  const wasInArea = inArea(p.pos, foeTeam, ctx.m);
  p.pos = { ...real[real.length - 1] };
  p.flags.moved = real.length;
  p.flags.movedTurn = s.turn;
  // entrou na área adversária por uma casa sem marcação (passiva de visão espacial)
  if (!wasInArea && inArea(p.pos, foeTeam, ctx.m) && !opponents(s, p).some((o) => !o.keeper && cheb(o.pos, p.pos) <= 1)) p.flags.areaLivre = s.turn;
  ctx.ev.push({ t: 'move', id: p.id, path: real, withBall });
  if (withBall) s.ball.pos = { ...p.pos };
  else if (!s.ball.holder && eq(p.pos, s.ball.pos)) {
    giveBall(ctx, p, p.pos);
    ctx.ev.push({ t: 'text', text: `${p.name} domina a bola`, tone: 'good' });
  }
  // passivas que reagem ao movimento (ex.: andou 3+ casas → Embalado)
  for (const { e } of passiveEffects(p))
    if (e.k === 'estado' && e.alvo === 'self' && (e.cond === 'moveu_3' || e.cond === 'entrou_area_livre') && condHolds(s, p, e.cond))
      addStatus(p, e.estado as never, e.turnos ?? 0, e.usos ?? 0);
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
      if (a.cell) moveTo(ctx, t, a.cell);
      else addStatus(t, 'comandado');
      return `${p.name} organiza ${t.name}`;
    }
    case 'ler':
      p.keeperGuess = a.zone;
      return `${p.name} estuda o atacante`;
    case 'tecnica':
      return runTech(ctx, p, a.tech, 'acao', a);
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
    // deslizou para a casa da bola solta (rebote da espalmada): fica com ela
    if (!ctx.s.ball.holder && eq(target, ctx.s.ball.pos) && !hasStatus(k, 'caido')) {
      giveBall(ctx, k, target);
      ctx.ev.push({ t: 'text', text: `${k.name} fica com o rebote`, tone: 'bad' });
    }
  }
}

/**
 * Rede de segurança: bola solta numa casa ocupada não pode existir (ninguém consegue pisar nela e a bola some sob o
 * jogador). Quem está em cima domina; se estiver caído, ela escorre para o lado.
 */
function settleLooseBall(ctx: Ctx): void {
  const s = ctx.s;
  if (s.ball.holder || !playerAt(s, s.ball.pos)) return;
  dropBall(ctx, s.ball.pos);
}

/** Fim do tempo: no 1º vai para o intervalo e a saída do Vermelho; no 2º encerra a partida. */
function endHalf(s: MatchState, ctx: Ctx): void {
  if (s.half === 1) {
    s.half = 2;
    s.teamTurns = { A: 0, B: 0 };
    // intervalo: recupera metade do que falta
    for (const x of s.players) x.folego = clampFolego(x, x.folego + Math.ceil(((x.folegoMax ?? STAMINA.max) - x.folego) * STAMINA.halftimeRecover));
    ctx.ev.push({ t: 'halftime' });
    ctx.ev.push({ t: 'text', text: 'Intervalo', tone: 'info' });
    kickoff(s, 'B');
    return;
  }
  finish(s, ctx);
}

/** Limite de ações do time atacando nos acréscimos (os turnos da defesa não contam). */
export const STOPPAGE_TURNS = 3;

/** Ataque em andamento: o time está com a bola (fora do goleiro) no terço final do campo. */
export function attackLive(s: MatchState, team?: Team): boolean {
  const h = s.ball.holder ? getPlayer(s, s.ball.holder) : null;
  if (!h || h.keeper || (team && h.team !== team)) return false;
  return inFinalThird(h.pos, h.team, modeOf(s));
}

/** O tempo acabou: com ataque em andamento, entra nos acréscimos (true) em vez de encerrar. */
function startStoppage(s: MatchState, ctx: Ctx): boolean {
  if (s.stoppage || !attackLive(s)) return false;
  const h = getPlayer(s, s.ball.holder!);
  s.stoppage = { team: h.team, left: STOPPAGE_TURNS };
  ctx.ev.push({ t: 'text', text: 'Acréscimos: o lance continua', tone: 'info' });
  return true;
}

/**
 * Encerra o tempo atual pelo relógio (partida oficial com tempo real: 2 × 10 min). Devolve os eventos para a
 * tela, como um turno. Com ataque em andamento entra nos acréscimos: o tempo acaba sozinho no applyTurn quando o
 * lance termina (`stoppage` no resultado avisa o servidor).
 */
export function forceHalfEnd(s: MatchState): TurnResult & { stoppage?: boolean } {
  if (s.finished) return { actor: s.actor, events: [], summary: 'Partida encerrada' };
  const ctx: Ctx = { s, m: modeOf(s), rng: rngOf(s), ev: [], goal: null, ok: null };
  if (s.stoppage) return { actor: s.actor, events: [], summary: 'Acréscimos', stoppage: true };
  if (s.penalty) {
    s.stoppage = { team: getPlayer(s, s.penalty.shooter).team, left: 1 };
    return { actor: s.actor, events: [], summary: 'Acréscimos', stoppage: true };
  }
  if (startStoppage(s, ctx)) return { actor: s.actor, events: ctx.ev, summary: 'Acréscimos', stoppage: true };
  const first = s.half === 1;
  endHalf(s, ctx);
  return { actor: s.actor, events: ctx.ev, summary: first ? 'Fim do 1º tempo' : 'Fim de jogo' };
}

function finish(s: MatchState, ctx: Ctx): void {
  s.finished = true;
  s.winner = s.score.A > s.score.B ? 'A' : s.score.B > s.score.A ? 'B' : 'draw';
  ctx.ev.push({ t: 'end', winner: s.winner });
}

/** Marca o pênalti: bola na marca, goleiro na linha e a área livre. Quem sofreu a falta bate. */
function awardPenalty(ctx: Ctx, victim: string): void {
  const s = ctx.s, m = ctx.m;
  const shooter = getPlayer(s, victim);
  const keeper = s.players.find((x) => x.team !== shooter.team && x.keeper);
  if (!keeper) return;
  const gx = attackGoalX(shooter.team, m);
  const spot = { x: gx - attackDir(shooter.team) * 3, y: midY(m) };
  const goal = { x: gx, y: midY(m) };
  removeStatus(shooter, 'caido');
  removeStatus(keeper, 'caido');
  shooter.pos = spot;
  keeper.pos = goal;
  // o resto sai da área e da frente da bola, cada um para a casa livre mais perto
  const taken = [spot, goal];
  const out = (c: Cell) => !inArea(c, keeper.team, m) && Math.abs(c.x - gx) > 3;
  const rest = s.players.filter((x) => x !== shooter && x !== keeper);
  const stay = rest.filter((x) => out(x.pos));
  taken.push(...stay.map((x) => x.pos));
  for (const x of rest.filter((q) => !stay.includes(q))) {
    let best: Cell | null = null;
    for (let cx = 0; cx < m.width; cx++) for (let cy = 0; cy < m.height; cy++) {
      const c = { x: cx, y: cy };
      if (out(c) && !taken.some((t) => eq(t, c)) && (!best || cheb(c, x.pos) < cheb(best, x.pos))) best = c;
    }
    x.pos = best!;
    taken.push(best!);
  }
  s.ball = { holder: shooter.id, pos: { ...spot } };
  s.lastPass = null;
  s.actor = shooter.id;
  s.penalty = { shooter: shooter.id, keeper: keeper.id };
}

/** Cobra o pênalti marcado (quem não escolheu, a IA escolhe). Não gasta turno; o tempo que já tinha acabado fecha aqui. */
export function takePenalty(s: MatchState, pick: { shot?: Zone | null; guess?: Zone | null } = {}): TurnResult {
  if (s.finished || !s.penalty) return { actor: s.actor, events: [], summary: '' };
  const m = modeOf(s);
  const ctx: Ctx = { s, m, rng: rngOf(s), ev: [], goal: null, ok: null };
  const p = getPlayer(s, s.penalty.shooter), k = getPlayer(s, s.penalty.keeper);
  s.penalty = null;
  const r = rollPenalty(ctx.rng, p, k, pick.shot ?? null, pick.guess ?? null);
  ctx.ev.push(r.event);
  p.stats.shots++;
  const summary = `Pênalti: ${r.text}`;
  if (r.result === 'gol') {
    scoreGoal(ctx, p);
    if (s.setup.firstTo && s.score[p.team] >= s.setup.firstTo) {
      s.stoppage = null;
      finish(s, ctx);
      return { actor: p.id, events: ctx.ev, summary };
    }
    afterGoal(ctx);
    for (const x of s.players) x.folego = clampFolego(x, x.folego + STAMINA.goalRecover);
  } else {
    ctx.ev.push({ t: 'text', text: r.text, tone: 'bad' });
    if (r.result === 'defesa') {
      k.stats.saves++;
      gainFlow(ctx, k, FLOW.defesa);
    }
    giveBall(ctx, k, k.pos);
  }
  const perHalf = s.setup.turnsPerHalf ?? m.turnsPerHalf;
  if (s.stoppage || (s.teamTurns.A >= perHalf && s.teamTurns.B >= perHalf)) {
    s.stoppage = null;
    endHalf(s, ctx);
  } else if (!ctx.goal) advanceActor(s);
  return { actor: p.id, events: ctx.ev, summary };
}

/** Valida o turno inteiro; partes inválidas são descartadas (ação inválida vira "ficar parado"). */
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
    else if (!s.ball.holder && isFree(s, s.ball.pos, modeOf(s)) && line(saved.pos, move).some((c) => eq(c, s.ball.pos))) {
      p.pos = { ...s.ball.pos };
      s.ball.holder = p.id;
    }
  }
  const ok = validateAction(s, p.id, input.action);
  const support = input.support && techProblem(s, p, input.support.tech, 'apoio', input.support) === null ? input.support : null;
  const arm = input.arm && techProblem(s, p, input.arm, 'reacao') === null ? input.arm : null;
  let flow: TurnInput['flow'] = null;
  if (input.flow?.use === 'estado' && p.fluxo >= FLOW.max) flow = input.flow;
  if (input.flow?.use === 'despertar' && techProblem(s, p, input.flow.tech, 'despertar', input.flow) === null) flow = input.flow;
  p.pos = saved.pos;
  s.ball = saved.ball;
  return { move, sprint: sprint && !!move, action: ok ? input.action : { kind: 'nada' }, flow, support, arm };
}

/** Fôlego da ação: andar custa por casa; parado e sem fazer nada = descanso; marcar/pedir/ler recuperam um pouco. */
function settleStamina(s: MatchState, p: PlayerState, input: TurnInput): void {
  const resting = !input.move && input.action.kind === 'nada' && !input.support && !input.arm && !input.flow;
  const walked = input.move && p.flags.movedTurn === s.turn ? p.flags.moved ?? 0 : 0;
  if (resting) p.folego = clampFolego(p, p.folego + STAMINA.restBonus);
  else p.folego = clampFolego(p, p.folego - actionStamina(input.action) - moveStamina(walked));
}

/** Do começo do turno até antes da ação: recuperação, Flow, Fluxo, movimento, Despertar e apoio. */
function openTurn(ctx: Ctx, p: PlayerState, raw: TurnInput): TurnInput {
  const s = ctx.s;
  startOfTurn(s, p);
  checkFlow(ctx, p);
  const input = sanitizeTurn(s, raw);
  if (input.flow?.use === 'estado') {
    p.fluxo = 0;
    addStatus(p, 'em_fluxo', 0, FLOW.stateActions);
    ctx.ev.push({ t: 'status', id: p.id, status: 'em_fluxo', on: true });
    ctx.ev.push({ t: 'text', text: `${p.name} entra no Fluxo!`, tone: 'good' });
  }
  if (input.move) doMove(ctx, p, input.move, !!input.sprint);
  if (input.flow?.use === 'despertar') runTech(ctx, p, input.flow.tech, 'despertar', input.flow);
  if (input.support) runTech(ctx, p, input.support.tech, 'apoio', input.support);
  return input;
}

export function applyTurn(s: MatchState, raw: TurnInput): TurnResult {
  if (s.finished) return { actor: s.actor, events: [], summary: 'Partida encerrada' };
  // simulação: pênalti pendente é batido pela IA (o servidor chama takePenalty com as escolhas)
  if (s.penalty) return takePenalty(s);
  const m = modeOf(s);
  const ctx: Ctx = { s, m, rng: rngOf(s), ev: [], goal: null, ok: null };
  const p = getPlayer(s, s.actor);
  const input = openTurn(ctx, p, raw);
  p.stats.turns++;
  const summary = ctx.goal ? `GOL de ${p.name}` : resolveAction(ctx, p, input.action);
  settleStamina(s, p, input);
  if (input.arm && !ctx.goal) {
    const def = effectiveTech(p, input.arm)!;
    if (p.folego >= def.cost) {
      p.folego -= def.cost;
      p.armed = input.arm;
      p.armedCost = def.cost;
      ctx.ev.push({ t: 'text', text: `${p.name} fica de olho (${def.name})`, tone: 'info' });
    }
  }
  endOfTurn(p);
  // batido dura até quem bateu jogar de novo (com teto em turnos do time do batido)
  expireBeaten(s, p);

  s.turn++;
  s.teamTurns[p.team]++;
  if (ctx.foul) {
    // o pênalti é batido mesmo com o tempo esgotado: quem fecha o tempo é o takePenalty
    awardPenalty(ctx, ctx.foul);
    if (s.penalty) return { actor: p.id, events: ctx.ev, summary };
  }
  if (ctx.goal) {
    const firstTo = s.setup.firstTo;
    if (firstTo && s.score[ctx.goal] >= firstTo) {
      finish(s, ctx);
      return { actor: p.id, events: ctx.ev, summary };
    }
    afterGoal(ctx);
    for (const x of s.players) x.folego = clampFolego(x, x.folego + STAMINA.goalRecover);
  } else {
    keepersTrack(ctx);
    settleLooseBall(ctx);
  }

  const perHalf = s.setup.turnsPerHalf ?? m.turnsPerHalf;
  if (s.stoppage) {
    // acréscimos: acaba quando o lance termina (gol, bola perdida, chute defendido…) ou quando o time atacando
    // usa as suas ações; os turnos da defesa não gastam o limite
    if (p.team === s.stoppage.team) s.stoppage.left--;
    if (ctx.goal || s.stoppage.left <= 0 || !attackLive(s, s.stoppage.team)) {
      s.stoppage = null;
      endHalf(s, ctx);
      return { actor: p.id, events: ctx.ev, summary };
    }
  } else if (s.teamTurns.A >= perHalf && s.teamTurns.B >= perHalf) {
    if (!ctx.goal && startStoppage(s, ctx)) {
      advanceActor(s);
      return { actor: p.id, events: ctx.ev, summary };
    }
    endHalf(s, ctx);
    return { actor: p.id, events: ctx.ev, summary };
  }
  if (!ctx.goal) advanceActor(s);
  return { actor: p.id, events: ctx.ev, summary };
}

/** Cópia da partida com o turno aberto (tudo antes da ação). Nada aqui rola dado. */
function openedCopy(match: MatchState, raw: TurnInput) {
  const s = structuredClone(match);
  const ctx: Ctx = { s, m: modeOf(s), rng: () => 0.5, ev: [], goal: null, ok: null };
  const p = getPlayer(s, s.actor);
  return { s, ctx, p, input: openTurn(ctx, p, raw) };
}

/**
 * A partida no instante da rolagem, para a tela calcular a chance da jogada montada: numa cópia, com o movimento, o apoio
 * e o Fluxo do plano. `tech`: técnica de ação em escolha, com o custo e os bônus já aplicados.
 */
export function atRoll(match: MatchState, raw: TurnInput, tech?: { id: string; target?: string; cell?: Cell }): { s: MatchState; p: PlayerState } {
  const { s, ctx, p } = openedCopy(match, { ...raw, action: { kind: 'nada' } });
  const def = tech && effectiveTech(p, tech.id);
  if (def?.base && def.base !== 'nenhuma') {
    payTech(p, def, 'acao', s);
    castTech(ctx, p, def, tech!);
  }
  return { s, p };
}

/**
 * Fôlego com que o jogador da vez termina o turno se confirmar `raw` (a tela mostra antes de enviar), já com a
 * recuperação do começo do turno. Fica de fora o que depende do dado: o gol (+10 para todos) e os efeitos de acertar ou
 * errar.
 */
export function folegoAfter(match: MatchState, raw: TurnInput): number {
  const { s, p, input } = openedCopy(match, raw);
  if (input.action.kind === 'tecnica') {
    const def = effectiveTech(p, input.action.tech)!;
    payTech(p, def, 'acao', s);
    applyEffects(s, p, def.effects.filter((e) => e.k === 'recurso'), { label: def.name }, () => {}, () => {});
  }
  settleStamina(s, p, input);
  if (input.arm) {
    const { cost } = effectiveTech(p, input.arm)!;
    if (p.folego >= cost) p.folego -= cost;
  }
  return p.folego;
}

export { holderOf };
