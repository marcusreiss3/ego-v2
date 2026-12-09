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
  exausto: -4,
  humilhado: -1,
  embalado: 1,
  protegendo: 3,
} as const;

/**
 * Fôlego (sistema único para motor, Activity, bot e site):
 * - Máximo = 80 + 2 × Físico (+ traços). Físico 3 → 86 · 10 → 100 · 17 → 114.
 * - Recupera no começo de cada turno do jogador: 6 + 1 a cada 5 de Físico (+ equipamento, talentos, traços).
 *   Ficar parado e sem ação ("descansar") recupera +8 a mais.
 * - Toda ação gasta (ACTION_STAMINA); a corrida custa 15; técnicas custam o que dizem.
 * - Faixas: Descansado (≥ 70%) · Normal · Cansado (< 30%: −2 nas rolagens) · Exausto (< 10%: −4 nas rolagens,
 *   −1 casa de movimento, sem corrida).
 * - Intervalo devolve metade do que falta; depois de gol, todos recuperam 10.
 */
export const STAMINA = {
  /** Referência das barras antigas (o máximo real vem de `staminaMax`). */
  max: 100,
  baseMax: 80,
  perFisico: 2,
  regenPerTurn: 6,
  /** +1 de recuperação a cada N de Físico. */
  regenFisicoStep: 5,
  restBonus: 8,
  sprintCost: 15,
  sprintCells: 2,
  /** Cansado abaixo desta fração do máximo. */
  tiredRatio: 0.3,
  exhaustedRatio: 0.1,
  freshRatio: 0.7,
  /** Compatibilidade: valor absoluto antigo (fôlego 100). */
  tiredBelow: 30,
  halftimeRecover: 0.5,
  goalRecover: 10,
} as const;

/** Fôlego gasto por ação básica. */
export const ACTION_STAMINA: Record<string, number> = {
  nada: 0,
  pedir: 0,
  ler: 0,
  comandar: 0,
  repor: 2,
  marcar: 3,
  proteger: 4,
  passe_rasteiro: 3,
  passe_alto: 5,
  passe_espaco: 5,
  cruzamento: 5,
  chute: 8,
  drible: 6,
  drible_forte: 8, // chapéu e arrancada
  desarme: 7,
  tecnica: 0, // a técnica já tem o próprio custo
};

/** Fôlego máximo pelo Físico (+ extra de traços). */
export const staminaMax = (fisico: number, extra = 0) => STAMINA.baseMax + STAMINA.perFisico * Math.max(0, fisico) + extra;
/** Recuperação base por turno pelo Físico (sem equipamento/talentos/traços). */
export const staminaRegen = (fisico: number) => STAMINA.regenPerTurn + Math.floor(Math.max(0, fisico) / STAMINA.regenFisicoStep);

export type StaminaTier = 'descansado' | 'normal' | 'cansado' | 'exausto';
export const STAMINA_TIER_LABEL: Record<StaminaTier, string> = { descansado: 'Descansado', normal: 'Normal', cansado: 'Cansado', exausto: 'Exausto' };
export function staminaTier(folego: number, max: number): StaminaTier {
  const r = max > 0 ? folego / max : 0;
  return r < STAMINA.exhaustedRatio ? 'exausto' : r < STAMINA.tiredRatio ? 'cansado' : r >= STAMINA.freshRatio ? 'descansado' : 'normal';
}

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
