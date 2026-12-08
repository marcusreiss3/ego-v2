// Números da progressão (XP de RP, maestria de linhagem, treinamento especializado e builds).
// Tudo puro e configurável aqui; quem aplica as regras é o serviço de progressão do banco (@ego/db).

import type { AttrKey } from './types';

// ---------- RP automático ----------

export const RP_CONFIG = {
  /** XP por bloco de 10 minutos de RP válido. */
  blockXp: 50,
  blockMs: 10 * 60_000,
  /** Máximo de blocos pagos por dia (= 500 XP). */
  maxBlocksPerDay: 10,
  /** Meta diária interna (não aparece no /missoes; não paga nada a mais). */
  dailyGoalXp: 500,
  /** Mensagem válida: pelo menos 120 caracteres de texto (sem menções, links e emojis). */
  minChars: 120,
  /** Pelo menos 8 palavras diferentes e variedade mínima de palavras. */
  minDistinctWords: 8,
  minWordVariety: 0.35,
  /** Intervalo mínimo entre duas mensagens válidas do mesmo jogador. */
  minIntervalMs: 30_000,
  /** Quantas mensagens anteriores comparar para achar repetição, e a semelhança que já conta como repetida. */
  repeatWindow: 10,
  repeatSimilarity: 0.8,
  /** Um bloco paga com pelo menos N mensagens válidas e T caracteres somados dentro dos 10 minutos. */
  blockMinMessages: 2,
  blockMinChars: 300,
  /** Prefixos de comando (mensagens que começam assim não contam). */
  commandPrefixes: ['/', '!', '.', '?', '$', '%', '-', '+', '>', ';', '&', 'p!', 'tul!'],
} as const;

/** Cena de RP: mensagens válidas num canal de RP sem uma pausa maior que `gapMs`. */
export const SCENE_CONFIG = {
  gapMs: 30 * 60_000,
  minParticipants: 2,
  minMessages: 3,
} as const;

/** Sessão de treinamento narrada (canal de treino): N mensagens válidas sem pausa maior que `gapMs`. */
export const RP_TRAINING_CONFIG = {
  gapMs: 30 * 60_000,
  minMessages: 3,
} as const;

// ---------- maestria de linhagem ----------

export const MASTERY_MAX = 30;

/** XP para passar do nível de maestria `level` para o próximo: 200 + 40 × (nível − 1). */
export const masteryToNext = (level: number) => 200 + 40 * (Math.max(1, level) - 1);

/** XP acumulado para chegar ao nível de maestria (nível 30 = 22.040). */
export function masteryForLevel(level: number): number {
  const n = Math.max(0, Math.min(MASTERY_MAX, Math.floor(level)) - 1);
  return 200 * n + 20 * n * (n - 1);
}

export function masteryFromXp(xpTotal: number): { level: number; into: number; need: number; xpTotal: number } {
  const total = Math.max(0, Math.floor(xpTotal));
  let level = 1;
  while (level < MASTERY_MAX && total >= masteryForLevel(level + 1)) level++;
  if (level >= MASTERY_MAX) return { level, into: 0, need: 0, xpTotal: total };
  return { level, into: total - masteryForLevel(level), need: masteryToNext(level), xpTotal: total };
}

/**
 * Proteção contra farm (regra C). Partidas e treinos dividem o mesmo contador de atividades do dia.
 * - Atividades 1–10: XP integral · 11–30: 50% · depois da 30ª: nada.
 * - Treinos 1–3 do dia: integral pela regra de treino · do 4º em diante: 25% (multiplica com a regra geral).
 * - Teto diário de 1.500 XP de maestria (todas as linhagens juntas), no máximo 400 vindos de treinos.
 */
export const MASTERY_FARM = {
  fullActivities: 10,
  reducedUntil: 30,
  reducedMult: 0.5,
  fullDrills: 3,
  lateDrillMult: 0.25,
  dailyCap: 1500,
  drillDailyCap: 400,
} as const;

export interface MasteryDay {
  /** Atividades (partidas + treinos) já contadas hoje. */
  activities: number;
  drills: number;
  /** XP de maestria já ganho hoje (todas as linhagens). */
  xp: number;
  drillXp: number;
}

export interface MasteryGain {
  gain: number;
  /** Multiplicador aplicado (regra geral × regra de treino). */
  mult: number;
  /** Número desta atividade no dia (1 = primeira). */
  activity: number;
  /** Quanto foi cortado pelos tetos diários. */
  capped: number;
}

/** Calcula o XP de maestria de uma atividade a partir do XP bruto do motor e do contador do dia. */
export function masteryGain(raw: number, day: MasteryDay, kind: 'match' | 'drill'): MasteryGain {
  const F = MASTERY_FARM;
  const activity = day.activities + 1;
  let mult = activity <= F.fullActivities ? 1 : activity <= F.reducedUntil ? F.reducedMult : 0;
  if (kind === 'drill' && day.drills + 1 > F.fullDrills) mult *= F.lateDrillMult;
  const base = Math.floor(Math.max(0, raw) * mult);
  let gain = Math.min(base, Math.max(0, F.dailyCap - day.xp));
  if (kind === 'drill') gain = Math.min(gain, Math.max(0, F.drillDailyCap - day.drillXp));
  return { gain, mult, activity, capped: base - gain };
}

/**
 * Recompensas por marco de maestria. Estrutura pronta para expandir: `effect: null` = ainda sem efeito de jogo
 * definido (não inventamos bônus competitivo). Nada de +1 de teto de atributo no nível 5.
 */
export type MasteryRewardKind = 'visual' | 'variante' | 'passiva' | 'despertar';
export interface MasteryReward {
  id: string;
  level: number;
  kind: MasteryRewardKind;
  name: string;
  desc: string;
  /** Efeito aplicado no jogo (null = só registro/visual por enquanto). */
  effect: null | { type: string; [k: string]: unknown };
}

export const MASTERY_REWARDS: MasteryReward[] = [
  { id: 'm5_moldura', level: 5, kind: 'visual', name: 'Moldura de bronze', desc: 'Moldura da linhagem no perfil.', effect: null },
  { id: 'm10_variantes', level: 10, kind: 'variante', name: 'Variantes de técnica', desc: 'Libera as variantes A/B das técnicas da linhagem (quando o sistema de variantes entrar no jogo).', effect: null },
  { id: 'm15_moldura', level: 15, kind: 'visual', name: 'Moldura de prata', desc: 'Moldura da linhagem no perfil.', effect: null },
  { id: 'm20_passiva', level: 20, kind: 'passiva', name: 'Evolução de passiva', desc: 'Reservado para a evolução das passivas da linhagem (efeito a definir).', effect: null },
  { id: 'm25_despertar', level: 25, kind: 'despertar', name: 'Evolução do Despertar', desc: 'Reservado para a evolução do Despertar da linhagem (efeito a definir).', effect: null },
  { id: 'm30_moldura', level: 30, kind: 'visual', name: 'Moldura de ouro', desc: 'Moldura e título de mestre da linhagem.', effect: null },
];

export const masteryRewardsUpTo = (level: number) => MASTERY_REWARDS.filter((r) => r.level <= level);

// ---------- treinamento especializado ----------

export const TRAINING_CYCLE = {
  /** Duração mínima do ciclo. */
  minDays: 14,
  /** Sessões válidas, em dias diferentes. */
  sessions: 6,
} as const;

/** Atributos que podem ser treinados (goleiro treina Reflexo no lugar de Finalização). */
export function trainableAttrs(position: 'linha' | 'goleiro'): AttrKey[] {
  return position === 'goleiro' ? ['reflexo', 'passe', 'drible', 'velocidade', 'defesa', 'fisico'] : ['finalizacao', 'passe', 'drible', 'velocidade', 'defesa', 'fisico'];
}
