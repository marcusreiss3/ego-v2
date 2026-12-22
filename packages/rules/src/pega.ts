// Pega-pega com bola (Blue Lock): Teste de Entrada (17 turnos; menos tempo marcado = melhor) e Wild Card (a cada 4
// turnos, quem está marcado sai). Turnos simultâneos: todo mundo escolhe junto; quem foge anda e escolhe uma defesa,
// quem está marcado anda e ataca com uma arma. Acertou: a marca passa. Puro e com sorteio determinístico.

import { PEGA, PEGA_STANCES, PEGA_WEAPONS, type Attrs, type PegaStance, type PegaWeapon } from '@ego/content';
import { check, checkChance, DEFAULT_PROFILE, type DiceProfile } from './dice';
import { rngFrom, seedFrom, type RngState } from './rng';
import type { Cell } from './types';

export interface PegaEntry {
  id: string;
  name: string;
  attrs: Attrs;
  profile?: DiceProfile;
  portrait?: string | null;
  /** Vidas extras (Wild Card). */
  lives?: number;
}
export interface PegaPlayer extends Required<Omit<PegaEntry, 'portrait'>> {
  portrait: string | null;
  pos: Cell;
  /** 1 por turno terminado sem a marca + 1 por defesa. Acertar alguém não pontua: só livra da marca. */
  score: number;
  /** Turnos terminados com a marca. */
  taggedTurns: number;
  /** Turnos terminados perto do marcado sem ser pego: desempata a pontuação. */
  risk: number;
  hits: number;
  dodges: number;
  /** Turno em que saiu (Wild Card); null = em jogo. */
  outAt: number | null;
}
export interface PegaState {
  mode: 'tempo' | 'sobrevive';
  turn: number;
  maxTurns: number;
  players: PegaPlayer[];
  tagged: string;
  finished: boolean;
  rng: RngState;
}
export interface PegaInput {
  to?: Cell | null;
  stance?: PegaStance;
  weapon?: PegaWeapon;
  target?: string | null;
}
export type PegaEvent =
  | { t: 'move'; id: string; from: Cell; to: Cell }
  | { t: 'attack'; by: string; target: string; weapon: PegaWeapon; stance: PegaStance; hit: boolean; roll: number; bonus: number; dc: number; chance: number }
  | { t: 'tag'; from: string | null; to: string }
  | { t: 'life'; id: string }
  | { t: 'out'; id: string }
  | { t: 'end'; winner: string };

const { w: W, h: H } = PEGA;
export const pegaDist = (a: Cell, b: Cell) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const pegaAlive = (s: PegaState) => s.players.filter((p) => p.outAt == null);
export const pegaPlayer = (s: PegaState, id: string) => s.players.find((p) => p.id === id);
/** Casas por turno: 2, +1 com Velocidade 12; quem está marcado ganha +1. */
export const pegaReach = (s: PegaState, p: PegaPlayer) => 2 + (p.attrs.velocidade >= 12 ? 1 : 0) + (s.tagged === p.id ? 1 : 0);
export const stanceValue = (a: Attrs, st: PegaStance) => Math.max(...PEGA_STANCES[st].attrs.map((k) => a[k]));

export const weaponValue = (a: Attrs, w: PegaWeapon) => Math.max(...PEGA_WEAPONS[w].attrs.map((k) => a[k]));

export function createPega(mode: PegaState['mode'], entries: PegaEntry[], seed: string): PegaState {
  const rng: RngState = { s: seedFrom(seed) };
  const r = rngFrom(rng);
  // espalha pelas casas e sorteia quem começa marcado
  const cells: Cell[] = [];
  for (let x = 0; x < W; x += 2) for (let y = 0; y < H; y += 2) cells.push({ x, y });
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  const players = entries.map((e, i): PegaPlayer => ({ id: e.id, name: e.name, attrs: { ...e.attrs }, profile: e.profile ?? DEFAULT_PROFILE, portrait: e.portrait ?? null, lives: e.lives ?? 0, pos: cells[i % cells.length], score: 0, taggedTurns: 0, risk: 0, hits: 0, dodges: 0, outAt: null }));
  return { mode, turn: 0, maxTurns: mode === 'tempo' ? PEGA.turns : PEGA.survivalTurns * 60, players, tagged: players[Math.floor(r() * players.length)].id, finished: players.length < 2, rng };
}

const DC_BASE = 11;
/** Chance de acertar um alvo com cada defesa. */
export function pegaChance(from: PegaPlayer, target: PegaPlayer, weapon: PegaWeapon, stance: PegaStance): number {
  const v = attackNumbers(from, target, weapon, stance);
  return checkChance(v.bonus, v.dc, from.profile);
}
function attackNumbers(from: PegaPlayer, target: PegaPlayer, weapon: PegaWeapon, stance: PegaStance) {
  const wp = PEGA_WEAPONS[weapon];
  const st = PEGA_STANCES[stance];
  // a distância pesa no chute e no passe
  const far = weapon === 'drible' ? 0 : Math.max(0, pegaDist(from.pos, target.pos) - 2);
  return { bonus: weaponValue(from.attrs, weapon) + wp.bonus - far, dc: DC_BASE + stanceValue(target.attrs, stance) + (st.good === weapon ? 3 : st.bad === weapon ? -3 : 0) };
}

const inBoard = (c: Cell) => c.x >= 0 && c.y >= 0 && c.x < W && c.y < H;
export function pegaCells(s: PegaState, p: PegaPlayer): Cell[] {
  const r = pegaReach(s, p);
  const busy = pegaAlive(s).filter((q) => q !== p).map((q) => q.pos);
  const out: Cell[] = [];
  for (let x = p.pos.x - r; x <= p.pos.x + r; x++) for (let y = p.pos.y - r; y <= p.pos.y + r; y++) if (inBoard({ x, y }) && !busy.some((b) => b.x === x && b.y === y)) out.push({ x, y });
  return out;
}

/** Melhor defesa para a distância até quem está marcado, com um pouco de blefe. */
function pickStance(p: PegaPlayer, dist: number, rnd: number): PegaStance {
  const likely: PegaWeapon = dist <= 1 ? 'drible' : dist <= 3 ? 'passe' : 'chute';
  const v = (Object.keys(PEGA_STANCES) as PegaStance[]).map((k, i) => ({ k, v: stanceValue(p.attrs, k) + (PEGA_STANCES[k].good === likely ? 3 : PEGA_STANCES[k].bad === likely ? -3 : 0) + ((rnd * (i + 3) * 7) % 1) * 4 }));
  return v.sort((a, b) => b.v - a.v)[0].k;
}

/** Jogada da IA (bots e quem não escolheu a tempo). */
export function pegaBot(s: PegaState, id: string, rnd: () => number = Math.random): PegaInput {
  const p = pegaPlayer(s, id)!;
  const cells = pegaCells(s, p);
  if (s.tagged === id) {
    let best = { v: -1, input: {} as PegaInput };
    for (const q of pegaAlive(s)) {
      if (q.id === id) continue;
      const near = [...cells].sort((a, b) => pegaDist(a, q.pos) - pegaDist(b, q.pos))[0] ?? p.pos;
      for (const w of Object.keys(PEGA_WEAPONS) as PegaWeapon[]) {
        const d = pegaDist(near, q.pos);
        // o alvo também anda: espera que ele se afaste uma casa
        const late = Math.max(0, d + 1 - PEGA_WEAPONS[w].range);
        const c = (Object.keys(PEGA_STANCES) as PegaStance[]).reduce((n, st) => n + pegaChance({ ...p, pos: near }, q, w, st), 0) / 3;
        const v = c - late * 0.18 + rnd() * 0.12;
        if (v > best.v) best = { v, input: { to: near, weapon: w, target: q.id } };
      }
    }
    return best.input;
  }
  const it = pegaPlayer(s, s.tagged)!;
  const to = cells.map((c) => ({ c, v: Math.min(7, pegaDist(c, it.pos)) + Math.min(c.x, W - 1 - c.x, c.y, H - 1 - c.y) * 0.15 + rnd() * 1.6 })).sort((a, b) => b.v - a.v)[0]?.c ?? p.pos;
  return { to, stance: pickStance(p, pegaDist(to, it.pos) - 1, rnd()) };
}

/** Joga um turno com as escolhas de todos (quem não mandou, a IA joga). */
export function pegaTurn(s: PegaState, inputs: Record<string, PegaInput>): PegaEvent[] {
  const ev: PegaEvent[] = [];
  if (s.finished) return ev;
  const rng = rngFrom(s.rng);
  const alive = pegaAlive(s);
  const chosen = new Map(alive.map((p) => [p.id, inputs[p.id] ?? pegaBot(s, p.id, rng)]));
  const it = pegaPlayer(s, s.tagged)!;
  const walk = (p: PegaPlayer) => {
    const to = chosen.get(p.id)!.to;
    if (!to || !pegaCells(s, p).some((c) => c.x === to.x && c.y === to.y) || (to.x === p.pos.x && to.y === p.pos.y)) return;
    ev.push({ t: 'move', id: p.id, from: p.pos, to: { x: to.x, y: to.y } });
    p.pos = { x: to.x, y: to.y };
  };
  // quem foge anda primeiro (o mais rápido escolhe a casa); o marcado reage por último
  for (const p of [...alive].filter((p) => p !== it).sort((a, b) => b.attrs.velocidade - a.attrs.velocidade)) walk(p);
  walk(it);
  const act = chosen.get(it.id)!;
  const weapon: PegaWeapon = act.weapon && PEGA_WEAPONS[act.weapon] ? act.weapon : 'chute';
  const inRange = (q: PegaPlayer) => q !== it && q.outAt == null && pegaDist(it.pos, q.pos) <= PEGA_WEAPONS[weapon].range;
  const wanted = act.target ? pegaPlayer(s, act.target) : undefined;
  // alvo escapou do alcance: ataca o mais perto que couber na arma
  const target = wanted && inRange(wanted) ? wanted : alive.filter(inRange).sort((a, b) => pegaDist(it.pos, a.pos) - pegaDist(it.pos, b.pos))[0];
  if (target) {
    const c = chosen.get(target.id)!;
    const stance: PegaStance = c.stance && PEGA_STANCES[c.stance] ? c.stance : pickStance(target, pegaDist(it.pos, target.pos), rng());
    const n = attackNumbers(it, target, weapon, stance);
    const r = check(rng, n.bonus, n.dc, it.profile);
    ev.push({ t: 'attack', by: it.id, target: target.id, weapon, stance, hit: r.success, roll: r.die.face, bonus: n.bonus, dc: n.dc, chance: r.chance });
    if (r.success) {
      it.hits++;
      s.tagged = target.id;
      ev.push({ t: 'tag', from: it.id, to: target.id });
    } else {
      target.dodges++;
      target.score++;
    }
  }
  s.turn++;
  for (const p of alive) {
    if (p.id === s.tagged) p.taggedTurns++;
    else {
      p.score++;
      if (p !== it && pegaDist(p.pos, it.pos) <= PEGA.risk) p.risk++;
    }
  }
  if (s.mode === 'sobrevive' && s.turn % PEGA.survivalTurns === 0) {
    const out = pegaPlayer(s, s.tagged)!;
    if (out.lives > 0) {
      out.lives--;
      ev.push({ t: 'life', id: out.id });
    } else {
      out.outAt = s.turn;
      ev.push({ t: 'out', id: out.id });
    }
    const left = pegaAlive(s);
    if (left.length < 2) {
      s.finished = true;
      ev.push({ t: 'end', winner: left[0]?.id ?? out.id });
      return ev;
    }
    // a marca vai para outro jogador, sorteado
    const others = left.filter((p) => p !== out);
    s.tagged = others[Math.floor(rng() * others.length)].id;
    ev.push({ t: 'tag', from: null, to: s.tagged });
  }
  if (s.turn >= s.maxTurns) {
    s.finished = true;
    ev.push({ t: 'end', winner: pegaRanking(s)[0].id });
  }
  return ev;
}

type Placar = Pick<PegaState, 'mode' | 'players' | 'tagged' | 'finished'>;
const melhor = (s: Placar) => {
  const last = (p: PegaPlayer) => (s.mode === 'tempo' && s.finished && p.id === s.tagged ? 1 : 0);
  return (a: PegaPlayer, b: PegaPlayer) => (b.outAt ?? 1e9) - (a.outAt ?? 1e9) || last(a) - last(b) || b.score - a.score || b.risk - a.risk;
};
/** Do melhor ao pior. Teste: pontos, depois turnos no perigo, e quem termina marcado fica em último. Wild Card: quem durou mais. */
export function pegaRanking(s: Placar): PegaPlayer[] {
  const by = melhor(s);
  return [...s.players].sort((a, b) => by(a, b) || a.id.localeCompare(b.id));
}
/** O ranking com a colocação de cada um; quem fez a mesma campanha divide a colocação. */
export function pegaPlaces(s: Placar): { p: PegaPlayer; place: number }[] {
  const by = melhor(s);
  const order = pegaRanking(s);
  return order.map((p) => ({ p, place: order.findIndex((q) => by(q, p) === 0) + 1 }));
}

export function simulatePega(s: PegaState): PegaState {
  while (!s.finished) pegaTurn(s, {});
  return s;
}
