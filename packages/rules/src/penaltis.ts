// Disputa de pênaltis jogável: 5 cobranças de cada lado e depois alternadas. Quem cobra escolhe um canto e o goleiro
// escolhe onde pular, sem um ver a escolha do outro. Puro: o servidor guarda o estado e chama `resolvePenalty`.
// Partidas simuladas (sem humanos) continuam em `shootout`; a conversão média das duas fica parecida (~75%).

import { getMode } from '@ego/content';
import { getPlayer, midY, otherTeam, zoneCol } from './grid';
import { rngFrom, seedFrom, type Rng, type RngState } from './rng';
import type { MatchEvent, MatchState, PlayerState, Team, Zone } from './types';

export const PENALTY = {
  /** Cobranças de cada lado antes das alternadas. */
  rounds: 5,
  /** Chance de mandar para fora, por zona (alto esq/meio/dir, baixo esq/meio/dir). */
  miss: [0.13, 0.08, 0.13, 0.05, 0.02, 0.05],
  /** Goleiro no canto certo · no lado certo, mas na altura errada. */
  saveZone: 0.78,
  saveCol: 0.35,
  /** Quanto cada ponto de Finalização acima do Reflexo muda a defesa. */
  skill: 0.02,
  /** Quanto cada ponto de Finalização acima de 10 reduz a chance de ir para fora. */
  aim: 0.04,
} as const;

export type PenaltyResult = 'gol' | 'defesa' | 'fora';

export interface PenaltyKick {
  team: Team;
  shooter: string;
  result: PenaltyResult;
}

export interface PenState {
  /** Disputa avulsa: os humanos do time se revezam em todas as cobranças e nas luvas. */
  free: boolean;
  kicks: PenaltyKick[];
  score: Record<Team, number>;
  /** Quem cobra agora. */
  team: Team;
  shooter: string;
  keeper: string;
  /** Jogador que escolhe o pulo (o próprio goleiro, ou quem está de luvas na disputa avulsa). */
  guard: string;
  shot: Zone | null;
  guess: Zone | null;
  finished: boolean;
  winner: Team | null;
  rng: RngState;
}

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export const isZone = (z: unknown): z is Zone => Number.isInteger(z) && (z as number) >= 0 && (z as number) <= 5;

const missChance = (shooter: PlayerState, zone: Zone) => PENALTY.miss[zone] * clamp(1 - (shooter.attrs.finalizacao - 10) * PENALTY.aim, 0.4, 1.6);

function saveChance(shooter: PlayerState, keeper: PlayerState, zone: Zone, guess: Zone): number {
  const base = zone === guess ? PENALTY.saveZone : zoneCol(zone) === zoneCol(guess) ? PENALTY.saveCol : 0;
  return base * clamp(1 - (shooter.attrs.finalizacao - keeper.attrs.reflexo) * PENALTY.skill, 0.6, 1.2);
}

/** Chance de gol numa zona sem saber onde o goleiro vai pular. */
export function penaltyChance(shooter: PlayerState, keeper: PlayerState, zone: Zone): number {
  const save = ([0, 1, 2, 3, 4, 5] as Zone[]).reduce<number>((a, g) => a + saveChance(shooter, keeper, zone, g) / 6, 0);
  return (1 - missChance(shooter, zone)) * (1 - save);
}

/** Vencedor pelas cobranças feitas até aqui (null = ainda em aberto). */
export function penaltyWinner(kicks: Pick<PenaltyKick, 'team' | 'result'>[]): Team | null {
  const of = (t: Team) => {
    const l = kicks.filter((k) => k.team === t);
    return { n: l.length, g: l.filter((k) => k.result === 'gol').length };
  };
  const a = of('A'), b = of('B');
  // rodada completa nas alternadas, ou diferença que as cobranças que faltam não alcançam mais
  const total = Math.max(PENALTY.rounds, a.n, b.n);
  if (a.g > b.g + (total - b.n)) return 'A';
  if (b.g > a.g + (total - a.n)) return 'B';
  return null;
}

/** Monta a próxima cobrança: escolhe quem bate, quem defende e arruma todo mundo em campo. */
function setKick(s: MatchState, pen: PenState): void {
  const def = otherTeam(pen.team);
  const n = pen.kicks.filter((k) => k.team === pen.team).length;
  const humans = (t: Team) => (pen.free ? s.players.filter((p) => p.team === t && p.human) : []);
  const line = s.players.filter((p) => p.team === pen.team && !p.keeper).sort((a, b) => b.attrs.finalizacao - a.attrs.finalizacao);
  const list = humans(pen.team).length ? humans(pen.team) : line;
  const keeper = s.players.find((p) => p.team === def && p.keeper)!;
  const gloves = humans(def);
  pen.shooter = list[n % list.length].id;
  pen.keeper = keeper.id;
  pen.guard = gloves.length ? gloves[n % gloves.length].id : keeper.id;
  pen.shot = pen.guess = null;

  // as cobranças são todas no gol da direita; o resto espera no meio-campo, um time de cada lado
  const m = getMode(s.setup.mode);
  const y = midY(m), half = Math.floor(m.width / 2);
  for (const t of ['A', 'B'] as const) {
    const rest = s.players.filter((p) => p.team === t && p.id !== pen.shooter && p.id !== pen.keeper);
    rest.forEach((p, i) => (p.pos = { x: half + (t === 'A' ? -2 : -1), y: y - Math.floor(rest.length / 2) + i }));
  }
  getPlayer(s, pen.shooter).pos = { x: m.width - 4, y };
  keeper.pos = { x: m.width - 1, y };
  s.ball = { holder: pen.shooter, pos: { x: m.width - 4, y } };
  s.actor = pen.shooter;
}

/** Começa a disputa numa partida já encerrada (mexe só nas posições; placar e estatísticas ficam como estão). */
export function startPenalties(s: MatchState, seed: string, free = false): PenState {
  const rng: RngState = { s: seedFrom(seed) };
  const team: Team = rngFrom(rng)() < 0.5 ? 'A' : 'B';
  const pen: PenState = { free, kicks: [], score: { A: 0, B: 0 }, team, shooter: '', keeper: '', guard: '', shot: null, guess: null, finished: false, winner: null, rng };
  for (const p of s.players) p.statuses = [];
  setKick(s, pen);
  return pen;
}

/** Cobrança de bot: prefere as zonas com mais chance de gol, sem ser previsível. */
function botShot(rng: Rng, shooter: PlayerState, keeper: PlayerState): Zone {
  const w = ([0, 1, 2, 3, 4, 5] as Zone[]).map((z) => penaltyChance(shooter, keeper, z) ** 2 * (zoneCol(z) === 1 ? 0.6 : 1));
  let u = rng() * w.reduce((a, b) => a + b, 0);
  for (let z = 0; z < 6; z++) if ((u -= w[z]) <= 0) return z as Zone;
  return 3;
}

/** Sorteia o resultado de uma cobrança (quem não escolheu, a IA escolhe). */
export function rollPenalty(rng: Rng, shooter: PlayerState, keeper: PlayerState, shot: Zone | null, guess: Zone | null): { result: PenaltyResult; event: MatchEvent; text: string } {
  const zone = shot ?? botShot(rng, shooter, keeper);
  const jump = guess ?? (Math.floor(rng() * 6) as Zone);
  const result: PenaltyResult = rng() < missChance(shooter, zone) ? 'fora' : rng() < saveChance(shooter, keeper, zone, jump) ? 'defesa' : 'gol';
  const text = result === 'gol' ? `${shooter.name} converte!` : result === 'defesa' ? `${keeper.name} defende!` : `${shooter.name} manda para fora!`;
  return { result, text, event: { t: 'penalti', shooter: shooter.id, keeper: keeper.id, zone, guess: jump, result } };
}

/** Bate o pênalti (quem não escolheu, a IA escolhe) e prepara o próximo. */
export function resolvePenalty(s: MatchState, pen: PenState): { events: MatchEvent[]; summary: string } {
  if (pen.finished) return { events: [], summary: '' };
  const rng = rngFrom(pen.rng);
  const shooter = getPlayer(s, pen.shooter), keeper = getPlayer(s, pen.keeper);
  const { result, text, event } = rollPenalty(rng, shooter, keeper, pen.shot, pen.guess);
  if (result === 'gol') pen.score[pen.team]++;
  pen.kicks.push({ team: pen.team, shooter: shooter.id, result });

  const events: MatchEvent[] = [event];
  if (result === 'gol') events.push({ t: 'goal', team: pen.team, scorer: shooter.id, assist: null });
  events.push({ t: 'text', text, tone: result === 'gol' ? 'good' : 'bad' });

  pen.winner = penaltyWinner(pen.kicks);
  pen.finished = !!pen.winner;
  if (!pen.finished) {
    pen.team = otherTeam(pen.team);
    setKick(s, pen);
  }
  return { events, summary: `Pênalti: ${text}` };
}
