// Números da progressão (XP de RP, maestria de linhagem, treinamento especializado e builds).
// Tudo puro e configurável aqui; quem aplica as regras é o serviço de progressão do banco (@ego/db).

import type { MaterialId } from './items';
import type { AttrKey } from './types';

// ---------- RP automático ----------

export const RP_CONFIG = {
  /** XP de personagem por mensagem válida num canal de RP: sorteado nesta faixa. Não precisa de outro jogador. */
  minXp: 15,
  maxXp: 30,
  /** Teto de XP de RP por dia (umas 22 mensagens). Depois dele a mensagem não conta para nada até o dia virar. */
  dailyXp: 500,
  /** Com esta quantidade de mensagens no dia, o RP vale como o treino do dia (missão Treinamento + ciclo do /treino). */
  trainingMessages: 10,
  /** Mensagem válida: tamanho mínimo do texto (sem menções, links e emojis). */
  minChars: 40,
  /** Contra spam: variedade mínima de palavras ("gol gol gol gol" não conta). */
  minWordVariety: 0.35,
  /** Intervalo mínimo entre duas mensagens válidas do mesmo jogador. */
  minIntervalMs: 30_000,
  /** Quantas mensagens anteriores comparar para achar repetição, e a semelhança que já conta como repetida. */
  repeatWindow: 10,
  repeatSimilarity: 0.8,
} as const;

/** XP de uma mensagem de RP: inteiro de minXp a maxXp, todos com a mesma chance. */
export const rollRpXp = (rng: () => number = Math.random) => RP_CONFIG.minXp + Math.floor(rng() * (RP_CONFIG.maxXp - RP_CONFIG.minXp + 1));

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

/** Ressonância (linhagem repetida no giro): cada nível dá esta fração a mais de XP de maestria para a linhagem. */
export const RESONANCE_MASTERY_STEP = 0.05;

/**
 * Recompensas por marco de maestria, uma vez por linhagem: moldura da linhagem no perfil (`frame`) e materiais.
 * Nada de bônus competitivo (nem +1 de teto). Os ids ficam gravados no banco: não mudar.
 */
export type MasteryFrame = 'bronze' | 'prata' | 'ouro';
export interface MasteryReward {
  id: string;
  level: number;
  name: string;
  frame?: MasteryFrame;
  materials: Partial<Record<MaterialId, number>>;
}

export const MASTERY_REWARDS: MasteryReward[] = [
  { id: 'm5_moldura', level: 5, name: 'Moldura de bronze', frame: 'bronze', materials: { essencia_rara: 3 } },
  { id: 'm10_variantes', level: 10, name: 'Baú de maestria I', materials: { essencia_epica: 2, fragmento: 10 } },
  { id: 'm15_moldura', level: 15, name: 'Moldura de prata', frame: 'prata', materials: { essencia_epica: 3 } },
  { id: 'm20_passiva', level: 20, name: 'Baú de maestria II', materials: { ascensao: 1, essencia_lendaria: 1 } },
  { id: 'm25_despertar', level: 25, name: 'Baú de maestria III', materials: { ascensao: 1, essencia_lendaria: 2 } },
  { id: 'm30_moldura', level: 30, name: 'Moldura de ouro', frame: 'ouro', materials: { ascensao: 2, essencia_lendaria: 3 } },
];

export const getMasteryReward = (id: string): MasteryReward | undefined => MASTERY_REWARDS.find((r) => r.id === id);
/** Moldura mais alta que o nível de maestria já dá. */
export const masteryFrame = (level: number): MasteryFrame | null => MASTERY_REWARDS.filter((r) => r.frame && r.level <= level).at(-1)?.frame ?? null;
export const nextMasteryReward = (level: number): MasteryReward | null => MASTERY_REWARDS.find((r) => r.level > level) ?? null;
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
