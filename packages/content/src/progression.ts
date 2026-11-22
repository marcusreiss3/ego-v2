// Progressão do jogador e giro de linhagem (docs/PLANO.md seções 5 e 6.4).

import { allLineages } from './registry';
import type { LineageDef } from './techniques';
import type { Rarity } from './types';

export const MAX_LEVEL = 50;

/** XP para passar do nível `level` para o seguinte. */
export function xpToNext(level: number): number {
  return 100 + 40 * (Math.max(1, level) - 1);
}

export interface MatchStatsLike {
  goals: number;
  assists: number;
  passesOk: number;
  dribblesOk: number;
  tacklesOk: number;
  interceptions: number;
  saves: number;
}

/** XP de uma partida: jogar, resultado e o que fez em campo. */
export function matchXp(st: MatchStatsLike, result: 'win' | 'draw' | 'loss'): number {
  const res = result === 'win' ? 40 : result === 'draw' ? 15 : 0;
  return 40 + res + st.goals * 25 + st.assists * 15 + st.passesOk + st.dribblesOk * 3 + st.tacklesOk * 4 + st.interceptions * 4 + st.saves * 6;
}

/** Soma XP e sobe de nível quantas vezes der. */
export function addXp(level: number, xp: number, gained: number): { level: number; xp: number; levelsUp: number } {
  let lv = level, x = xp + gained, up = 0;
  while (lv < MAX_LEVEL && x >= xpToNext(lv)) {
    x -= xpToNext(lv);
    lv++;
    up++;
  }
  if (lv >= MAX_LEVEL) x = 0;
  return { level: lv, xp: x, levelsUp: up };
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
export const LINEAGE_SLOT_LEVELS = [1, 10, 30];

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
