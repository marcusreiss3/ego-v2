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

/**
 * Alguém tirou só parte dos boosts? O Discord avisa quando a pessoa para de vez, mas não quando ela cai de 2 para 1:
 * só o total do servidor diminui. Compara a contagem do bot com o total e devolve quem baixa para quanto.
 * `duvida`: o total não fecha e não dá para saber de quem é (mais de um candidato, ou boost sem dono conhecido).
 */
export function conferirTotal(contas: { id: string; boosts: number }[], total: number): { baixar: { id: string; boosts: number }[]; duvida: boolean } {
  const sobra = contas.reduce((s, c) => s + c.boosts, 0) - total;
  if (!sobra) return { baixar: [], duvida: false };
  const varios = contas.filter((c) => c.boosts > 1);
  const tiraveis = varios.reduce((s, c) => s + c.boosts - 1, 0);
  // quem ainda impulsiona tem pelo menos 1
  if (sobra > 0 && sobra === tiraveis) return { baixar: varios.map((c) => ({ id: c.id, boosts: 1 })), duvida: false };
  if (sobra > 0 && sobra < tiraveis && varios.length === 1) return { baixar: [{ id: varios[0].id, boosts: varios[0].boosts - sobra }], duvida: false };
  return { baixar: [], duvida: true };
}
