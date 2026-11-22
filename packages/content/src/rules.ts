// Números das regras (docs/PLANO.md seções 3, 5 e 6). Mexer aqui muda o balanceamento:
// rode o simulador (`corepack pnpm sim`) depois de qualquer alteração.

import type { Rarity } from './types';

export const ROLL = {
  /** Limites de chance de cada checagem individual. */
  minChance: 0.05,
  maxChance: 0.95,
} as const;

/** Teto de modificadores por fonte (seção 3.4). */
export const MOD_CAPS = {
  situacao: { min: -3, max: 3 },
  habilidade: { min: -4, max: 3 },
  equipamento: { min: 0, max: 2 },
  equipamentoRanqueada: { min: 0, max: 1 },
  total: { min: -6, max: 6 },
} as const;

export const SITUATION = {
  apoioPorAliado: 1,
  apoioMax: 2,
  pressaoPorAdversario: -1,
  tabela: 2,
  pedirBola: 1,
} as const;

export const PASS = {
  baseDc: 8,
  freeDistance: 3,
  altoExtraDc: 3,
  reposicaoBonus: 1,
} as const;

export const SHOT = {
  /** Vantagem natural do goleiro na linha do gol. */
  keeperBase: 2,
  freeDistance: 2,
  cornerPenalty: -2,
  keeperRightZone: 4,
  keeperOppositeZone: -4,
  headerKeeperBonus: 2,
  /** Goleiro vence por até esta margem: espalma em vez de segurar. */
  parryMargin: 1,
  keeperCritReposicao: 2,
} as const;

export const STATUS = {
  desequilibrado: -2,
  marcado: -1,
  cansado: -2,
  humilhado: -1,
  embalado: 1,
  protegendo: 3,
} as const;

export const STAMINA = {
  max: 100,
  regenPerTurn: 8,
  sprintCost: 15,
  sprintCells: 2,
  tiredBelow: 25,
} as const;

export const FLOW = {
  max: 100,
  acerto: 10,
  desarme: 15,
  defesa: 20,
  critico: 25,
  assistencia: 25,
  gol: 40,
  chapeu: 20,
  /** Ações com vantagem no Estado de Fluxo. */
  stateActions: 2,
} as const;

/** Movimento por Velocidade: [velocidade mínima, casas]. */
export const MOVE_BY_SPEED: [number, number][] = [
  [16, 5],
  [11, 4],
  [6, 3],
  [1, 2],
];

/** Perfil de dado por raridade da linhagem principal (seção 6.1). */
export const DICE_BY_RARITY: Record<Rarity, { critMin: number; noFumble: boolean }> = {
  comum: { critMin: 20, noFumble: false },
  rara: { critMin: 20, noFumble: false },
  epica: { critMin: 20, noFumble: false },
  lendaria: { critMin: 19, noFumble: false },
  mitica: { critMin: 19, noFumble: true },
};

export const HUMAN_TURN_MS = 30_000;
export const QUICK_FIRST_TO = 3;
