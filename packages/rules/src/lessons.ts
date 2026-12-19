// Aula jogável do tutorial: cada lição é uma cena montada no campo 4v4, jogada com o motor e a ficha de verdade.
// Puro: o servidor guarda o estado e chama `playLesson` com o turno enviado. O dado aqui é "amigo": sorteia de novo
// até a jogada certa dar certo, para ninguém travar no tutorial por azar (a chance mostrada na tela é a real).

import { LESSON_PLAN, getMode, getTechnique, type LessonId, type TechDef } from '@ego/content';
import { quickSetup } from './bots';
import { getPlayer } from './grid';
import { seedFrom } from './rng';
import { applyRosterLive, type RosterData } from './roster';
import { createMatch } from './state';
import { applyTurn } from './turn';
import type { Cell, MatchEvent, MatchState, TurnInput, Zone } from './types';

const MODE = '4v4' as const;
const TRIES = 200;

export interface LessonPlayer {
  id: string;
  keeper: boolean;
  roster: RosterData;
}

/** Técnica usada na lição: a primeira da montagem que não seja Despertar. */
export function lessonTech(loadout: string[]): TechDef | undefined {
  return loadout.map((id) => getTechnique(id)).find((t) => t && t.kind !== 'despertar');
}

/** Lições da posição (sem a de técnica para quem está sem nenhuma montada). */
export function lessonsFor(p: LessonPlayer): LessonId[] {
  return LESSON_PLAN[p.keeper ? 'goleiro' : 'linha'].filter((id) => id !== 'tecnica' || !!lessonTech(p.roster.loadout));
}

/** Lugar do jogador na aula. */
export const lessonSlot = (keeper: boolean) => (keeper ? 'AG' : 'A1');

type Scene = { pos: Record<string, Cell>; ball: string | Cell };
const c = (x: number, y: number): Cell => ({ x, y });

/** Posições da cena; quem não aparece fica no lugar de `BASE`. */
const BASE: Record<string, Cell> = { AG: c(0, 4), A1: c(5, 4), A2: c(4, 1), A3: c(3, 7), B1: c(9, 2), B2: c(10, 6), B3: c(9, 8), BG: c(12, 4) };

function sceneOf(id: LessonId, keeper: boolean, tech: TechDef | undefined): Scene {
  if (keeper)
    switch (id) {
      case 'ler':
        return { pos: { A1: c(7, 1), A2: c(6, 7), A3: c(7, 5), B1: c(3, 4) }, ball: 'B1' };
      case 'repor':
        return { pos: { A1: c(5, 4), A2: c(3, 1), A3: c(3, 7) }, ball: 'AG' };
      case 'comandar':
        return { pos: { A1: c(5, 5), A2: c(3, 3), A3: c(3, 6), B1: c(6, 3) }, ball: 'B1' };
      case 'tecnica':
        return { pos: { A1: c(4, 4), A2: c(2, 2), A3: c(2, 7), B1: c(5, 3) }, ball: tech?.base && tech.base !== 'nenhuma' ? 'AG' : 'B1' };
      default:
        return { pos: { A1: c(6, 4) }, ball: c(1, 5) };
    }
  switch (id) {
    case 'passe':
      return { pos: { A2: c(7, 2), A3: c(6, 7) }, ball: 'A1' };
    case 'drible':
      return { pos: { B1: c(6, 4) }, ball: 'A1' };
    case 'desarme':
      return { pos: { B1: c(6, 4) }, ball: 'B1' };
    case 'tecnica':
      if (tech?.base === 'desarme') return { pos: { B1: c(6, 4) }, ball: 'B1' };
      // ponta, no terço final, com um adversário colado e um companheiro perto: cabe qualquer jogada com a bola
      return { pos: { A1: c(9, 2), A2: c(8, 4), B1: c(10, 1) }, ball: 'A1' };
    case 'chute':
      return { pos: { A1: c(9, 4), A2: c(8, 1), B1: c(7, 2) }, ball: 'A1' };
    default:
      return { pos: {}, ball: c(7, 4) };
  }
}

/** Monta a cena de uma lição com a ficha do jogador. */
export function createLesson(id: LessonId, p: LessonPlayer, seed: string): MatchState {
  const setup = quickSetup(MODE, { seed, level: 1, rarity: 'comum', plain: true, difficulty: 'facil' });
  setup.turnsPerHalf = 999;
  for (const x of setup.players) x.name = x.keeper ? (x.team === 'A' ? 'Goleiro' : 'Goleiro rival') : `${x.team === 'A' ? 'Colega' : 'Rival'} ${x.id.slice(1)}`;
  const s = createMatch(setup);
  const me = getPlayer(s, lessonSlot(p.keeper));
  me.human = p.id;
  applyRosterLive(me, p.roster);
  const scene = sceneOf(id, p.keeper, lessonTech(p.roster.loadout));
  for (const x of s.players) x.pos = { ...(scene.pos[x.id] ?? BASE[x.id]) };
  s.ball = typeof scene.ball === 'string' ? { holder: scene.ball, pos: { ...getPlayer(s, scene.ball).pos } } : { holder: null, pos: { ...scene.ball } };
  s.lastTouch = s.ball.holder;
  s.actor = me.id;
  // fora da saída de bola: a tela não toca a animação de entrada a cada lição
  s.turn = 2;
  return s;
}

/** O objetivo foi cumprido? `before` é a cena no início do turno. */
function achieved(id: LessonId, before: MatchState, s: MatchState, meId: string, input: TurnInput, ev: MatchEvent[]): boolean {
  const me = getPlayer(s, meId);
  switch (id) {
    case 'mover':
      return s.ball.holder === meId && before.ball.holder !== meId;
    case 'passe':
    case 'repor': {
      const to = s.ball.holder ? getPlayer(s, s.ball.holder) : null;
      return me.stats.passesOk > 0 && to?.team === me.team && to.id !== meId;
    }
    case 'drible':
      return me.stats.dribblesOk > 0;
    case 'desarme':
      return me.stats.tacklesOk > 0;
    case 'tecnica':
      return me.armed !== null || ev.some((e) => e.t === 'tech' && e.id === meId);
    case 'chute':
      return me.stats.goals > 0;
    case 'ler':
      return me.stats.saves > 0;
    case 'comandar':
      return input.action.kind === 'comandar' && s.players.some((x) => x.statuses.some((st) => st.id === 'comandado'));
  }
}

export interface LessonTurn {
  state: MatchState;
  events: MatchEvent[];
}

/** Joga o turno da lição. null = a jogada não cumpre o objetivo (a cena continua como estava). */
export function playLesson(id: LessonId, start: MatchState, input: TurnInput): LessonTurn | null {
  const meId = start.actor;
  let fallback: LessonTurn | null = null;
  for (let i = 0; i < TRIES; i++) {
    const s = structuredClone(start);
    s.rng.s = seedFrom(`${start.setup.seed}-${i}`);
    const events = [...applyTurn(s, input).events];
    if (id === 'ler') {
      // sem leitura não há lição; com ela, o atacante chuta no canto escolhido
      if (input.action.kind !== 'ler' || getPlayer(s, meId).keeperGuess === null) return null;
      s.actor = 'B1';
      events.push(...applyTurn(s, { action: { kind: 'chute', zone: input.action.zone as Zone } }).events);
    }
    if (!achieved(id, start, s, meId, input, events)) continue;
    const turn = { state: s, events };
    // prefere a jogada sem nenhum tropeço (a técnica conta mesmo quando a jogada falha, mas dando certo ensina melhor)
    if (id === 'ler' || !events.some((e) => e.t === 'text' && e.tone === 'bad')) return turn;
    fallback ??= turn;
  }
  return fallback;
}

export const lessonMode = () => getMode(MODE);
