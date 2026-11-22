// Regras do modo Activity: 5v5 em grid, UM jogador age por turno.
// Puro (sem DOM/Node): o servidor roda, o cliente usa os helpers pra mostrar chances e casas.

export type Team = 'A' | 'B';
export interface Cell { x: number; y: number }

export const FIELD = { w: 15, h: 9 } as const;
export const GOAL_ROWS = [3, 4, 5];
const MID_Y = 4;
export const MOVE_RANGE = 3;
export const CARRY_RANGE = 2;
export const SHOT_MAX_DIST = 7;
export const GOALS_TO_WIN = 3;
export const MAX_TURNS = 120;
export const HUMAN_TURN_MS = 30_000;

export interface Player {
  id: string;
  team: Team;
  keeper: boolean;
  number: number;
  name: string;
  botName: string;
  pos: Cell;
  /** Turnos que ainda vai perder (caído). */
  down: number;
  /** id do usuário do Discord que controla; null = bot. */
  human: string | null;
}

export interface Game {
  players: Player[];
  ball: { holder: string | null; pos: Cell };
  score: Record<Team, number>;
  /** Ações já jogadas. */
  turn: number;
  actor: string;
  nextTeam: Team;
  nextIdx: Record<Team, number>;
  /** Próximo turno do time é de foco (portador / quem pressiona)? */
  focusNext: Record<Team, boolean>;
  finished: boolean;
  winner: Team | 'draw' | null;
  /** Timestamp (ms) em que o turno humano expira; 0 = bot. */
  deadline: number;
}

export type Action =
  | { kind: 'mover'; to: Cell }
  | { kind: 'passar'; target: string }
  | { kind: 'chutar' }
  | { kind: 'driblar'; target: string }
  | { kind: 'desarmar' }
  | { kind: 'esperar' };

export type Tone = 'info' | 'good' | 'bad' | 'goal';

export type Step =
  | { s: 'move'; id: string; path: Cell[]; withBall: boolean }
  | { s: 'ball'; from: Cell; to: Cell; arc: number; dur: number }
  | { s: 'give'; id: string | null; pos: Cell }
  | { s: 'text'; text: string; tone: Tone }
  | { s: 'fall'; id: string }
  | { s: 'reset' };

export interface TurnEvent {
  actor: string;
  action: Action['kind'];
  steps: Step[];
  /** Resumo curto pro feed. */
  summary: string;
}

// ---------- grid ----------

export const cheb = (a: Cell, b: Cell) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const eq = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const inBounds = (c: Cell) => c.x >= 0 && c.y >= 0 && c.x < FIELD.w && c.y < FIELD.h;
export const attackDir = (t: Team) => (t === 'A' ? 1 : -1);
export const attackGoalX = (t: Team) => (t === 'A' ? FIELD.w - 1 : 0);
export const ownGoalX = (t: Team) => (t === 'A' ? 0 : FIELD.w - 1);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function line(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  let x0 = a.x, y0 = a.y;
  const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 64; g++) {
    out.push({ x: x0, y: y0 });
    if (x0 === b.x && y0 === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return out;
}

export const getP = (g: Game, id: string) => g.players.find((p) => p.id === id)!;
export const playerAt = (g: Game, c: Cell) => g.players.find((p) => eq(p.pos, c));
export const isFree = (g: Game, c: Cell) => inBounds(c) && !playerAt(g, c);
const opponents = (g: Game, p: Player) => g.players.filter((o) => o.team !== p.team);
const allies = (g: Game, p: Player) => g.players.filter((o) => o.team === p.team && o.id !== p.id);

export function isInArea(c: Cell, team: Team): boolean {
  const depth = team === 'A' ? c.x <= 1 : c.x >= FIELD.w - 2;
  return depth && c.y >= GOAL_ROWS[0] - 1 && c.y <= GOAL_ROWS[2] + 1;
}

// ---------- setup ----------

// Formação em coordenadas do time A (ataca pra direita). B é espelhado.
const FORMATION: { id: string; pos: Cell; kick?: Cell; number: number }[] = [
  { id: '1', pos: { x: 6, y: 4 }, kick: { x: 7, y: 4 }, number: 9 },
  { id: '2', pos: { x: 5, y: 1 }, number: 11 },
  { id: '3', pos: { x: 5, y: 7 }, number: 7 },
  { id: '4', pos: { x: 3, y: 4 }, number: 4 },
];
const BOT_NAMES: Record<Team, string[]> = {
  // ordem: atacante (1), ponta esq. (2), ponta dir. (3), zagueiro (4), goleiro
  A: ['Isagi', 'Bachira', 'Chigiri', 'Kunigami', 'Gagamaru'],
  B: ['Rin', 'Nagi', 'Reo', 'Barou', 'Aiku'],
};
const mirror = (c: Cell): Cell => ({ x: FIELD.w - 1 - c.x, y: c.y });

/** Ordem de prioridade pros humanos que entram. */
export const HUMAN_SLOTS = ['A1', 'B1', 'A2', 'B2', 'A3', 'B3', 'A4', 'B4'];

export function createGame(): Game {
  const players: Player[] = [];
  for (const team of ['A', 'B'] as Team[]) {
    FORMATION.forEach((f, i) => {
      const name = BOT_NAMES[team][i];
      players.push({ id: team + f.id, team, keeper: false, number: f.number, name, botName: name, pos: { x: 0, y: 0 }, down: 0, human: null });
    });
    const kname = BOT_NAMES[team][4];
    players.push({ id: team + 'G', team, keeper: true, number: 1, name: kname, botName: kname, pos: { x: 0, y: 0 }, down: 0, human: null });
  }
  const g: Game = {
    players,
    ball: { holder: null, pos: { x: 7, y: 4 } },
    score: { A: 0, B: 0 },
    turn: 0,
    actor: 'A1',
    nextTeam: 'A',
    nextIdx: { A: 0, B: 0 },
    focusNext: { A: true, B: true },
    finished: false,
    winner: null,
    deadline: 0,
  };
  kickoff(g, 'A');
  return g;
}

function kickoff(g: Game, team: Team) {
  for (const p of g.players) {
    p.down = 0;
    if (p.keeper) { p.pos = { x: ownGoalX(p.team), y: MID_Y }; continue; }
    const f = FORMATION.find((x) => p.id === p.team + x.id)!;
    const base = p.team === team && f.kick ? f.kick : f.pos;
    p.pos = p.team === 'A' ? { ...base } : mirror(base);
  }
  const holder = g.players.find((p) => p.id === team + '1')!;
  g.ball = { holder: holder.id, pos: { ...holder.pos } };
  g.nextTeam = team;
  g.nextIdx = { A: 1, B: 1 };
  g.focusNext = { A: true, B: true };
  advanceActor(g);
}

/** Escolhe o próximo a agir: goleiro com bola age; senão alterna os times em rodízio. */
function advanceActor(g: Game) {
  const holder = g.ball.holder ? getP(g, g.ball.holder) : null;
  if (holder?.keeper) {
    g.actor = holder.id;
    g.nextTeam = holder.team === 'A' ? 'B' : 'A';
    return;
  }
  const team = g.nextTeam;
  g.nextTeam = team === 'A' ? 'B' : 'A';
  const outfield = g.players.filter((p) => p.team === team && !p.keeper);
  const ready = outfield.filter((p) => p.down === 0);
  // caído perde exatamente um turno do próprio time
  for (const p of outfield) if (p.down > 0) p.down--;

  // turno de foco: portador da bola (ataque) ou quem está mais perto dela (defesa)
  if (g.focusNext[team]) {
    g.focusNext[team] = false;
    const focus = holder && holder.team === team
      ? ready.find((p) => p.id === holder.id)
      : [...ready].sort((a, b) => cheb(a.pos, g.ball.pos) - cheb(b.pos, g.ball.pos))[0];
    if (focus) { g.actor = focus.id; return; }
  }
  g.focusNext[team] = true;
  // turno de rodízio: o próximo da fila que está de pé
  for (let i = 0; i < FORMATION.length; i++) {
    const idx = g.nextIdx[team];
    g.nextIdx[team] = (idx + 1) % FORMATION.length;
    const p = ready.find((x) => x.id === team + FORMATION[idx].id);
    if (p) { g.actor = p.id; return; }
  }
  // time todo caído: passa a vez
  advanceActor(g);
}

// ---------- chances (usadas pelo cliente também) ----------

/** Risco de cada adversário cortar o passe (quem está na linha ou colado nela). */
function interceptors(g: Game, from: Player, to: Cell): { p: Player; risk: number }[] {
  const ln = line(from.pos, to).slice(1, -1);
  const out: { p: Player; risk: number }[] = [];
  for (const o of opponents(g, from)) {
    if (o.down > 0) continue;
    let best = Infinity;
    for (const c of ln) best = Math.min(best, cheb(c, o.pos));
    const risk = best === 0 ? 0.5 : best === 1 ? 0.15 : 0;
    if (risk) out.push({ p: o, risk });
  }
  // ordem ao longo do passe
  return out.sort((a, b) => cheb(from.pos, a.p.pos) - cheb(from.pos, b.p.pos));
}

function passBase(from: Cell, to: Cell) {
  return clamp(0.95 - Math.max(0, cheb(from, to) - 3) * 0.07, 0.25, 0.95);
}

export function passChance(g: Game, fromId: string, toId: string): number {
  const from = getP(g, fromId), to = getP(g, toId);
  let c = passBase(from.pos, to.pos);
  for (const i of interceptors(g, from, to.pos)) c *= 1 - i.risk;
  return c;
}

function nearestGoalCell(p: Player): Cell {
  const gx = attackGoalX(p.team);
  return { x: gx, y: clamp(p.pos.y, GOAL_ROWS[0], GOAL_ROWS[2]) };
}

function shotBase(g: Game, p: Player): number {
  const d = cheb(p.pos, nearestGoalCell(p));
  if (d > SHOT_MAX_DIST) return 0;
  const outside = p.pos.y < GOAL_ROWS[0] ? GOAL_ROWS[0] - p.pos.y : p.pos.y > GOAL_ROWS[2] ? p.pos.y - GOAL_ROWS[2] : 0;
  const pressure = opponents(g, p).filter((o) => !o.keeper && o.down === 0 && cheb(o.pos, p.pos) === 1).length;
  return clamp(0.95 - 0.09 * d - 0.12 * outside - 0.12 * pressure, 0.03, 0.85);
}

function shotBlockers(g: Game, p: Player): Player[] {
  const ln = line(p.pos, nearestGoalCell(p)).slice(1);
  return opponents(g, p).filter((o) => !o.keeper && o.down === 0 && ln.some((c) => eq(c, o.pos)));
}

export function shotChance(g: Game, id: string): number {
  const p = getP(g, id);
  if (g.ball.holder !== id) return 0;
  return shotBase(g, p) * Math.pow(0.7, shotBlockers(g, p).length);
}

export const DRIBBLE_CHANCE = 0.6;
export const TACKLE_CHANCE = 0.35;

/** Casa onde o driblador termina passando pelo adversário. */
export function dribbleDest(g: Game, id: string, targetId: string): Cell | null {
  const p = getP(g, id), o = getP(g, targetId);
  if (o.team === p.team || o.keeper || cheb(p.pos, o.pos) !== 1) return null;
  const straight = { x: o.pos.x + (o.pos.x - p.pos.x), y: o.pos.y + (o.pos.y - p.pos.y) };
  if (isFree(g, straight)) return straight;
  const dir = attackDir(p.team);
  const cands: Cell[] = [];
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const c = { x: o.pos.x + dx, y: o.pos.y + dy };
      if (cheb(c, p.pos) === 2 && isFree(g, c)) cands.push(c);
    }
  cands.sort((a, b) => (b.x - a.x) * dir || Math.abs(a.y - MID_Y) - Math.abs(b.y - MID_Y));
  return cands[0] ?? null;
}

/** Casas pra onde o jogador pode ir neste turno. */
export function moveCells(g: Game, id: string): Cell[] {
  const p = getP(g, id);
  const r = g.ball.holder === id ? CARRY_RANGE : MOVE_RANGE;
  const out: Cell[] = [];
  for (let dx = -r; dx <= r; dx++)
    for (let dy = -r; dy <= r; dy++) {
      const c = { x: p.pos.x + dx, y: p.pos.y + dy };
      if ((dx || dy) && isFree(g, c) && (!p.keeper || isInArea(c, p.team))) out.push(c);
    }
  return out;
}

export interface Options {
  carrier: boolean;
  move: Cell[];
  pass: { id: string; chance: number }[];
  shot: number;
  dribble: { id: string; dest: Cell }[];
  tackle: boolean;
}

export function options(g: Game, id: string): Options {
  const p = getP(g, id);
  const carrier = g.ball.holder === id;
  const carrierP = g.ball.holder ? getP(g, g.ball.holder) : null;
  return {
    carrier,
    move: moveCells(g, id),
    pass: carrier ? allies(g, p).map((a) => ({ id: a.id, chance: passChance(g, id, a.id) })) : [],
    shot: carrier && !p.keeper ? shotChance(g, id) : 0,
    dribble: carrier && !p.keeper
      ? opponents(g, p).flatMap((o) => { const d = dribbleDest(g, id, o.id); return d ? [{ id: o.id, dest: d }] : []; })
      : [],
    tackle: !carrier && !!carrierP && carrierP.team !== p.team && !carrierP.keeper && cheb(carrierP.pos, p.pos) === 1,
  };
}

export function validate(g: Game, id: string, a: Action): boolean {
  const o = options(g, id);
  switch (a.kind) {
    case 'mover': return !!a.to && o.move.some((c) => eq(c, a.to));
    case 'passar': return o.pass.some((x) => x.id === a.target);
    case 'chutar': return o.shot > 0;
    case 'driblar': return o.dribble.some((x) => x.id === a.target);
    case 'desarmar': return o.tackle;
    case 'esperar': return true;
    default: return false;
  }
}

// ---------- resolução ----------

export function eventDuration(ev: TurnEvent): number {
  let ms = 250;
  for (const s of ev.steps) {
    if (s.s === 'move') ms += s.path.length * 200 + 100;
    else if (s.s === 'ball') ms += s.dur;
    else if (s.s === 'text') ms += s.tone === 'goal' ? 2200 : 900;
    else if (s.s === 'fall') ms += 300;
    else if (s.s === 'reset') ms += 600;
  }
  return ms;
}

function keepersTrack(g: Game, steps: Step[]) {
  for (const k of g.players.filter((p) => p.keeper)) {
    if (g.ball.holder === k.id) continue;
    const ty = clamp(g.ball.pos.y, GOAL_ROWS[0], GOAL_ROWS[2]);
    if (ty === k.pos.y) continue;
    const next = { x: k.pos.x, y: k.pos.y + Math.sign(ty - k.pos.y) };
    if (!isFree(g, next)) continue;
    k.pos = next;
    steps.push({ s: 'move', id: k.id, path: [next], withBall: false });
  }
}

function giveBall(g: Game, steps: Step[], to: Player | null, pos: Cell) {
  g.ball = { holder: to?.id ?? null, pos: { ...pos } };
  steps.push({ s: 'give', id: to?.id ?? null, pos: { ...pos } });
}

/** Aplica a ação do jogador da vez. `rnd` = Math.random (injetável pra teste). */
export function applyAction(g: Game, a: Action, rnd: () => number = Math.random): TurnEvent {
  const p = getP(g, g.actor);
  if (!validate(g, p.id, a)) a = { kind: 'esperar' };
  const steps: Step[] = [];
  const nm = p.name;
  let summary = '';
  let scored: Team | null = null;

  switch (a.kind) {
    case 'mover': {
      const withBall = g.ball.holder === p.id;
      const path = line(p.pos, a.to).slice(1);
      // bola solta no caminho: para nela e pega
      let stop = path.length;
      if (!withBall && !g.ball.holder) {
        const i = path.findIndex((c) => eq(c, g.ball.pos));
        if (i >= 0) stop = i + 1;
      }
      const real = path.slice(0, stop);
      p.pos = { ...real[real.length - 1] };
      steps.push({ s: 'move', id: p.id, path: real, withBall });
      if (withBall) g.ball.pos = { ...p.pos };
      else if (!g.ball.holder && eq(p.pos, g.ball.pos)) {
        giveBall(g, steps, p, p.pos);
        steps.push({ s: 'text', text: `${nm} domina a bola`, tone: 'good' });
      }
      summary = withBall ? `${nm} conduziu` : `${nm} se moveu`;
      break;
    }
    case 'passar': {
      const t = getP(g, a.target);
      const dist = cheb(p.pos, t.pos);
      const dur = 350 + dist * 70;
      const cut = interceptors(g, p, t.pos).find((i) => rnd() < i.risk);
      if (cut) {
        steps.push({ s: 'ball', from: p.pos, to: cut.p.pos, arc: 0.4, dur: dur * 0.7 });
        giveBall(g, steps, cut.p, cut.p.pos);
        steps.push({ s: 'text', text: `${cut.p.name} corta o passe!`, tone: 'bad' });
        summary = `${nm} → passe cortado por ${cut.p.name}`;
      } else if (rnd() < passBase(p.pos, t.pos)) {
        steps.push({ s: 'ball', from: p.pos, to: t.pos, arc: dist > 4 ? 1.6 : 0.4, dur });
        giveBall(g, steps, t, t.pos);
        steps.push({ s: 'text', text: `Passe certo pra ${t.name}`, tone: 'good' });
        summary = `${nm} → ${t.name}`;
      } else {
        // passe torto: cai numa casa vizinha do alvo
        const around: Cell[] = [];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const c = { x: t.pos.x + dx, y: t.pos.y + dy };
          if ((dx || dy) && inBounds(c)) around.push(c);
        }
        const land = around[Math.floor(rnd() * around.length)] ?? t.pos;
        steps.push({ s: 'ball', from: p.pos, to: land, arc: dist > 4 ? 1.6 : 0.4, dur });
        const who = playerAt(g, land) ?? null;
        giveBall(g, steps, who, land);
        steps.push({ s: 'text', text: who ? `Passe torto, ${who.name} fica com ela` : 'Passe torto, bola solta!', tone: 'bad' });
        summary = `${nm} → passe torto`;
      }
      break;
    }
    case 'chutar': {
      const goalCell = nearestGoalCell(p);
      const blockers = shotBlockers(g, p);
      const block = blockers.find(() => rnd() < 0.3);
      const keeper = g.players.find((k) => k.keeper && k.team !== p.team)!;
      const net = { x: attackGoalX(p.team) + attackDir(p.team) * 0.9, y: GOAL_ROWS[0] + Math.floor(rnd() * 3) };
      if (block) {
        steps.push({ s: 'ball', from: p.pos, to: block.pos, arc: 0.3, dur: 300 });
        giveBall(g, steps, block, block.pos);
        steps.push({ s: 'text', text: `${block.name} bloqueia o chute!`, tone: 'bad' });
        summary = `${nm} chutou, ${block.name} bloqueou`;
      } else if (rnd() < shotBase(g, p)) {
        steps.push({ s: 'ball', from: p.pos, to: net, arc: 0.8, dur: 450 + cheb(p.pos, goalCell) * 50 });
        steps.push({ s: 'text', text: `GOOOL de ${nm}!`, tone: 'goal' });
        g.score[p.team]++;
        scored = p.team;
        summary = `GOL de ${nm}`;
      } else {
        const save = rnd() < 0.6;
        steps.push({ s: 'ball', from: p.pos, to: save ? keeper.pos : { x: net.x, y: net.y + (rnd() < 0.5 ? -2 : 2) }, arc: 0.9, dur: 500 });
        giveBall(g, steps, keeper, keeper.pos);
        steps.push({ s: 'text', text: save ? `${keeper.name} defende!` : 'Pra fora! Tiro de meta.', tone: 'bad' });
        summary = save ? `${nm} chutou, ${keeper.name} defendeu` : `${nm} chutou pra fora`;
      }
      break;
    }
    case 'driblar': {
      const o = getP(g, a.target);
      const dest = dribbleDest(g, p.id, o.id)!;
      const chance = o.down > 0 ? 0.9 : DRIBBLE_CHANCE;
      if (rnd() < chance) {
        p.pos = { ...dest };
        g.ball.pos = { ...dest };
        steps.push({ s: 'move', id: p.id, path: [{ ...dest }], withBall: true });
        o.down = 1;
        steps.push({ s: 'fall', id: o.id });
        steps.push({ s: 'text', text: `${nm} passa por ${o.name}!`, tone: 'good' });
        summary = `${nm} driblou ${o.name}`;
      } else {
        giveBall(g, steps, o, o.pos);
        p.down = 1;
        steps.push({ s: 'fall', id: p.id });
        steps.push({ s: 'text', text: `${o.name} desarma ${nm}`, tone: 'bad' });
        summary = `${nm} perdeu o drible pra ${o.name}`;
      }
      break;
    }
    case 'desarmar': {
      const c = getP(g, g.ball.holder!);
      if (rnd() < (c.down > 0 ? 0.85 : TACKLE_CHANCE)) {
        giveBall(g, steps, p, p.pos);
        steps.push({ s: 'text', text: `${nm} rouba a bola de ${c.name}!`, tone: 'good' });
        summary = `${nm} desarmou ${c.name}`;
      } else {
        p.down = 1;
        steps.push({ s: 'fall', id: p.id });
        steps.push({ s: 'text', text: `${c.name} escapa do carrinho`, tone: 'bad' });
        summary = `${nm} errou o desarme`;
      }
      break;
    }
    case 'esperar':
      steps.push({ s: 'text', text: `${nm} segura a posição`, tone: 'info' });
      summary = `${nm} esperou`;
      break;
  }

  g.turn++;
  if (scored) {
    if (g.score[scored] >= GOALS_TO_WIN) finish(g);
    else {
      steps.push({ s: 'reset' });
      kickoff(g, scored === 'A' ? 'B' : 'A');
    }
  } else {
    keepersTrack(g, steps);
    if (g.turn >= MAX_TURNS) finish(g);
    else advanceActor(g);
  }
  return { actor: p.id, action: a.kind, steps, summary };
}

function finish(g: Game) {
  g.finished = true;
  g.winner = g.score.A > g.score.B ? 'A' : g.score.B > g.score.A ? 'B' : 'draw';
}

// ---------- IA dos bots ----------

function moveToward(g: Game, p: Player, target: Cell): Action {
  const cells = moveCells(g, p.id);
  if (!cells.length) return { kind: 'esperar' };
  const opp = opponents(g, p);
  let best: Cell | null = null, bestS = cheb(p.pos, target) + 0.01;
  for (const c of cells) {
    const crowd = g.ball.holder === p.id ? opp.filter((o) => cheb(o.pos, c) <= 1).length * 1.5 : 0;
    const s = cheb(c, target) + Math.abs(c.y - target.y) * 0.1 + crowd;
    if (s < bestS) { bestS = s; best = c; }
  }
  return best ? { kind: 'mover', to: best } : { kind: 'esperar' };
}

const LANE_Y: Record<string, number> = { '1': 4, '2': 1, '3': 7, '4': 4 };

export function botAction(g: Game, id: string, rnd: () => number = Math.random): Action {
  const p = getP(g, id);
  const o = options(g, id);
  const dir = attackDir(p.team);
  const slot = p.id.slice(1);

  if (o.carrier) {
    if (o.shot >= 0.25 || (o.shot >= 0.12 && rnd() < 0.35)) return { kind: 'chutar' };
    const passes = o.pass
      .filter((x) => !getP(g, x.id).keeper)
      .map((x) => {
        const t = getP(g, x.id);
        const gain = (t.pos.x - p.pos.x) * dir;
        return { ...x, gain, score: x.chance * (1 + gain * 0.18) };
      })
      .sort((a, b) => b.score - a.score);
    if (p.keeper) {
      const best = passes[0];
      return best ? { kind: 'passar', target: best.id } : { kind: 'esperar' };
    }
    const pressured = opponents(g, p).some((x) => !x.keeper && x.down === 0 && cheb(x.pos, p.pos) === 1);
    const fwdPass = passes.find((x) => x.gain >= 2 && x.chance >= 0.6);
    if (fwdPass && (pressured || rnd() < 0.45)) return { kind: 'passar', target: fwdPass.id };
    const ahead = o.dribble.filter((d) => (d.dest.x - p.pos.x) * dir > 0);
    if (ahead.length && rnd() < (pressured ? 0.55 : 0.3)) return { kind: 'driblar', target: ahead[0].id };
    if (pressured && passes[0] && passes[0].chance >= 0.65) return { kind: 'passar', target: passes[0].id };
    const goal = { x: attackGoalX(p.team), y: MID_Y };
    return moveToward(g, p, goal);
  }

  if (o.tackle) return { kind: 'desarmar' };
  const holder = g.ball.holder ? getP(g, g.ball.holder) : null;

  if (!holder) {
    // bola solta: o mais perto de cada time vai nela
    const mine = g.players.filter((x) => x.team === p.team && !x.keeper && x.down === 0);
    const nearest = mine.sort((a, b) => cheb(a.pos, g.ball.pos) - cheb(b.pos, g.ball.pos))[0];
    if (nearest?.id === p.id) return moveToward(g, p, g.ball.pos);
  }

  if (holder && holder.team === p.team) {
    // apoio: abre na faixa, à frente do portador
    const depth = slot === '4' ? -2 : slot === '1' ? 3 : 1;
    const tx = clamp(holder.pos.x + dir * depth, 1, FIELD.w - 2);
    return moveToward(g, p, { x: tx, y: LANE_Y[slot] ?? MID_Y });
  }

  const ref = holder?.pos ?? g.ball.pos;
  const defenders = g.players.filter((x) => x.team === p.team && !x.keeper && x.down === 0);
  const presser = defenders.sort((a, b) => cheb(a.pos, ref) - cheb(b.pos, ref))[0];
  if (presser?.id === p.id && holder) {
    // encosta no portador pelo lado do próprio gol
    const target = { x: holder.pos.x - dir, y: holder.pos.y };
    return moveToward(g, p, inBounds(target) ? target : holder.pos);
  }
  // fecha a faixa entre a bola e o próprio gol
  const tx = clamp(ref.x - dir * (slot === '4' ? 3 : 1), 1, FIELD.w - 2);
  const ty = Math.round((LANE_Y[slot] ?? MID_Y) * 0.6 + ref.y * 0.4);
  return moveToward(g, p, { x: tx, y: ty });
}
