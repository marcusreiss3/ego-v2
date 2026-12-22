// Treinos focados (docs/PLANO.md seção 9): solo, ~2–3 min, 8 tentativas, dropa material de 1 tipo de equipamento.
// Cada tentativa: o jogador escolhe uma opção (mais segura ou mais ousada) e rola contra a dificuldade.

import type { MaterialId } from './items';
import type { RollTag } from './techniques';
import type { AttrKey } from './types';

export type DrillId = 'finalizacao' | 'rondo' | 'circuito' | 'arrancada' | 'muralha' | 'duelo' | 'reflexo';
export const DRILLS: DrillId[] = ['finalizacao', 'rondo', 'circuito', 'arrancada', 'muralha', 'duelo', 'reflexo'];

export interface DrillOption {
  id: string;
  label: string;
  /** Soma na dificuldade. */
  dc: number;
  points: number;
}

export interface DrillDef {
  id: DrillId;
  name: string;
  desc: string;
  attr: AttrKey;
  tag: RollTag;
  material: MaterialId;
  /** Ícone (nome do arquivo em assets/icons, sem extensão). */
  icon: string;
  options: [DrillOption, DrillOption, DrillOption];
  keeperOnly?: boolean;
}

const opts = (a: string, b: string, c: string): [DrillOption, DrillOption, DrillOption] => [
  { id: 'seguro', label: a, dc: -2, points: 1 },
  { id: 'medio', label: b, dc: 0, points: 2 },
  { id: 'ousado', label: c, dc: 3, points: 3 },
];

export const DRILL_DEFS: Record<DrillId, DrillDef> = {
  finalizacao: { id: 'finalizacao', name: 'Finalização', desc: 'Chutes contra o goleiro de treino', attr: 'finalizacao', tag: 'chute', material: 'travas', icon: 'acao-chute', options: opts('Rasteiro', 'Meia altura', 'No ângulo') },
  rondo: { id: 'rondo', name: 'Rondo', desc: 'Passes sob pressão no meio da roda', attr: 'passe', tag: 'passe', material: 'tecido', icon: 'acao-passe', options: opts('Passe curto', 'Passe vertical', 'Enfiada') },
  circuito: { id: 'circuito', name: 'Circuito', desc: 'Dribles entre cones e marcadores', attr: 'drible', tag: 'drible', material: 'tecido', icon: 'acao-drible', options: opts('Condução', 'Corte seco', 'Elástico') },
  arrancada: { id: 'arrancada', name: 'Arrancada', desc: 'Tiros curtos e mudanças de direção entre estacas', attr: 'velocidade', tag: 'drible', material: 'tecido', icon: 'acao-corrida', options: opts('Trote', 'Tiro curto', 'Explosão') },
  muralha: { id: 'muralha', name: 'Muralha', desc: 'Desarmes contra atacantes de treino', attr: 'defesa', tag: 'desarme', material: 'couro', icon: 'acao-desarme', options: opts('Cercar', 'Bote', 'Carrinho') },
  duelo: { id: 'duelo', name: 'Duelo', desc: 'Disputas de corpo contra zagueiros de treino', attr: 'fisico', tag: 'protecao', material: 'couro', icon: 'acao-proteger', options: opts('Segurar', 'Ombro a ombro', 'Arrancar na força') },
  reflexo: { id: 'reflexo', name: 'Reflexo', desc: 'Defesas contra a máquina de chutes', attr: 'reflexo', tag: 'defesa_gk', material: 'couro', icon: 'acao-defesa', options: opts('Posicionar', 'Espalmar', 'Voo no ângulo'), keeperOnly: true },
};

export const DRILL_ATTEMPTS = 8;
/** Dificuldade base por nível de treino; sobe 1 a cada 2 tentativas. */
export const DRILL_BASE_DC: Record<1 | 2 | 3, number> = { 1: 12, 2: 15, 3: 18 };

export function drillDc(level: 1 | 2 | 3, attempt: number, option: DrillOption): number {
  return DRILL_BASE_DC[level] + Math.floor(attempt / 2) + option.dc;
}

/** XP bruto de maestria de um treino focado. */
export const drillXp = (level: 1 | 2 | 3, score: number) => 10 + score * 2 * level;

/** Recompensa pela pontuação (máximo 8 × 3 + críticos). */
export function drillReward(def: DrillDef, level: 1 | 2 | 3, score: number): { material: MaterialId; qty: number; xp: number; coins: number; essence: MaterialId | null } {
  const qty = (1 + Math.floor(score / 4)) * level;
  const essence: MaterialId | null = score >= 18 ? (level === 3 ? 'essencia_epica' : level === 2 ? 'essencia_rara' : 'essencia_comum') : null;
  return { material: def.material, qty, xp: drillXp(level, score), coins: 10 + score * level, essence };
}
