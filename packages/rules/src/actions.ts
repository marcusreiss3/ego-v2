// Resolução das ações (docs/PLANO.md 3.3–3.8).

import { FLOW, PASS, SHOT, type AttrKey, type ModeConfig } from '@ego/content';
import { check, opposed, rollDie, capMods, type Mod, type Side } from './dice';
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
import { addStatus, cannotReact, hasStatus, kickoff, modeOf, removeStatus } from './state';
import type { Cell, DribbleType, MatchEvent, MatchState, PlayerState, RollView, Team, Zone } from './types';

export interface Ctx {
  s: MatchState;
  m: ModeConfig;
  rng: Rng;
  ev: MatchEvent[];
  /** Gol marcado neste turno (encerra a resolução). */
  goal: Team | null;
}

// ---------- utilidades ----------

export function gainFlow(ctx: Ctx, p: PlayerState, amount: number): void {
  p.fluxo = Math.min(FLOW.max, p.fluxo + Math.round(amount * ctx.m.flowGain));
}

export function giveBall(ctx: Ctx, to: PlayerState | null, pos: Cell): void {
  ctx.s.ball = { holder: to?.id ?? null, pos: { ...pos } };
  if (to) ctx.s.lastTouch = to.id;
  ctx.ev.push({ t: 'give', id: to?.id ?? null, pos: { ...pos } });
}

/** Bola cai numa casa: se tiver alguém lá, ele fica com ela. */
export function dropBall(ctx: Ctx, cell: Cell): void {
  const c = clampCell(cell, ctx.m);
  const who = playerAt(ctx.s, c) ?? null;
  giveBall(ctx, who && !hasStatus(who, 'caido') ? who : null, c);
}

function rollView(who: PlayerState, label: string, side: Side, die: RollView['die'], total: number, vs: RollView['vs'], success: boolean, chance: number, ranked: boolean): RollView {
  return { who: who.id, label, attr: side.attr, die, mods: capMods(side.mods, ranked).parts, total, vs, success, chance };
}

const ranked = (ctx: Ctx) => ctx.s.setup.ranked;

/** Disputa simples entre dois jogadores; registra o evento de rolagem. */
function duel(ctx: Ctx, label: string, atk: PlayerState, atkAttr: AttrKey | number, def: PlayerState, defAttr: AttrKey | number, atkExtra: Mod[] = [], defExtra: Mod[] = []) {
  const a = buildSide(ctx.s, atk, atkAttr, { situational: true, extra: atkExtra });
  const d = buildSide(ctx.s, def, defAttr, { extra: defExtra });
  const r = opposed(ctx.rng, a.side, d.side, ranked(ctx));
  a.consume();
  d.consume();
  const vs = r.def ? { who: def.id, label: def.name, die: r.def.die, total: r.def.total } : null;
  ctx.ev.push({ t: 'roll', roll: rollView(atk, label, a.side, r.atk.die, r.atk.total, vs, r.success, r.chance, ranked(ctx)) });
  return r;
}

// ---------- passe ----------

export function passDc(from: Cell, to: Cell, style: 'rasteiro' | 'alto' | 'espaco'): number {
  return PASS.baseDc + Math.max(0, cheb(from, to) - PASS.freeDistance) + (style === 'alto' ? PASS.altoExtraDc : 0);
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
    if (best === 0) out.push({ p: o, penalty: 0, order });
    else if (best === 1) out.push({ p: o, penalty: m.adjacentInterceptPenalty, order });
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
function throwBall(ctx: Ctx, p: PlayerState, to: Cell, style: 'rasteiro' | 'alto' | 'espaco', label: string, receiver: PlayerState | null, extra: Mod[] = []): { ok: boolean; total: number; cutBy: PlayerState | null } {
  const dc = passDc(p.pos, to, style);
  const a = buildSide(ctx.s, p, 'passe', { situational: true, extra: [...extra, ...passMods(receiver)] });
  const bonus = a.side.attr + capMods(a.side.mods, ranked(ctx)).total;
  const r = check(ctx.rng, bonus, dc, a.side.profile, a.side.adv);
  a.consume();
  ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, r.die, r.total, { dc }, r.success, r.chance, ranked(ctx)) });
  p.stats.passes++;
  if (!r.success) return { ok: false, total: r.total, cutBy: null };
  if (style !== 'alto') {
    for (const i of passInterceptors(ctx.s, ctx.m, p, to)) {
      const d = buildSide(ctx.s, i.p, 'defesa', { extra: i.penalty ? [{ source: 'situacao', value: i.penalty, label: 'Longe da linha' }] : [] });
      const dBonus = d.side.attr + capMods(d.side.mods, ranked(ctx)).total;
      const c = check(ctx.rng, dBonus, r.total, d.side.profile, d.side.adv);
      d.consume();
      ctx.ev.push({ t: 'roll', roll: rollView(i.p, 'Interceptação', d.side, c.die, c.total, { dc: r.total }, c.success, c.chance, ranked(ctx)) });
      if (c.success) {
        i.p.stats.interceptions++;
        gainFlow(ctx, i.p, FLOW.desarme);
        return { ok: false, total: r.total, cutBy: i.p };
      }
    }
  }
  if (r.die.crit && receiver) addStatus(receiver, 'embalado');
  gainFlow(ctx, p, r.die.crit ? FLOW.critico : FLOW.acerto);
  p.stats.passesOk++;
  return { ok: true, total: r.total, cutBy: null };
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
}

export function doPass(ctx: Ctx, p: PlayerState, style: 'rasteiro' | 'alto' | 'espaco', targetId: string | undefined, cell: Cell | undefined, extra: Mod[] = []): string {
  const receiver = targetId ? getPlayer(ctx.s, targetId) : null;
  const to = receiver ? { ...receiver.pos } : { ...cell! };
  const label = style === 'alto' ? 'Passe alto' : style === 'espaco' ? 'Passe no espaço' : 'Passe';
  if (hasStatus(p, 'reposicao')) {
    extra = [...extra, { source: 'habilidade', value: SHOT.keeperCritReposicao, label: 'Reposição rápida' }];
    removeStatus(p, 'reposicao');
  }
  const res = throwBall(ctx, p, to, style, label, receiver, extra);
  if (res.cutBy) {
    ctx.ev.push({ t: 'ball', from: p.pos, to: res.cutBy.pos, arc: 0.3, kind: 'passe' });
    giveBall(ctx, res.cutBy, res.cutBy.pos);
    ctx.ev.push({ t: 'text', text: `${res.cutBy.name} corta o passe!`, tone: 'bad' });
    return `${p.name}: passe cortado por ${res.cutBy.name}`;
  }
  if (!res.ok) {
    const land = strayCell(ctx, to);
    ctx.ev.push({ t: 'ball', from: p.pos, to: land, arc: style === 'alto' ? 1.6 : 0.3, kind: 'passe' });
    dropBall(ctx, land);
    const who = ctx.s.ball.holder ? getPlayer(ctx.s, ctx.s.ball.holder) : null;
    ctx.ev.push({ t: 'text', text: who ? `Passe torto, ${who.name} fica com ela` : 'Passe torto, bola solta!', tone: 'bad' });
    return `${p.name}: passe torto`;
  }
  ctx.ev.push({ t: 'ball', from: p.pos, to, arc: style === 'alto' ? 1.6 : 0.3, kind: 'passe' });
  if (style === 'espaco') {
    dropBall(ctx, to);
    ctx.ev.push({ t: 'text', text: 'Bola lançada no espaço', tone: 'info' });
    return `${p.name}: passe no espaço`;
  }
  if (style === 'alto') return aerialContest(ctx, p, to, receiver, false);
  giveBall(ctx, receiver, to);
  if (receiver) notePass(ctx, p, receiver);
  ctx.ev.push({ t: 'text', text: `Passe certo pra ${receiver!.name}`, tone: 'good' });
  return `${p.name} → ${receiver!.name}`;
}

// ---------- disputa aérea / dividida ----------

/**
 * Todos a até 1 casa do destino disputam (d20 + Físico; goleiro na própria área usa o maior entre Físico e Reflexo).
 * Empate favorece quem defende. Atacante que vence dentro da área adversária cabeceia (cruzamento).
 */
function aerialContest(ctx: Ctx, passer: PlayerState, cell: Cell, intended: PlayerState | null, cross: boolean): string {
  const cands = ctx.s.players.filter((o) => o.id !== passer.id && !cannotReact(o) && cheb(o.pos, cell) <= 1 && (!o.keeper || inArea(cell, o.team, ctx.m)));
  if (!cands.length) {
    dropBall(ctx, cell);
    ctx.ev.push({ t: 'text', text: 'Ninguém chega, bola solta', tone: 'info' });
    return `${passer.name}: bola alta sem ninguém`;
  }
  let best: { p: PlayerState; total: number } | null = null;
  for (const c of cands) {
    const attr = c.keeper ? Math.max(c.attrs.fisico, c.attrs.reflexo) : c.attrs.fisico;
    const b = buildSide(ctx.s, c, attr, {});
    const die = rollDie(ctx.rng, b.side.profile, b.side.adv);
    const total = die.face + b.side.attr + capMods(b.side.mods, ranked(ctx)).total;
    b.consume();
    ctx.ev.push({ t: 'roll', roll: rollView(c, 'Disputa aérea', b.side, die, total, null, false, 0, ranked(ctx)) });
    const defending = c.team !== passer.team;
    if (!best || total > best.total || (total === best.total && defending)) best = { p: c, total };
  }
  const w = best!.p;
  giveBall(ctx, w, w.pos);
  const attacking = w.team === passer.team;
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
  // defesa ganhou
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
  void intended;
  return `${w.name} ganhou a bola alta`;
}

export function doCross(ctx: Ctx, p: PlayerState, style: 'rasteiro' | 'alto', cell: Cell, extra: Mod[] = []): string {
  const res = throwBall(ctx, p, cell, style === 'alto' ? 'alto' : 'rasteiro', 'Cruzamento', null, extra);
  if (res.cutBy) {
    ctx.ev.push({ t: 'ball', from: p.pos, to: res.cutBy.pos, arc: 0.3, kind: 'cruzamento' });
    giveBall(ctx, res.cutBy, res.cutBy.pos);
    ctx.ev.push({ t: 'text', text: `${res.cutBy.name} corta o cruzamento`, tone: 'bad' });
    return `${p.name}: cruzamento cortado`;
  }
  const land = res.ok ? cell : strayCell(ctx, cell);
  ctx.ev.push({ t: 'ball', from: p.pos, to: land, arc: style === 'alto' ? 1.8 : 0.3, kind: 'cruzamento' });
  if (!res.ok) {
    dropBall(ctx, land);
    ctx.ev.push({ t: 'text', text: 'Cruzamento errado', tone: 'bad' });
    return `${p.name}: cruzamento errado`;
  }
  return aerialContest(ctx, p, land, null, true);
}

// ---------- chute ----------

export function keeperOf(s: MatchState, defending: Team): PlayerState | undefined {
  return s.players.find((x) => x.keeper && x.team === defending);
}

export function shotBlockers(s: MatchState, p: PlayerState, target: Cell): PlayerState[] {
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

export function zoneModifier(aimed: Zone, guessed: Zone): number {
  if (aimed === guessed) return SHOT.keeperRightZone;
  const a = zoneCol(aimed), g = zoneCol(guessed);
  if ((a === 0 && g === 2) || (a === 2 && g === 0)) return SHOT.keeperOppositeZone;
  return 0;
}

/** Ataque base do chute (sem modificadores): atributo − distância − canto. */
export function shotBase(m: ModeConfig, p: PlayerState, zone: Zone, header: boolean): number {
  const attr = header ? Math.floor((p.attrs.finalizacao + p.attrs.fisico) / 2) : p.attrs.finalizacao;
  const dist = goalDistance(p.pos, p.team, m);
  const corner = zoneCol(zone) !== 1 ? SHOT.cornerPenalty : 0;
  return attr - Math.max(0, dist - SHOT.freeDistance) + corner;
}

export function doShot(ctx: Ctx, p: PlayerState, zone: Zone, header = false, extra: Mod[] = []): string {
  const s = ctx.s, m = ctx.m;
  const defending: Team = p.team === 'A' ? 'B' : 'A';
  const keeper = keeperOf(s, defending);
  const target = { x: attackGoalX(p.team, m), y: zoneGoalRow(zone, p.team, m) };
  const a = buildSide(s, p, shotBase(m, p, zone, header), { situational: true, extra });
  const die = rollDie(ctx.rng, a.side.profile, a.side.adv);
  const total = die.face + a.side.attr + capMods(a.side.mods, ranked(ctx)).total;
  a.consume();
  p.stats.shots++;
  const label = header ? 'Cabeçada' : 'Chute';
  const net = { x: attackGoalX(p.team, m) + attackDir(p.team) * 0.9, y: target.y };

  if (die.fumble) {
    ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, die, total, null, false, 0, ranked(ctx)) });
    ctx.ev.push({ t: 'ball', from: p.pos, to: { x: net.x, y: target.y + (ctx.rng() < 0.5 ? -3 : 3) }, arc: 1.2, kind: 'chute' });
    ctx.ev.push({ t: 'text', text: 'Isolou! Tiro de meta.', tone: 'bad' });
    if (keeper) giveBall(ctx, keeper, keeper.pos);
    return `${p.name}: chute pra fora`;
  }

  // bloqueio de quem está na trajetória
  for (const b of shotBlockers(s, p, target)) {
    const d = buildSide(s, b, 'defesa', {});
    const c = check(ctx.rng, d.side.attr + capMods(d.side.mods, ranked(ctx)).total, total, d.side.profile, d.side.adv);
    d.consume();
    ctx.ev.push({ t: 'roll', roll: rollView(b, 'Bloqueio', d.side, c.die, c.total, { dc: total }, c.success, c.chance, ranked(ctx)) });
    if (c.success) {
      ctx.ev.push({ t: 'ball', from: p.pos, to: b.pos, arc: 0.2, kind: 'chute' });
      dropBall(ctx, strayCell(ctx, b.pos));
      ctx.ev.push({ t: 'text', text: `${b.name} bloqueia o chute!`, tone: 'bad' });
      gainFlow(ctx, b, FLOW.defesa);
      return `${p.name}: chute bloqueado por ${b.name}`;
    }
  }

  let keeperCheck: ReturnType<typeof check> | null = null;
  let kSide: Side | null = null;
  if (keeper && !cannotReact(keeper)) {
    const guess = keeperZone(ctx, keeper, p, zone);
    let zMod = header ? (zoneCol(guess) === zoneCol(zone) ? SHOT.keeperRightZone : zoneModifier(zone, guess)) : zoneModifier(zone, guess);
    if (die.crit && zMod > 0) zMod = 0; // crítico: o goleiro não ganha o bônus de zona
    const kExtra: Mod[] = header ? [{ source: 'situacao', value: SHOT.headerKeeperBonus, label: 'Cabeçada' }] : [];
    const k = buildSide(s, keeper, keeper.attrs.reflexo + zMod, { extra: kExtra });
    kSide = k.side;
    keeperCheck = check(ctx.rng, k.side.attr + capMods(k.side.mods, ranked(ctx)).total, total, k.side.profile, k.side.adv);
    k.consume();
  }
  const scored = !keeperCheck?.success;
  const vs = keeperCheck && keeper ? { who: keeper.id, label: keeper.name, die: keeperCheck.die, total: keeperCheck.total } : null;
  ctx.ev.push({ t: 'roll', roll: rollView(p, label, a.side, die, total, vs, scored, keeperCheck ? 1 - keeperCheck.chance : 1, ranked(ctx)) });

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
  void kSide;
  return `${p.name}: chute defendido por ${k.name}`;
}

function scoreGoal(ctx: Ctx, scorer: PlayerState): void {
  const s = ctx.s;
  s.score[scorer.team]++;
  scorer.stats.goals++;
  gainFlow(ctx, scorer, FLOW.gol);
  const lp = s.lastPass;
  const assist = lp && lp.to === scorer.id && s.turn - lp.turn <= 2 ? getPlayer(s, lp.from) : null;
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
  const r = duel(ctx, info.label, p, p.attrs[info.attr] + info.base, o, 'defesa', extra);
  p.stats.dribbles++;
  if (r.success) {
    p.stats.dribblesOk++;
    if (!eq(dest, p.pos)) {
      p.pos = { ...dest };
      ctx.s.ball.pos = { ...dest };
      ctx.ev.push({ t: 'move', id: p.id, path: [{ ...dest }], withBall: true });
    }
    const crit = r.atk.die.crit;
    if (type === 'corte') addStatus(o, 'desequilibrado');
    if (type === 'finta') addStatus(o, 'fora_posicao');
    if (type === 'caneta' || crit) addStatus(o, 'caido', 1);
    if (type === 'chapeu') { addStatus(o, 'humilhado', 1); gainFlow(ctx, p, FLOW.chapeu); }
    if (type === 'giro') addStatus(p, 'embalado');
    for (const st of o.statuses) ctx.ev.push({ t: 'status', id: o.id, status: st.id, on: true });
    gainFlow(ctx, p, crit ? FLOW.critico : FLOW.acerto);
    ctx.ev.push({ t: 'text', text: type === 'giro' ? `${p.name} gira e protege` : `${info.label}! ${p.name} passa por ${o.name}`, tone: 'good' });
    return `${p.name}: ${info.label.toLowerCase()} em ${o.name}`;
  }
  if (type === 'giro') {
    ctx.ev.push({ t: 'text', text: `${p.name} não consegue girar`, tone: 'bad' });
    return `${p.name}: giro travado`;
  }
  giveBall(ctx, o, o.pos);
  gainFlow(ctx, o, FLOW.desarme);
  if (type === 'caneta') addStatus(p, 'desequilibrado');
  ctx.ev.push({ t: 'text', text: `${o.name} desarma ${p.name}`, tone: 'bad' });
  return `${p.name}: perdeu a bola pra ${o.name}`;
}

// ---------- desarme ----------

export function doTackle(ctx: Ctx, p: PlayerState, targetId: string, extra: Mod[] = []): string {
  const o = getPlayer(ctx.s, targetId);
  const protecting = hasStatus(o, 'protegendo');
  const r = duel(ctx, 'Desarme', p, 'defesa', o, protecting ? o.attrs.fisico + 3 : 'drible', extra);
  p.stats.tackles++;
  if (r.success) {
    p.stats.tacklesOk++;
    gainFlow(ctx, p, r.atk.die.crit ? FLOW.critico : FLOW.desarme);
    giveBall(ctx, p, p.pos);
    if (r.atk.die.crit) {
      const step = { x: p.pos.x + attackDir(p.team), y: p.pos.y };
      if (isFree(ctx.s, step, ctx.m)) {
        p.pos = step;
        ctx.s.ball.pos = { ...step };
        ctx.ev.push({ t: 'move', id: p.id, path: [step], withBall: true });
      }
    }
    ctx.ev.push({ t: 'text', text: `${p.name} rouba a bola de ${o.name}!`, tone: 'good' });
    return `${p.name} desarmou ${o.name}`;
  }
  addStatus(p, 'desequilibrado');
  ctx.ev.push({ t: 'text', text: `${o.name} escapa do desarme`, tone: 'bad' });
  return `${p.name}: errou o desarme`;
}

export function holderOf(s: MatchState): PlayerState | null {
  return s.ball.holder ? getPlayer(s, s.ball.holder) : null;
}

export { modeOf, nearestGoalCell };
