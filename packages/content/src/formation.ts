// Posições iniciais do time (onde cada um começa a cada saída de bola), escolhidas pelo capitão nos Jogos Regionais.
// Regras puras: o bot, a Activity e o banco usam as mesmas. Casas na visão do time A (ataca para a direita); o time B é
// espelhado pelo motor.

import { getMode } from './modes';
import type { Cell, ModeId } from './types';

/** Casa inicial por lugar de linha ('1'…'5'). O goleiro é fixo no gol. */
export type Spots = Record<string, Cell>;

const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const center = (mode: ModeId): Cell => {
  const m = getMode(mode);
  return { x: Math.floor(m.width / 2), y: Math.floor(m.height / 2) };
};

export const defaultSpots = (mode: ModeId): Spots => Object.fromEntries(getMode(mode).formation.map((f) => [f.slot, { ...f.pos }]));

export const sameSpots = (a: Spots, b: Spots): boolean => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((s) => !!b[s] && same(a[s], b[s]));

/** Casa colada na bola do meio-campo: só um por time, para ninguém cercar a saída do adversário. */
export const nearKickoff = (c: Cell, mode: ModeId): boolean => {
  const o = center(mode);
  return Math.max(Math.abs(c.x - o.x), Math.abs(c.y - o.y)) <= 1;
};

/** Casa permitida: o próprio campo, sem a linha do gol e sem a linha do meio. */
export const inSpotArea = (c: Cell, mode: ModeId): boolean =>
  Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 1 && c.x < center(mode).x && c.y >= 0 && c.y < getMode(mode).height;

/** Por que esta formação não vale (null = vale). */
export function spotsProblem(spots: Spots, mode: ModeId): string | null {
  const cells = getMode(mode).formation.map((f) => spots[f.slot]);
  if (cells.some((c) => !c || !inSpotArea(c, mode))) return 'Só dá para começar no próprio campo, fora da linha do gol.';
  if (cells.some((c, i) => cells.findIndex((o) => same(o, c)) !== i)) return 'Dois jogadores não começam na mesma casa.';
  if (cells.filter((c) => nearKickoff(c, mode)).length > 1) return 'Só um jogador pode começar colado na bola do meio-campo.';
  return null;
}

/** Leva um lugar para a casa; se um companheiro já está nela, os dois trocam. */
export function moveSpot(spots: Spots, slot: string, to: Cell, mode: ModeId): { ok: true; spots: Spots; swapped: string | null } | { ok: false; error: string } {
  if (!spots[slot]) return { ok: false, error: slot === 'G' ? 'O goleiro começa sempre no gol.' : 'Posição inválida.' };
  const swapped = Object.keys(spots).find((s) => s !== slot && same(spots[s], to)) ?? null;
  const next: Spots = { ...spots, [slot]: { x: to.x, y: to.y } };
  if (swapped) next[swapped] = { ...spots[slot] };
  const error = spotsProblem(next, mode);
  return error ? { ok: false, error } : { ok: true, spots: next, swapped };
}

export interface SpotPreset {
  id: string;
  name: string;
  desc: string;
  spots: Spots;
}

const p = (id: string, name: string, desc: string, ata: [number, number], pe: [number, number], pd: [number, number], mei: [number, number], zag: [number, number]): SpotPreset => ({
  id,
  name,
  desc,
  spots: Object.fromEntries([ata, pe, pd, mei, zag].map(([x, y], i) => [String(i + 1), { x, y }])),
});

/** Formações prontas do campo oficial (6v6). */
export const SPOT_PRESETS: SpotPreset[] = [
  { id: 'padrao', name: 'Padrão', desc: 'O desenho original do jogo', spots: defaultSpots('6v6') },
  p('ofensiva', 'Ofensiva', 'Todo mundo adiantado', [7, 6], [7, 2], [7, 10], [5, 6], [4, 6]),
  p('retranca', 'Retranca', 'Time recuado perto da área', [5, 6], [4, 3], [4, 9], [3, 6], [2, 6]),
  p('pontas', 'Pelas pontas', 'Pontas bem abertos', [7, 6], [6, 0], [6, 12], [5, 6], [3, 6]),
  p('meio', 'Pelo meio', 'Time fechado no centro', [7, 6], [6, 4], [6, 8], [5, 6], [3, 6]),
];
