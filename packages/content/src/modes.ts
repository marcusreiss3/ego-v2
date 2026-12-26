// Modos de jogo e campos (docs/PLANO.md seção 4).
// Coordenadas da formação são do time A (ataca para a direita, x crescente); o time B é espelhado.

import type { Cell, ModeId, Role } from './types';

export interface FormationSlot {
  /** Sufixo do id do jogador (A1, A2...). */
  slot: string;
  role: Role;
  pos: Cell;
  /** Posição na saída de bola quando o time tem a posse. */
  kickoff?: Cell;
  number: number;
}

export interface ModeConfig {
  id: ModeId;
  /** Jogadores de linha por time (sem o goleiro). */
  outfield: number;
  width: number;
  height: number;
  /** Linhas (y) ocupadas pelo gol. */
  goalRows: number[];
  /** Área do goleiro: colunas a partir da linha do gol e linhas (y) cobertas. */
  areaDepth: number;
  areaRows: [number, number];
  /** Faixas de ponta (y) de cada lado: [0..wing-1] e [height-wing..height-1]. */
  wingLanes: number;
  shotMax: number;
  moveCap: number;
  /** Turnos de CADA time por tempo. */
  turnsPerHalf: number;
  rarityBudget: number;
  /** Multiplicador de ganho de Fluxo. */
  flowGain: number;
  /** Bônus extra do goleiro neste modo (no 3v3 há poucos defensores). */
  keeperBonus: number;
  /** Penalidade de interceptação para quem está colado na linha do passe. */
  adjacentInterceptPenalty: number;
  formation: FormationSlot[];
}

export const MODES: Record<ModeId, ModeConfig> = {
  '3v3': {
    id: '3v3',
    outfield: 2,
    width: 11,
    height: 7,
    goalRows: [2, 3, 4],
    areaDepth: 2,
    areaRows: [1, 5],
    wingLanes: 2,
    shotMax: 5,
    moveCap: 5,
    turnsPerHalf: 13,
    rarityBudget: 10,
    flowGain: 0.75,
    keeperBonus: 1,
    adjacentInterceptPenalty: -2,
    formation: [
      { slot: '1', role: 'atacante', pos: { x: 4, y: 3 }, kickoff: { x: 5, y: 3 }, number: 9 },
      { slot: '2', role: 'zagueiro', pos: { x: 2, y: 5 }, number: 4 },
    ],
  },
  '4v4': {
    id: '4v4',
    outfield: 3,
    width: 13,
    height: 9,
    goalRows: [3, 4, 5],
    areaDepth: 2,
    areaRows: [2, 6],
    wingLanes: 3,
    shotMax: 7,
    moveCap: 6,
    turnsPerHalf: 18,
    rarityBudget: 13,
    flowGain: 1,
    keeperBonus: 0,
    adjacentInterceptPenalty: -4,
    formation: [
      { slot: '1', role: 'atacante', pos: { x: 5, y: 4 }, kickoff: { x: 6, y: 4 }, number: 9 },
      { slot: '2', role: 'ponta', pos: { x: 4, y: 1 }, number: 11 },
      { slot: '3', role: 'zagueiro', pos: { x: 2, y: 6 }, number: 4 },
    ],
  },
  '5v5': {
    id: '5v5',
    outfield: 4,
    width: 15,
    height: 11,
    goalRows: [4, 5, 6],
    areaDepth: 3,
    areaRows: [2, 8],
    wingLanes: 3,
    shotMax: 8,
    moveCap: 7,
    turnsPerHalf: 24,
    rarityBudget: 16,
    flowGain: 1,
    keeperBonus: 0,
    adjacentInterceptPenalty: -4,
    formation: [
      { slot: '1', role: 'atacante', pos: { x: 6, y: 5 }, kickoff: { x: 7, y: 5 }, number: 9 },
      { slot: '2', role: 'ponta', pos: { x: 5, y: 2 }, number: 11 },
      { slot: '3', role: 'ponta', pos: { x: 5, y: 8 }, number: 7 },
      { slot: '4', role: 'zagueiro', pos: { x: 3, y: 5 }, number: 4 },
    ],
  },
  // campo oficial dos eventos: 5 na linha + goleiro (até 10 jogadores de linha humanos), proporcionalmente maior.
  // Comprimento 19 (era 17): do meio-campo até a cara do gol dava uma corrida só. Com 21 os gols caíam quase à metade.
  '6v6': {
    id: '6v6',
    outfield: 5,
    width: 19,
    height: 13,
    goalRows: [5, 6, 7],
    areaDepth: 3,
    areaRows: [3, 9],
    wingLanes: 3,
    shotMax: 9,
    moveCap: 7,
    turnsPerHalf: 28,
    rarityBudget: 19,
    flowGain: 1,
    keeperBonus: 0,
    adjacentInterceptPenalty: -4,
    formation: [
      { slot: '1', role: 'atacante', pos: { x: 8, y: 6 }, kickoff: { x: 9, y: 6 }, number: 9 },
      { slot: '2', role: 'ponta', pos: { x: 7, y: 2 }, number: 11 },
      { slot: '3', role: 'ponta', pos: { x: 7, y: 10 }, number: 7 },
      { slot: '4', role: 'meia', pos: { x: 5, y: 6 }, number: 8 },
      { slot: '5', role: 'zagueiro', pos: { x: 3, y: 6 }, number: 4 },
    ],
  },
};

export function getMode(id: ModeId): ModeConfig {
  return MODES[id];
}
