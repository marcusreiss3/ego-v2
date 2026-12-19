// Recompensas de boost do servidor. Cada boost novo paga uma vez por conta (sair e voltar não paga de novo);
// enquanto o boost continua, todo mês cai um bônus por boost ativo. Tudo chega por DM de agradecimento.

import type { FreeRolls } from './codes';

export interface BoostReward {
  shards: number;
  rolls: Partial<FreeRolls>;
}

export const BOOST_RULES = {
  /** Bônus mensal por boost ativo. */
  monthlyPerBoost: 200,
  /** De quanto em quanto tempo o bônus mensal cai (contado do primeiro boost). */
  monthMs: 30 * 86_400_000,
  /** Cada boost do 3º em diante. */
  extraShards: 250,
};

/** O que o n-ésimo boost da conta paga (1º, 2º, 3º…). Somados, 2 boosts = 500 Shards + 1 giro de traço + 2 de linhagem. */
export function boostRewardFor(n: number): BoostReward {
  if (n === 1) return { shards: 250, rolls: {} };
  if (n === 2) return { shards: 250, rolls: { traco: 1, linhagem: 2 } };
  return { shards: BOOST_RULES.extraShards, rolls: {} };
}

/** Soma de recompensas. */
export function addBoostRewards(a: BoostReward, b: BoostReward): BoostReward {
  const rolls: Partial<FreeRolls> = { ...a.rolls };
  for (const [k, v] of Object.entries(b.rolls) as [keyof FreeRolls, number][]) rolls[k] = (rolls[k] ?? 0) + v;
  return { shards: a.shards + b.shards, rolls };
}
