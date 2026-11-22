import type { ModeConfig, Team } from '@ego/content';
import type { Cell, MatchState, PlayerState, Zone } from './types';

export const eq = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const cheb = (a: Cell, b: Cell) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const key = (c: Cell) => `${c.x},${c.y}`;
export const otherTeam = (t: Team): Team => (t === 'A' ? 'B' : 'A');
export const attackDir = (t: Team) => (t === 'A' ? 1 : -1);

export function inBounds(c: Cell, m: ModeConfig): boolean {
  return c.x >= 0 && c.y >= 0 && c.x < m.width && c.y < m.height;
}

export function clampCell(c: Cell, m: ModeConfig): Cell {
  return { x: Math.max(0, Math.min(m.width - 1, c.x)), y: Math.max(0, Math.min(m.height - 1, c.y)) };
}

/** Linha de Bresenham (inclui as pontas). */
export function line(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  let x0 = a.x, y0 = a.y;
  const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx + dy;
  for (let g = 0; g < 128; g++) {
    out.push({ x: x0, y: y0 });
    if (x0 === b.x && y0 === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return out;
}

export const attackGoalX = (t: Team, m: ModeConfig) => (t === 'A' ? m.width - 1 : 0);
export const ownGoalX = (t: Team, m: ModeConfig) => (t === 'A' ? 0 : m.width - 1);
export const midY = (m: ModeConfig) => Math.floor(m.height / 2);

/** A casa está na área do goleiro do time `team` (a área que ele defende)? */
export function inArea(c: Cell, team: Team, m: ModeConfig): boolean {
  const depthOk = team === 'A' ? c.x < m.areaDepth : c.x > m.width - 1 - m.areaDepth;
  return depthOk && c.y >= m.areaRows[0] && c.y <= m.areaRows[1];
}

/** Casa está numa faixa de ponta? */
export function inWing(c: Cell, m: ModeConfig): boolean {
  return c.y < m.wingLanes || c.y >= m.height - m.wingLanes;
}

/** Terço final do campo para quem ataca com `team`. */
export function inFinalThird(c: Cell, team: Team, m: ModeConfig): boolean {
  const third = Math.floor(m.width / 3);
  return team === 'A' ? c.x >= m.width - third : c.x < third;
}

export function nearestGoalCell(from: Cell, team: Team, m: ModeConfig): Cell {
  const gx = attackGoalX(team, m);
  return { x: gx, y: Math.max(m.goalRows[0], Math.min(m.goalRows[m.goalRows.length - 1], from.y)) };
}

/** Distância até o gol que o time ataca. */
export function goalDistance(from: Cell, team: Team, m: ModeConfig): number {
  return cheb(from, nearestGoalCell(from, team, m));
}

/** Coluna da zona do ponto de vista de quem chuta: 0 esquerda, 1 meio, 2 direita. */
export const zoneCol = (z: Zone) => z % 3;
export const zoneRow = (z: Zone) => Math.floor(z / 3);

/** Linha do gol (y) que corresponde à coluna da zona, do ponto de vista de quem chuta. */
export function zoneGoalRow(z: Zone, team: Team, m: ModeConfig): number {
  const col = zoneCol(z);
  // time A ataca para +x: a esquerda de quem chuta é y menor
  const rows = m.goalRows;
  const idx = team === 'A' ? col : 2 - col;
  return rows[Math.min(rows.length - 1, Math.round((idx * (rows.length - 1)) / 2))];
}

export const playerAt = (s: MatchState, c: Cell) => s.players.find((p) => eq(p.pos, c));
export const getPlayer = (s: MatchState, id: string): PlayerState => {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new Error(`Jogador desconhecido: ${id}`);
  return p;
};
export const isFree = (s: MatchState, c: Cell, m: ModeConfig) => inBounds(c, m) && !playerAt(s, c);
export const teammates = (s: MatchState, p: PlayerState) => s.players.filter((o) => o.team === p.team && o.id !== p.id);
export const opponents = (s: MatchState, p: PlayerState) => s.players.filter((o) => o.team !== p.team);
