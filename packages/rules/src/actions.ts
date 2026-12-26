// Resolução das ações (docs/PLANO.md 3.3–3.8) com passivas, reações e técnicas (seção 7).

import { DRIBBLE, FLOW, FOUL, PASS, SHOT, getTechnique, type AttrKey, type ModeConfig, type RollTag, type Trigger } from '@ego/content';
import { capMods, check, opposed, rollDie, type Adv, type Mod, type Side } from './dice';
import { applyEffects, applyStatus, effectiveTech, hasSpecial, ignores, markedCellBonus, passiveAfterRoll, rangeBonus } from './effects';
import {
  attackDir,
  attackGoalX,
  cheb,
  clampCell,
  eq,
  getPlayer,
  goalDistance,
  inArea,
  inBounds,
  isFree,
  line,
  nearestGoalCell,
  opponents,
  playerAt,
  zoneCol,
  zoneGoalRow,
} from './grid';
import { buildSide } from './modifiers';
import type { Rng } from './rng';
import { addStatus, beat, cannotReact, hasStatus, kickoff, modeOf, removeStatus } from './state';
import type { Cell, DribbleType, MatchEvent, MatchState, PlayerState, RollView, Team, Zone } from './types';

export interface Ctx {
  s: MatchState;
  m: ModeConfig;
  rng: Rng;
  ev: MatchEvent[];
  /** Gol marcado neste turno (encerra a resolução). */
  goal: Team | null;
  /** Resultado da última jogada principal (para efeitos de técnica ao acertar/errar). */
  ok: boolean | null;
  /** Quem sofreu falta na área neste turno (vira pênalti). */
  foul?: string;
}

// ---------- utilidades ----------

export function gainFlow(ctx: Ctx, p: PlayerState, amount: number): void {
  const gear = 1 + (p.gearFx?.fluxoGanho ?? 0) / 100;
  p.fluxo = Math.min(FLOW.max, p.fluxo + Math.round(amount * ctx.m.flowGain * gear));
}

export function giveBall(ctx: Ctx, to: PlayerState | null, pos: Cell): void {
  const lp = ctx.s.lastPass;
  if (lp && lp.to === SPACE && to && to.id !== lp.from && to.team === getPlayer(ctx.s, lp.from).team) lp.to = to.id;
  // a assistência vale enquanto quem recebeu fica com a bola até o gol; trocou de dono (ou soltou), acabou
  else if (lp && lp.to !== to?.id) lp.broken = true;
  ctx.s.ball = { holder: to?.id ?? null, pos: { ...pos } };
  if (to) ctx.s.lastTouch = to.id;
  ctx.ev.push({ t: 'give', id: to?.id ?? null, pos: { ...pos } });
}

/** `lastPass.to` de um passe no espaço que ainda não tem dono: o primeiro companheiro que pegar vira o receptor. */
const SPACE = '*';

/** Bola cai numa casa: se tiver alguém lá, ele fica com ela. */
export function dropBall(ctx: Ctx, cell: Cell): void {
  let c = clampCell(cell, ctx.m);
  const who = playerAt(ctx.s, c) ?? null;
  if (who && !hasStatus(who, 'caido')) return giveBall(ctx, who, c);
  if (who) {
    // quem está caído não domina: a bola escorre para a casa livre mais próxima
    const free: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const n = { x: c.x + dx, y: c.y + dy };
        if ((dx || dy) && isFree(ctx.s, n, ctx.m)) free.push(n);
      }
    if (free.length) c = free[Math.floor(ctx.rng() * free.length)];
  }
  giveBall(ctx, null, c);
}

export function moveTo(ctx: Ctx, who: PlayerState, to: Cell): void {
  who.pos = { ...to };
  if (ctx.s.ball.holder === who.id) ctx.s.ball.pos = { ...to };
  ctx.ev.push({ t: 'move', id: who.id, path: [{ ...to }], withBall: ctx.s.ball.holder === who.id });
}

const say = (ctx: Ctx) => (text: string) => ctx.ev.push({ t: 'text', text, tone: 'info' });
const mover = (ctx: Ctx) => (who: PlayerState, to: Cell) => moveTo(ctx, who, to);

function rollView(who: PlayerState, label: string, side: Side, die: RollView['die'], total: number, vs: RollView['vs'], success: boolean, chance: number, ranked: boolean): RollView {
  return { who: who.id, label, attr: side.attr, die, mods: capMods(side.mods, ranked).parts, total, vs, success, chance };
}

const ranked = (ctx: Ctx) => ctx.s.setup.ranked;
const bonusOf = (ctx: Ctx, side: Side) => side.attr + capMods(side.mods, ranked(ctx)).total;

function knockDown(ctx: Ctx, p: PlayerState): void {
  if (applyStatus(ctx.s, p, 'caido', 1)) ctx.ev.push({ t: 'status', id: p.id, status: 'caido', on: true });
}

// ---------- reações armadas ----------

export interface ReactionBoost {
  mods: Mod[];
  adv: Adv;
  techId: string;
}

/** Se o jogador armou uma reação com esse gatilho, dispara: devolve o bônus para a rolagem de reação. */
export function triggerReaction(ctx: Ctx, p: PlayerState, trigger: Trigger): ReactionBoost | null {
  if (!p.armed) return null;
  const def = effectiveTech(p, p.armed);
  if (!def || def.trigger !== trigger) return null;
  const techId = p.armed;
  p.armed = null;
  p.armedCost = 0;
  p.cooldowns[techId] = def.cooldown > 0 ? Math.max(1, def.cooldown - (p.gearFx?.cdReduce ?? 0)) : def.cooldown;
  ctx.ev.push({ t: 'tech', id: p.id, tech: techId, awakening: false });
  const mods: Mod[] = [];
  let adv: Adv = 0;
  for (const e of def.effects) {
    if (e.k === 'bonus') mods.push({ source: 'habilidade', value: e.value, label: def.name });
    if (e.k === 'vantagem') adv = 1;
  }
  return { mods, adv, techId };
}

function reactionAfter(ctx: Ctx, p: PlayerState, boost: ReactionBoost | null, success: boolean, target: PlayerState | null): void {
  if (!boost) return;
  const def = effectiveTech(p, boost.techId);
  if (!def) return;
  for (const e of def.effects)
    if ((e.k === 'aoSucesso' && success) || (e.k === 'aoFalhar' && !success)) applyEffects(ctx.s, p, e.efeitos, { target, label: def.name }, say(ctx), mover(ctx));
}

// ---------- disputa genérica ----------

interface DuelSpec {
  label: string;
  atk: PlayerState;
  atkAttr: AttrKey | number;
  atkTag: RollTag;
  def: PlayerState;
  defAttr: AttrKey | number;
  defTag: RollTag;
  trigger?: Trigger;
  atkExtra?: Mod[];
  /** Vitória do atacante, antes das passivas: quem anda ao vencer precisa já estar na casa nova quando elas somam casas. */
  onWin?: () => void;
}

function duel(ctx: Ctx, d: DuelSpec) {
  const boost = d.trigger ? triggerReaction(ctx, d.def, d.trigger) : null;
  const a = buildSide(ctx.s, d.atk, d.atkAttr, { situational: true, extra: d.atkExtra, tag: d.atkTag });
  const b = buildSide(ctx.s, d.def, d.defAttr, { extra: boost?.mods, adv: boost?.adv, tag: d.defTag });
  if (a.foeAdv) b.side.adv = b.side.adv === 1 ? 0 : -1;
  if (b.foeAdv) a.side.adv = a.side.adv === 1 ? 0 : -1;
  const r = opposed(ctx.rng, a.side, b.side, ranked(ctx));
  a.consume();
  b.consume();
  const vs = r.def ? { who: d.def.id, label: d.def.name, die: r.def.die, total: r.def.total } : null;
  ctx.ev.push({ t: 'roll', roll: rollView(d.atk, d.label, a.side, r.atk.die, r.atk.total, vs, r.success, r.chance, ranked(ctx)) });
  if (r.success) d.onWin?.();
  passiveAfterRoll(ctx.s, d.atk, d.atkTag, r.success, d.def, say(ctx), mover(ctx));
  passiveAfterRoll(ctx.s, d.def, d.defTag, !r.success, d.atk, say(ctx), mover(ctx));
  reactionAfter(ctx, d.def, boost, !r.success, d.atk);
  return r;
}

// ---------- passe ----------

export function passDc(from: Cell, to: Cell, style: 'rasteiro' | 'alto' | 'espaco', extraFree = 0): number {
  return PASS.baseDc + Math.max(0, cheb(from, to) - PASS.freeDistance - extraFree) + (style === 'alto' ? PASS.altoExtraDc : 0);
}

/** Adversários que podem cortar a linha do passe, na ordem do caminho, com a penalidade de cada um. */
export function passInterceptors(s: MatchState, m: ModeConfig, passer: PlayerState, to: Cell): { p: PlayerState; penalty: number }[] {
  const path = line(passer.pos, to).slice(1, -1);
  const out: { p: PlayerState; penalty: number; order: number }[] = [];
  for (const o of opponents(s, passer)) {
    if (cannotReact(o)) continue;
    let best = Infinity, order = 0;
    path.forEach((c, i) => {
      const d = cheb(c, o.pos);
      if (d < best) { best = d; order = i; }
    });
    const armedNear = o.armed && getTechnique(o.armed)?.trigger === 'passe_perto';
    const reach = Math.max(1, rangeBonus(s, o, 'reacao'), armedNear ? 2 : 1);
    if (best === 0) out.push({ p: o, penalty: 0, order });
    else if (best <= reach) out.push({ p: o, penalty: m.adjacentInterceptPenalty, order });
  }
  return out.sort((a, b) => a.order - b.order);
}

export function passMods(receiver: PlayerState | null): Mod[] {
  const mods: Mod[] = [];
  if (receiver && hasStatus(receiver, 'pedindo')) mods.push({ source: 'situacao', value: 1, label: 'Pediu a bola' });
  return mods;
}

/**
 * Passe/cruzamento: checagem do passador contra a dificuldade, depois cada interceptador tenta cortar
 * (d20 + Defesa contra o total do passe; empate = corta). Retorna quem ficou com a bola.
 */
function throwBall(ctx: Ctx, p: PlayerState, to: Cell, style: 'rasteiro' | 'alto' | 'espaco', label: string, receiver: PlayerState | null, tag: RollTag, extra: Mod[] = []): { ok: boolean; total: number; cutBy: PlayerState | null } {
  const s = ctx.s;
  const dc = passDc(p.pos, to, style, rangeBonus(s, p, 'passe'));
  const a = buildSide(s, p, 'passe', { situational: true, extra: [...extra, ...passMods(receiver)], tag, rctx: { to } });
  const bonus = bonusOf(ctx, a.side);
  // receptor com "primeira" (ou técnica que ignora a dificuldade): o passe não rola contra a dificuldade
  const autoOk = (receiver && hasSpecial(receiver, 'primeira') !== null) || ignores(s, p, 'dc_passe', { tag });
  // lido antes do consume(): a proteção vem no buff da técnica, que é gasto na rolagem do passe
  const noCut = style === 'alto' || ignores(s, p, 'interceptacao', { tag });
  let total: number;
  let crit = false;
  if (autoOk) {
    total = Math.max(dc, 10 + bonus);
    ctx.ev.push({ t: 'roll', roll: { who: p.id, label, attr: a.side.attr, die: { natural: 10, face: 10, crit: false, fumble: false, adv: 0 }, mods: capMods(a.side.mods, ranked(ctx)).parts, total, vs: { dc }, success: true, chance: 1 } });
  } else {
    const r = check(ctx.rng, bonus, dc, a.side.profile, a.side.adv, a.side.reroll ? () => { a.side.onReroll?.(); return true; } : undefined);
    ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, r.die, r.total, { dc }, r.success, r.chance, ranked(ctx)) });
    total = r.total;
    crit = r.die.crit;
    if (!r.success) {
      a.consume();
      p.stats.passes++;
      return { ok: false, total, cutBy: null };
    }
  }
  a.consume();
  p.stats.passes++;
  if (!noCut) {
    for (const i of passInterceptors(s, ctx.m, p, to)) {
      const boost = triggerReaction(ctx, i.p, 'passe_perto');
      const extraMods: Mod[] = i.penalty ? [{ source: 'situacao', value: i.penalty, label: 'Longe da linha' }] : [];
      const d = buildSide(s, i.p, 'defesa', { extra: [...extraMods, ...(boost?.mods ?? [])], adv: boost?.adv, tag: 'interceptacao', rctx: { to } });
      const c = check(ctx.rng, bonusOf(ctx, d.side), total, d.side.profile, d.side.adv);
      d.consume();
      ctx.ev.push({ t: 'roll', roll: rollView(i.p, 'Interceptação', d.side, c.die, c.total, { dc: total }, c.success, c.chance, ranked(ctx)) });
      reactionAfter(ctx, i.p, boost, c.success, p);
      if (c.success) {
        i.p.stats.interceptions++;
        gainFlow(ctx, i.p, FLOW.desarme);
        return { ok: false, total, cutBy: i.p };
      }
    }
  }
  if (crit && receiver) addStatus(receiver, 'embalado');
  gainFlow(ctx, p, crit ? FLOW.critico : FLOW.acerto);
  p.stats.passesOk++;
  return { ok: true, total, cutBy: null };
}

function strayCell(ctx: Ctx, target: Cell): Cell {
  const around: Cell[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const c = { x: target.x + dx, y: target.y + dy };
      if ((dx || dy) && inBounds(c, ctx.m)) around.push(c);
    }
  return around[Math.floor(ctx.rng() * around.length)] ?? target;
}

function notePass(ctx: Ctx, from: PlayerState, to: PlayerState): void {
  const lp = ctx.s.lastPass;
  // tabela: recebeu de volta de quem ele mesmo tinha passado
  if (lp && lp.from === to.id && lp.to === from.id) addStatus(to, 'tabela');
  ctx.s.lastPass = { from: from.id, to: to.id, turn: ctx.s.turn };
  // "primeira": quem domina de primeira ganha força no próximo chute
  if (hasSpecial(to, 'primeira') !== null) to.buffs.push({ roll: 'chute', value: 2, adv: 0, uses: 1, turns: 2, label: 'De primeira' });
}

export function doPass(ctx: Ctx, p: PlayerState, style: 'rasteiro' | 'alto' | 'espaco', targetId: string | undefined, cell: Cell | undefined, extra: Mod[] = []): string {
  const receiver = targetId ? getPlayer(ctx.s, targetId) : null;
  const to = receiver ? { ...receiver.pos } : { ...cell! };
  const label = style === 'alto' ? 'Passe alto' : style === 'espaco' ? 'Passe no espaço' : 'Passe';
  if (hasStatus(p, 'reposicao')) {
    extra = [...extra, { source: 'habilidade', value: SHOT.keeperCritReposicao, label: 'Reposição rápida' }];
    removeStatus(p, 'reposicao');
  }
  const res = throwBall(ctx, p, to, style, label, receiver, 'passe', extra);
  if (res.cutBy) {
    ctx.ok = false;
    ctx.ev.push({ t: 'ball', from: p.pos, to: res.cutBy.pos, arc: 0.3, kind: 'passe' });
    giveBall(ctx, res.cutBy, res.cutBy.pos);
    ctx.ev.push({ t: 'text', text: `${res.cutBy.name} corta o passe!`, tone: 'bad' });
    return `${p.name}: passe cortado por ${res.cutBy.name}`;
  }
  if (!res.ok) {
    ctx.ok = false;
    const land = strayCell(ctx, to);
    ctx.ev.push({ t: 'ball', from: p.pos, to: land, arc: style === 'alto' ? 1.6 : 0.3, kind: 'passe' });
    dropBall(ctx, land);
    const who = ctx.s.ball.holder ? getPlayer(ctx.s, ctx.s.ball.holder) : null;
    ctx.ev.push({ t: 'text', text: who ? `Passe torto, ${who.name} fica com ela` : 'Passe torto, bola solta!', tone: 'bad' });
    return `${p.name}: passe torto`;
  }
  ctx.ok = true;
  ctx.ev.push({ t: 'ball', from: p.pos, to, arc: style === 'alto' ? 1.6 : 0.3, kind: 'passe' });
  if (style === 'espaco') {
    dropBall(ctx, to);
    const got = ctx.s.ball.holder ? getPlayer(ctx.s, ctx.s.ball.holder) : null;
    if (got && got.team === p.team) notePass(ctx, p, got);
    else if (!got) ctx.s.lastPass = { from: p.id, to: SPACE, turn: ctx.s.turn };
    ctx.ev.push({ t: 'text', text: 'Bola lançada no espaço', tone: 'info' });
    return `${p.name}: passe no espaço`;
  }
  if (style === 'alto') return aerialContest(ctx, p, to, false);
  giveBall(ctx, receiver, to);
  if (receiver) notePass(ctx, p, receiver);
  passiveAfterRoll(ctx.s, p, 'passe', true, receiver, say(ctx), mover(ctx));
  ctx.ev.push({ t: 'text', text: `Passe certo pra ${receiver!.name}`, tone: 'good' });
  return `${p.name} → ${receiver!.name}`;
}

// ---------- disputa aérea ----------

/**
 * Todos a até 1 casa do destino disputam (d20 + Físico; goleiro na própria área usa o maior entre Físico e Reflexo).
 * Empate favorece quem defende. Atacante que vence dentro da área adversária cabeceia (cruzamento).
 */
function aerialContest(ctx: Ctx, passer: PlayerState, cell: Cell, cross: boolean): string {
  const cands = ctx.s.players.filter((o) => o.id !== passer.id && !cannotReact(o) && cheb(o.pos, cell) <= 1 && (!o.keeper || inArea(cell, o.team, ctx.m)));
  if (!cands.length) {
    dropBall(ctx, cell);
    ctx.ev.push({ t: 'text', text: 'Ninguém chega, bola solta', tone: 'info' });
    return `${passer.name}: bola alta sem ninguém`;
  }
  let best: { p: PlayerState; total: number } | null = null;
  for (const c of cands) {
    const defending = c.team !== passer.team;
    const boost = defending && cross ? triggerReaction(ctx, c, 'cruzamento_area') : null;
    const attr = c.keeper ? Math.max(c.attrs.fisico, c.attrs.reflexo) : c.attrs.fisico;
    const b = buildSide(ctx.s, c, attr, { extra: boost?.mods, adv: boost?.adv, tag: 'aereo' });
    const die = rollDie(ctx.rng, b.side.profile, b.side.adv);
    const total = die.face + bonusOf(ctx, b.side);
    b.consume();
    ctx.ev.push({ t: 'roll', roll: rollView(c, 'Disputa aérea', b.side, die, total, null, false, 0, ranked(ctx)) });
    if (!best || total > best.total || (total === best.total && defending)) best = { p: c, total };
  }
  const w = best!.p;
  giveBall(ctx, w, w.pos);
  const attacking = w.team === passer.team;
  ctx.ok = attacking;
  if (attacking) {
    notePass(ctx, passer, w);
    gainFlow(ctx, w, FLOW.acerto);
    if (cross && inArea(w.pos, w.team === 'A' ? 'B' : 'A', ctx.m) && goalDistance(w.pos, w.team, ctx.m) <= ctx.m.shotMax) {
      ctx.ev.push({ t: 'text', text: `${w.name} sobe mais alto!`, tone: 'good' });
      const zone = ([0, 1, 2] as Zone[])[Math.floor(ctx.rng() * 3)];
      return doShot(ctx, w, zone, true);
    }
    ctx.ev.push({ t: 'text', text: `${w.name} domina no alto`, tone: 'good' });
    return `${passer.name} → ${w.name} (alto)`;
  }
  if (w.keeper) {
    ctx.ev.push({ t: 'text', text: `${w.name} sai do gol e segura!`, tone: 'bad' });
    w.stats.saves++;
    return `${w.name} segurou a bola alta`;
  }
  if (inArea(w.pos, w.team, ctx.m)) {
    const dir = attackDir(w.team);
    const far = clampCell({ x: w.pos.x + dir * (3 + Math.floor(ctx.rng() * 2)), y: w.pos.y + Math.floor(ctx.rng() * 5) - 2 }, ctx.m);
    ctx.ev.push({ t: 'ball', from: w.pos, to: far, arc: 1.2, kind: 'afastar' });
    ctx.ev.push({ t: 'text', text: `${w.name} afasta de cabeça`, tone: 'bad' });
    dropBall(ctx, far);
    return `${w.name} afastou`;
  }
  ctx.ev.push({ t: 'text', text: `${w.name} ganha pelo alto`, tone: 'bad' });
  return `${w.name} ganhou a bola alta`;
}

export function doCross(ctx: Ctx, p: PlayerState, style: 'rasteiro' | 'alto', cell: Cell, extra: Mod[] = []): string {
  const res = throwBall(ctx, p, cell, style === 'alto' ? 'alto' : 'rasteiro', 'Cruzamento', null, 'cruzamento', extra);
  if (res.cutBy) {
    ctx.ok = false;
    ctx.ev.push({ t: 'ball', from: p.pos, to: res.cutBy.pos, arc: 0.3, kind: 'cruzamento' });
    giveBall(ctx, res.cutBy, res.cutBy.pos);
    ctx.ev.push({ t: 'text', text: `${res.cutBy.name} corta o cruzamento`, tone: 'bad' });
    return `${p.name}: cruzamento cortado`;
  }
  const land = res.ok ? cell : strayCell(ctx, cell);
  ctx.ev.push({ t: 'ball', from: p.pos, to: land, arc: style === 'alto' ? 1.8 : 0.3, kind: 'cruzamento' });
  if (!res.ok) {
    ctx.ok = false;
    dropBall(ctx, land);
    ctx.ev.push({ t: 'text', text: 'Cruzamento errado', tone: 'bad' });
    return `${p.name}: cruzamento errado`;
  }
  return aerialContest(ctx, p, land, true);
}

// ---------- chute ----------

export function keeperOf(s: MatchState, defending: Team): PlayerState | undefined {
  return s.players.find((x) => x.keeper && x.team === defending);
}

export function shotBlockers(s: MatchState, p: PlayerState, target: Cell): PlayerState[] {
  if (ignores(s, p, 'bloqueio', { tag: 'chute' })) return [];
  const path = line(p.pos, target).slice(1, -1);
  return opponents(s, p).filter((o) => !o.keeper && !cannotReact(o) && path.some((c) => eq(c, o.pos)));
}

/** Zona escolhida pelo goleiro: palpite do humano ou leitura da IA. */
export function keeperZone(ctx: Ctx, keeper: PlayerState, shooter: PlayerState, aimed: Zone): Zone {
  if (keeper.keeperGuess !== null) {
    const z = keeper.keeperGuess as Zone;
    keeper.keeperGuess = null;
    return z;
  }
  const read = Math.max(0.2, Math.min(0.5, 0.33 + (keeper.attrs.reflexo - shooter.attrs.finalizacao) * 0.02));
  if (ctx.rng() < read) return aimed;
  const others = ([0, 1, 2, 3, 4, 5] as Zone[]).filter((z) => z !== aimed);
  return others[Math.floor(ctx.rng() * others.length)];
}

export function zoneModifier(aimed: Zone, guessed: Zone, opposite: number = SHOT.keeperOppositeZone): number {
  if (aimed === guessed) return SHOT.keeperRightZone;
  const a = zoneCol(aimed), g = zoneCol(guessed);
  if ((a === 0 && g === 2) || (a === 2 && g === 0)) return opposite;
  return 0;
}

/** Ataque base do chute (sem modificadores): atributo − distância − canto. */
export function shotBase(m: ModeConfig, p: PlayerState, zone: Zone, header: boolean, s?: MatchState): number {
  const attr = header ? Math.floor((p.attrs.finalizacao + p.attrs.fisico) / 2) : p.attrs.finalizacao;
  const dist = goalDistance(p.pos, p.team, m);
  const noDist = s ? ignores(s, p, 'distancia_chute', { tag: header ? 'cabecada' : 'chute', zone }) : false;
  const noCorner = s ? ignores(s, p, 'canto', { tag: header ? 'cabecada' : 'chute', zone }) : false;
  const corner = zoneCol(zone) !== 1 && !noCorner ? SHOT.cornerPenalty : 0;
  const far = Math.max(0, dist - SHOT.freeDistance) + Math.max(0, dist - SHOT.longDistance) * SHOT.longPenalty;
  return attr - (noDist ? 0 : far) + corner;
}

export function doShot(ctx: Ctx, p: PlayerState, zone: Zone, header = false, extra: Mod[] = []): string {
  const s = ctx.s, m = ctx.m;
  const tag: RollTag = header ? 'cabecada' : 'chute';
  const defending: Team = p.team === 'A' ? 'B' : 'A';
  const keeper = keeperOf(s, defending);
  const target = { x: attackGoalX(p.team, m), y: zoneGoalRow(zone, p.team, m) };
  const markAdv: Adv = markedCellBonus(s, p) ? 1 : 0;
  const noZone = ignores(s, p, 'zona_goleiro', { tag, zone });
  const blockers = shotBlockers(s, p, target);
  const a = buildSide(s, p, shotBase(m, p, zone, header, s), { situational: true, extra, tag, rctx: { zone }, adv: markAdv });
  let die = rollDie(ctx.rng, a.side.profile, a.side.adv);
  if (die.fumble && a.side.reroll) {
    a.side.onReroll?.();
    die = rollDie(ctx.rng, a.side.profile, a.side.adv);
  }
  const total = die.face + bonusOf(ctx, a.side);
  a.consume();
  p.stats.shots++;
  const label = header ? 'Cabeçada' : 'Chute';
  const net = { x: attackGoalX(p.team, m) + attackDir(p.team) * 0.9, y: target.y };

  if (die.fumble) {
    ctx.ok = false;
    ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, die, total, null, false, 0, ranked(ctx)) });
    ctx.ev.push({ t: 'ball', from: p.pos, to: { x: net.x, y: target.y + (ctx.rng() < 0.5 ? -3 : 3) }, arc: 1.2, kind: 'chute' });
    ctx.ev.push({ t: 'text', text: 'Isolou! Tiro de meta.', tone: 'bad' });
    if (keeper) giveBall(ctx, keeper, keeper.pos);
    return `${p.name}: chute pra fora`;
  }

  // bloqueio de quem está na trajetória
  for (const b of blockers) {
    const d = buildSide(s, b, 'defesa', { tag: 'bloqueio' });
    const c = check(ctx.rng, bonusOf(ctx, d.side), total, d.side.profile, d.side.adv);
    d.consume();
    ctx.ev.push({ t: 'roll', roll: rollView(b, 'Bloqueio', d.side, c.die, c.total, { dc: total }, c.success, c.chance, ranked(ctx)) });
    if (c.success) {
      ctx.ok = false;
      ctx.ev.push({ t: 'ball', from: p.pos, to: b.pos, arc: 0.2, kind: 'chute' });
      dropBall(ctx, strayCell(ctx, b.pos));
      ctx.ev.push({ t: 'text', text: `${b.name} bloqueia o chute!`, tone: 'bad' });
      gainFlow(ctx, b, FLOW.defesa);
      return `${p.name}: chute bloqueado por ${b.name}`;
    }
  }

  let keeperCheck: ReturnType<typeof check> | null = null;
  let boost: ReactionBoost | null = null;
  if (keeper && !cannotReact(keeper)) {
    boost = triggerReaction(ctx, keeper, 'chute_contra');
    const guess = keeperZone(ctx, keeper, p, zone);
    const opposite = hasSpecial(keeper, 'zona_oposta') ?? SHOT.keeperOppositeZone;
    let zMod = header ? (zoneCol(guess) === zoneCol(zone) ? SHOT.keeperRightZone : zoneModifier(zone, guess, opposite)) : zoneModifier(zone, guess, opposite);
    if (die.crit && zMod > 0) zMod = 0; // crítico: o goleiro não ganha o bônus de zona
    if (noZone) zMod = 0; // técnica: o goleiro não escolhe zona
    const kExtra: Mod[] = header ? [{ source: 'situacao', value: SHOT.headerKeeperBonus, label: 'Cabeçada' }] : [];
    if (boost) kExtra.push(...boost.mods);
    const k = buildSide(s, keeper, keeper.attrs.reflexo + SHOT.keeperBase + m.keeperBonus + zMod, { extra: kExtra, adv: boost?.adv, tag: 'defesa_gk', rctx: { zone } });
    if (a.foeAdv) k.side.adv = k.side.adv === 1 ? 0 : -1;
    keeperCheck = check(ctx.rng, bonusOf(ctx, k.side), total, k.side.profile, k.side.adv, k.side.reroll ? () => { k.side.onReroll?.(); return true; } : undefined);
    k.consume();
  }
  const scored = !keeperCheck?.success;
  ctx.ok = scored;
  const vs = keeperCheck && keeper ? { who: keeper.id, label: keeper.name, die: keeperCheck.die, total: keeperCheck.total } : null;
  ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, die, total, vs, scored, keeperCheck ? 1 - keeperCheck.chance : 1, ranked(ctx)) });
  passiveAfterRoll(s, p, tag, scored, keeper ?? null, say(ctx), mover(ctx));
  if (keeper) reactionAfter(ctx, keeper, boost, !scored, p);

  if (scored) {
    ctx.ev.push({ t: 'ball', from: p.pos, to: net, arc: header ? 0.4 : 0.8, kind: 'chute' });
    scoreGoal(ctx, p);
    return `GOL de ${p.name}`;
  }
  const k = keeper!;
  k.stats.saves++;
  gainFlow(ctx, k, FLOW.defesa);
  const margin = keeperCheck!.total - total;
  if (keeperCheck!.die.crit) {
    ctx.ev.push({ t: 'ball', from: p.pos, to: k.pos, arc: 0.6, kind: 'chute' });
    giveBall(ctx, k, k.pos);
    addStatus(k, 'reposicao');
    ctx.ev.push({ t: 'text', text: `${k.name} segura firme e já arma a reposição!`, tone: 'bad' });
  } else if (margin <= SHOT.parryMargin) {
    const loose = strayCell(ctx, k.pos);
    ctx.ev.push({ t: 'ball', from: p.pos, to: k.pos, arc: 0.6, kind: 'chute' });
    ctx.ev.push({ t: 'ball', from: k.pos, to: loose, arc: 0.4, kind: 'solta' });
    dropBall(ctx, loose);
    ctx.ev.push({ t: 'text', text: `${k.name} espalma!`, tone: 'bad' });
  } else {
    ctx.ev.push({ t: 'ball', from: p.pos, to: k.pos, arc: 0.6, kind: 'chute' });
    giveBall(ctx, k, k.pos);
    ctx.ev.push({ t: 'text', text: `${k.name} defende!`, tone: 'bad' });
  }
  return `${p.name}: chute defendido por ${k.name}`;
}

export function scoreGoal(ctx: Ctx, scorer: PlayerState): void {
  const s = ctx.s;
  s.score[scorer.team]++;
  scorer.stats.goals++;
  gainFlow(ctx, scorer, FLOW.gol);
  const lp = s.lastPass;
  const assist = lp && !lp.broken && lp.to === scorer.id && lp.from !== scorer.id ? getPlayer(s, lp.from) : null;
  if (assist && assist.team === scorer.team) {
    assist.stats.assists++;
    gainFlow(ctx, assist, FLOW.assistencia);
  }
  ctx.ev.push({ t: 'goal', team: scorer.team, scorer: scorer.id, assist: assist?.id ?? null });
  ctx.ev.push({ t: 'text', text: `GOOOL de ${scorer.name}!`, tone: 'goal' });
  ctx.goal = scorer.team;
}

/** Depois do gol: fim de jogo ou nova saída. */
export function afterGoal(ctx: Ctx): void {
  const s = ctx.s;
  const t = ctx.goal!;
  const firstTo = s.setup.firstTo;
  if (firstTo && s.score[t] >= firstTo) return;
  ctx.ev.push({ t: 'reset' });
  kickoff(s, t === 'A' ? 'B' : 'A');
}

// ---------- drible ----------

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

export const DRIBBLE_INFO: Record<DribbleType, { attr: AttrKey; base: number; label: string }> = {
  corte: { attr: 'drible', base: 1, label: 'Corte seco' },
  finta: { attr: 'drible', base: 0, label: 'Finta de corpo' },
  caneta: { attr: 'drible', base: -2, label: 'Caneta' },
  chapeu: { attr: 'drible', base: -3, label: 'Chapéu' },
  arrancada: { attr: 'velocidade', base: 0, label: 'Arrancada' },
  giro: { attr: 'fisico', base: 0, label: 'Giro de proteção' },
};

/**
 * Atributo que segura um drible: Defesa. O goleiro usa a média de Defesa e Reflexo (ou só a Defesa, se ela for maior)
 * mais DRIBBLE.keeperBase: com Defesa pura, driblar o goleiro rendia bem mais que chutar.
 */
export const dribbleGuard = (o: PlayerState): number =>
  o.keeper ? Math.max(o.attrs.defesa, Math.round((o.attrs.defesa + o.attrs.reflexo) / 2)) + DRIBBLE.keeperBase : o.attrs.defesa;

/** Casa onde o driblador termina (null = esse drible não cabe aqui). */
export function dribbleDest(s: MatchState, m: ModeConfig, p: PlayerState, o: PlayerState, type: DribbleType): Cell | null {
  if (cheb(p.pos, o.pos) !== 1) return null;
  const d = { x: sign(o.pos.x - p.pos.x), y: sign(o.pos.y - p.pos.y) };
  const beyond = { x: o.pos.x + d.x, y: o.pos.y + d.y };
  const free = (c: Cell) => isFree(s, c, m);
  switch (type) {
    case 'giro':
      return { ...p.pos };
    case 'corte': {
      const opts = [{ x: p.pos.x, y: p.pos.y - 1 }, { x: p.pos.x, y: p.pos.y + 1 }].filter(free);
      opts.sort((a, b) => cheb(b, o.pos) - cheb(a, o.pos));
      return opts[0] ?? null;
    }
    case 'caneta':
      return free(beyond) ? beyond : null;
    case 'chapeu': {
      const two = { x: o.pos.x + 2 * d.x, y: o.pos.y + 2 * d.y };
      return free(two) ? two : free(beyond) ? beyond : null;
    }
    case 'arrancada': {
      if (!free(beyond)) return null;
      let c = beyond;
      const dir = attackDir(p.team);
      for (let i = 0; i < 2; i++) {
        const n = { x: c.x + dir, y: c.y };
        if (!free(n)) break;
        c = n;
      }
      return c;
    }
    case 'finta': {
      if (free(beyond)) return beyond;
      const dir = attackDir(p.team);
      const alts: Cell[] = [];
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++) {
          const c = { x: o.pos.x + dx, y: o.pos.y + dy };
          if (cheb(c, p.pos) === 2 && free(c)) alts.push(c);
        }
      alts.sort((a, b) => (b.x - a.x) * dir);
      return alts[0] ?? null;
    }
  }
}

export function doDribble(ctx: Ctx, p: PlayerState, type: DribbleType, targetId: string, extra: Mod[] = []): string {
  const o = getPlayer(ctx.s, targetId);
  const info = DRIBBLE_INFO[type];
  const dest = dribbleDest(ctx.s, ctx.m, p, o, type)!;
  const r = duel(ctx, { label: info.label, atk: p, atkAttr: p.attrs[info.attr] + info.base, atkTag: 'drible', def: o, defAttr: dribbleGuard(o), defTag: 'desarme', trigger: 'drible_contra', atkExtra: extra,
    onWin: () => { if (!eq(dest, p.pos) && isFree(ctx.s, dest, ctx.m)) moveTo(ctx, p, dest); } });
  p.stats.dribbles++;
  ctx.ok = r.success;
  if (r.success) {
    p.stats.dribblesOk++;
    p.flags.ritmo = Math.min(9, (p.flags.ritmo ?? 0) + 1);
    const crit = r.atk.die.crit;
    if (type === 'corte') addStatus(o, 'desequilibrado');
    if (type === 'finta') addStatus(o, 'fora_posicao');
    if (type === 'caneta' || crit) knockDown(ctx, o);
    if (type === 'chapeu') { addStatus(o, 'humilhado', 1); gainFlow(ctx, p, FLOW.chapeu); }
    if (type === 'giro') addStatus(p, 'embalado');
    // quem foi driblado fica para trás: parado, sem desarmar nem reagir, até o driblador jogar de novo
    else beat(ctx.s, o, p.id);
    for (const st of o.statuses) ctx.ev.push({ t: 'status', id: o.id, status: st.id, on: true });
    gainFlow(ctx, p, crit ? FLOW.critico : FLOW.acerto);
    ctx.ev.push({ t: 'text', text: type === 'giro' ? `${p.name} gira e protege` : `${info.label}! ${p.name} passa por ${o.name}`, tone: 'good' });
    // passou pelo goleiro: empurra para o gol vazio na mesma jogada (o goleiro batido não reage; quem estiver na
    // linha ainda pode bloquear)
    if (o.keeper && type !== 'giro' && goalDistance(p.pos, p.team, ctx.m) <= ctx.m.shotMax) {
      ctx.ev.push({ t: 'text', text: `${p.name} só empurra pro gol vazio!`, tone: 'good' });
      return doShot(ctx, p, 1, false, [{ source: 'situacao', value: 5, label: 'Gol vazio' }]);
    }
    return `${p.name}: ${info.label.toLowerCase()} em ${o.name}`;
  }
  p.flags.ritmo = 0;
  if (type === 'giro') {
    ctx.ev.push({ t: 'text', text: `${p.name} não consegue girar`, tone: 'bad' });
    return `${p.name}: giro travado`;
  }
  giveBall(ctx, o, o.pos);
  gainFlow(ctx, o, FLOW.desarme);
  // perdeu a bola no drible: fica parado até quem desarmou jogar de novo
  beat(ctx.s, p, o.id);
  ctx.ev.push({ t: 'status', id: p.id, status: 'batido', on: true });
  if (type === 'caneta') addStatus(p, 'desequilibrado');
  ctx.ev.push({ t: 'text', text: `${o.name} desarma ${p.name}`, tone: 'bad' });
  return `${p.name}: perdeu a bola pra ${o.name}`;
}

// ---------- desarme ----------

/** Chance de um desarme errado daqui virar pênalti (0 fora da própria área). */
export const foulRisk = (s: MatchState, p: PlayerState, slide = false): number => (inArea(p.pos, p.team, modeOf(s)) ? (slide ? FOUL.slide : FOUL.tackle) : 0);

export function doTackle(ctx: Ctx, p: PlayerState, targetId: string, extra: Mod[] = [], slide = false): string {
  const o = getPlayer(ctx.s, targetId);
  const protecting = hasStatus(o, 'protegendo');
  const r = duel(ctx, { label: slide ? 'Carrinho' : 'Desarme', atk: p, atkAttr: 'defesa', atkTag: 'desarme', def: o, defAttr: protecting ? o.attrs.fisico + 3 : 'drible', defTag: 'protecao', trigger: 'desarme_contra', atkExtra: extra });
  p.stats.tackles++;
  const risk = foulRisk(ctx.s, p, slide);
  ctx.ok = r.success;
  if (r.success) {
    p.stats.tacklesOk++;
    gainFlow(ctx, p, r.atk.die.crit ? FLOW.critico : FLOW.desarme);
    giveBall(ctx, p, p.pos);
    o.flags.ritmo = 0;
    // quem perdeu a bola não pode tentar o desarme de volta logo em seguida
    beat(ctx.s, o, p.id);
    ctx.ev.push({ t: 'status', id: o.id, status: 'batido', on: true });
    if (r.atk.die.crit) {
      const step = { x: p.pos.x + attackDir(p.team), y: p.pos.y };
      if (isFree(ctx.s, step, ctx.m)) moveTo(ctx, p, step);
    }
    ctx.ev.push({ t: 'text', text: `${p.name} rouba a bola de ${o.name}!`, tone: 'good' });
    return `${p.name} desarmou ${o.name}`;
  }
  if (slide) knockDown(ctx, p);
  else addStatus(p, 'desequilibrado');
  // desarme errado dentro da própria área pode derrubar o atacante: o turno termina e o pênalti é marcado
  if (risk && ctx.s.ball.holder === o.id && (r.atk.die.fumble || ctx.rng() < risk)) {
    ctx.foul = o.id;
    ctx.ev.push({ t: 'text', text: `Falta de ${p.name} na área: PÊNALTI!`, tone: 'bad' });
    return `Pênalti: falta de ${p.name} em ${o.name}`;
  }
  // errou o bote: fica para trás até o portador jogar (não tenta de novo antes de ele agir)
  if (!slide) {
    beat(ctx.s, p, o.id);
    ctx.ev.push({ t: 'status', id: p.id, status: 'batido', on: true });
  }
  ctx.ev.push({ t: 'text', text: `${o.name} escapa do desarme`, tone: 'bad' });
  return `${p.name}: errou o desarme`;
}

export function holderOf(s: MatchState): PlayerState | null {
  return s.ball.holder ? getPlayer(s, s.ball.holder) : null;
}

export { modeOf, nearestGoalCell };
