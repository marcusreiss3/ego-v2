// Progressão do jogador e giro de linhagem (docs/PLANO.md seções 5 e 6.4).
// O XP acumulado (`xpTotal`) é a fonte de verdade: nível, progresso e prestígio saem dele.

import { allLineages } from './registry';
import type { LineageDef } from './techniques';
import type { Rarity } from './types';

export const MAX_LEVEL = 50;

/** XP para passar do nível `level` para o seguinte: 400 + 80 × (nível − 1). */
export function xpToNext(level: number): number {
  return 400 + 80 * (Math.max(1, level) - 1);
}

/** XP acumulado para chegar ao nível (nível 1 = 0). */
export function xpForLevel(level: number): number {
  const n = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level)) - 1);
  return 400 * n + 40 * n * (n - 1);
}

/** XP acumulado para chegar ao nível máximo (113.680). Daqui em diante tudo vira prestígio. */
export const XP_CAP = xpForLevel(MAX_LEVEL);
/** XP de cada nível de prestígio (o mesmo que o último degrau da curva). */
export const PRESTIGE_XP = xpToNext(MAX_LEVEL);

export interface LevelInfo {
  level: number;
  /** XP dentro do nível atual. */
  into: number;
  /** XP do nível atual para o próximo (0 no máximo). */
  need: number;
  xpTotal: number;
  /** Prestígio: XP acima do nível 50, contado à parte (sem bônus de jogo). */
  prestige: { level: number; into: number; need: number; xp: number };
}

/** Nível e progresso a partir do XP acumulado. */
export function levelFromXp(xpTotal: number): LevelInfo {
  const total = Math.max(0, Math.floor(xpTotal));
  let level = 1;
  while (level < MAX_LEVEL && total >= xpForLevel(level + 1)) level++;
  const extra = Math.max(0, total - XP_CAP);
  const prestige = { level: Math.floor(extra / PRESTIGE_XP), into: extra % PRESTIGE_XP, need: PRESTIGE_XP, xp: extra };
  if (level >= MAX_LEVEL) return { level, into: 0, need: 0, xpTotal: total, prestige };
  return { level, into: total - xpForLevel(level), need: xpToNext(level), xpTotal: total, prestige };
}

/** Desbloqueios por nível (os números vêm das funções que já aplicam cada regra). */
export const LEVEL_UNLOCKS: { level: number; label: string }[] = [
  { level: 1, label: 'Primeira linhagem' },
  { level: 5, label: '2º espaço de técnica' },
  { level: 10, label: 'Segunda linhagem' },
  { level: 15, label: 'Flow · 3º espaço de técnica' },
  { level: 20, label: 'Despertar' },
  { level: 25, label: '4º espaço de técnica' },
  { level: 30, label: 'Terceira linhagem' },
  { level: 40, label: 'Segundo espaço de build' },
];
/** Nível do segundo espaço de build. */
export const BUILD_SLOT2_LEVEL = 40;

/** Máximo de pontos de treinamento especializado pelo nível: floor(nível / 5), acumulado entre atributos. */
export const trainingPointLimit = (level: number) => Math.floor(Math.max(0, Math.min(MAX_LEVEL, level)) / 5);

export interface MatchStatsLike {
  goals: number;
  assists: number;
  passesOk: number;
  dribblesOk: number;
  tacklesOk: number;
  interceptions: number;
  saves: number;
}

/** XP bruto de maestria por item de uma partida (o guia mostra estes mesmos números). */
export const MATCH_XP = { play: 40, win: 40, draw: 15, goal: 25, assist: 15, pass: 1, dribble: 3, tackle: 4, interception: 4, save: 6 } as const;

/** XP de uma partida: jogar, resultado e o que fez em campo. Alimenta a maestria da linhagem principal. */
export function matchXp(st: MatchStatsLike, result: 'win' | 'draw' | 'loss'): number {
  const X = MATCH_XP;
  const res = result === 'win' ? X.win : result === 'draw' ? X.draw : 0;
  return X.play + res + st.goals * X.goal + st.assists * X.assist + st.passesOk * X.pass + st.dribblesOk * X.dribble + st.tacklesOk * X.tackle + st.interceptions * X.interception + st.saves * X.save;
}

/** Soma XP e sobe de nível (pelo acumulado; `xp` é o progresso dentro do nível). */
export function addXp(level: number, xp: number, gained: number): { level: number; xp: number; levelsUp: number } {
  const after = levelFromXp(xpForLevel(level) + xp + gained);
  return { level: after.level, xp: after.into, levelsUp: after.level - level };
}

/** Pontos de atributo até o nível (1 por nível + 1 a cada 5). */
export function attrPointsAt(level: number): number {
  const lv = Math.max(1, Math.min(MAX_LEVEL, level));
  return lv - 1 + Math.floor(lv / 5);
}
/** Pontos extras da raridade da linhagem principal, liberados conforme o nível. */
export const RARITY_EXTRA_POINTS: Record<Rarity, number> = { comum: 0, rara: 3, epica: 6, lendaria: 9, mitica: 12 };
export function rarityPointsAt(rarity: Rarity, level: number): number {
  return Math.round((RARITY_EXTRA_POINTS[rarity] * Math.min(MAX_LEVEL, level)) / MAX_LEVEL);
}

/** Espaços de técnica ativa por nível e Despertar (seção 5). */
export function activeSlotsAt(level: number): number {
  return level >= 25 ? 4 : level >= 15 ? 3 : level >= 5 ? 2 : 1;
}
export const AWAKENING_LEVEL = 20;

// ---------- giro ----------

export const GACHA_ODDS: Record<Rarity, number> = { comum: 0.5, rara: 0.3, epica: 0.145, lendaria: 0.05, mitica: 0.005 };
export const PITY = { lendaria: 60, miticaSoftFrom: 150, miticaSoftStep: 0.01, mitica: 200 } as const;

export interface PityState {
  /** Giros desde a última lendária ou melhor. */
  sinceLegendary: number;
  /** Giros desde a última mítica. */
  sinceMythic: number;
}

/** Sorteia a raridade de um giro respeitando a garantia. */
export function rollRarity(rng: () => number, pity: PityState): Rarity {
  const nextMythic = pity.sinceMythic + 1;
  const nextLegend = pity.sinceLegendary + 1;
  if (nextMythic >= PITY.mitica) return 'mitica';
  let mythic = GACHA_ODDS.mitica;
  if (nextMythic >= PITY.miticaSoftFrom) mythic += (nextMythic - PITY.miticaSoftFrom + 1) * PITY.miticaSoftStep;
  const u = rng();
  if (u < mythic) return 'mitica';
  if (nextLegend >= PITY.lendaria) return 'lendaria';
  let acc = mythic;
  for (const r of ['lendaria', 'epica', 'rara'] as Rarity[]) {
    acc += GACHA_ODDS[r];
    if (u < acc) return r;
  }
  return 'comum';
}

export function updatePity(pity: PityState, got: Rarity): PityState {
  return {
    sinceLegendary: got === 'lendaria' || got === 'mitica' ? 0 : pity.sinceLegendary + 1,
    sinceMythic: got === 'mitica' ? 0 : pity.sinceMythic + 1,
  };
}

/** Linhagem sorteada para a posição (goleiro não tem mítica: vira lendária). */
export function rollLineage(rng: () => number, position: 'linha' | 'goleiro', pity: PityState = { sinceLegendary: 0, sinceMythic: 0 }): { lineage: LineageDef; rarity: Rarity; pity: PityState } {
  let rarity = rollRarity(rng, pity);
  const order: Rarity[] = ['mitica', 'lendaria', 'epica', 'rara', 'comum'];
  let pool = allLineages().filter((l) => l.position === position && l.rarity === rarity);
  // raridade sem linhagem nessa posição: desce até achar
  for (let i = order.indexOf(rarity); !pool.length && i < order.length; i++) {
    rarity = order[i];
    pool = allLineages().filter((l) => l.position === position && l.rarity === rarity);
  }
  if (!pool.length) pool = allLineages().filter((l) => l.position === position);
  const lineage = pool[Math.floor(rng() * pool.length)];
  return { lineage, rarity: lineage.rarity, pity: updatePity(pity, lineage.rarity) };
}
