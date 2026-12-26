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
  traco: { min: 0, max: 2 },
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
  /** Chute de longe: cada casa depois desta perde mais `longPenalty`, além do 1 por casa de sempre. */
  longDistance: 5,
  longPenalty: 2,
  cornerPenalty: -2,
  keeperRightZone: 4,
  keeperOppositeZone: -4,
  headerKeeperBonus: 2,
  /** Goleiro vence por até esta margem: espalma em vez de segurar. */
  parryMargin: 1,
  keeperCritReposicao: 2,
} as const;

export const DRIBBLE = {
  /** Vantagem do goleiro contra drible: passar por ele é gol quase certo. */
  keeperBase: 2,
} as const;

/** Falta no desarme errado dentro da própria área: vira pênalti. Falha crítica no dado é sempre falta. */
export const FOUL = {
  tackle: 0.35,
  /** Carrinho e técnicas que derrubam. */
  slide: 0.5,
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
 * - Recupera no começo de cada turno do jogador: 3 + 1 a cada 5 de Físico, mais o extra de equipamento, talentos e
 *   traços SOMADO e limitado a +5 (sem teto, uma build alta recuperava mais do que qualquer ação gastava).
 * - Toda ação gasta (ACTION_STAMINA), andar também (1 por casa depois da primeira); a corrida custa 18; técnicas
 *   custam o que dizem.
 * - Ações simples recuperam: parado e sem fazer nada +10; marcar, pedir a bola e ler o chute +4.
 * - Faixas: Descansado (≥ 70%) · Normal · Cansado (< 30%: −2 nas rolagens) · Exausto (< 10%: −4 nas rolagens,
 *   −1 casa de movimento, sem corrida).
 * - Intervalo devolve metade do que falta; depois de gol, todos recuperam 10.
 */
export const STAMINA = {
  /** Referência das barras antigas (o máximo real vem de `staminaMax`). */
  max: 100,
  baseMax: 80,
  perFisico: 2,
  regenPerTurn: 3,
  /** +1 de recuperação a cada N de Físico. */
  regenFisicoStep: 5,
  /** Teto do extra de recuperação por turno (equipamento + talentos + traços). */
  regenExtraCap: 5,
  /** Parado e sem ação. */
  restBonus: 10,
  /** Casas andadas de graça por turno; cada casa a mais custa 1. */
  freeCells: 1,
  sprintCost: 18,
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

/** Fôlego gasto por ação básica (negativo = recupera). "nada" parado vira descanso (restBonus). */
export const ACTION_STAMINA: Record<string, number> = {
  nada: 0,
  pedir: -4,
  ler: -4,
  marcar: -4,
  comandar: 3,
  repor: 4,
  proteger: 6,
  passe_rasteiro: 6,
  passe_alto: 9,
  passe_espaco: 9,
  cruzamento: 10,
  chute: 14,
  drible: 11,
  drible_forte: 14, // chapéu e arrancada
  desarme: 12,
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

/** Tempo de decisão do jogador por turno (depois dele a IA joga). Eram 30 s: na partida oficial, de relógio corrido, dava para fazer cera. */
export const HUMAN_TURN_MS = 20_000;
/** Tempo para escolher o canto (ou o pulo) em cada pênalti. */
export const PENALTY_TURN_MS = 15_000;
