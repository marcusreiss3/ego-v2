// Recompensas de quem usa a tag do servidor ao lado do nome. Conta em dias seguidos. Cada marca paga uma vez por conta
// (tirar e voltar não paga de novo); depois da última, cai um bônus a cada 30 dias seguidos.

import { addBoostRewards, type BoostReward } from './boost';

const DAY = 86_400_000;

export const TAG_RULES = {
  dayMs: DAY,
  /** Ficou sem a tag por até este tempo: a sequência continua. */
  graceMs: DAY,
  /** Bônus a cada tantos dias seguidos, depois da última marca. */
  cycleDays: 30,
  cycleReward: { shards: 100, rolls: { linhagem: 1 } } as BoostReward,
};

/** Marcas em dias seguidos, da menor para a maior. A última cai no fim do primeiro ciclo. */
export const TAG_MARKS: { days: number; reward: BoostReward }[] = [
  { days: 2, reward: { shards: 0, rolls: { linhagem: 1 } } },
  { days: 7, reward: { shards: 50, rolls: { linhagem: 1 } } },
  { days: 14, reward: { shards: 75, rolls: { flow: 1 } } },
  { days: 30, reward: { shards: 150, rolls: { linhagem: 2, traco: 1 } } },
];

export interface TagProgress {
  /** Maior marca já paga à conta (0 = nenhuma). */
  paid: number;
  /** Ciclos de 30 dias já fechados na sequência atual. */
  cycles: number;
}

/** O que `days` dias seguidos pagam agora. null = nada novo. Um bônus de ciclo por vez, mesmo com o bot parado por meses. */
export function tagDue(p: TagProgress, days: number): (TagProgress & { reward: BoostReward }) | null {
  const marks = TAG_MARKS.filter((m) => m.days > p.paid && m.days <= days);
  const cycles = Math.max(p.cycles, Math.floor(days / TAG_RULES.cycleDays));
  const last = TAG_MARKS.at(-1)!.days;
  // a marca de 30 dias é a recompensa do primeiro ciclo: não soma com o bônus
  const bonus = cycles > p.cycles && p.paid >= last;
  if (!marks.length && !bonus) return null;
  let reward: BoostReward = { shards: 0, rolls: {} };
  for (const m of marks) reward = addBoostRewards(reward, m.reward);
  if (bonus) reward = addBoostRewards(reward, TAG_RULES.cycleReward);
  return { paid: marks.at(-1)?.days ?? p.paid, cycles, reward };
}

/** Próxima recompensa: em quantos dias seguidos cai e o que dá. */
export function tagNext(p: TagProgress): { days: number; reward: BoostReward } {
  return TAG_MARKS.find((m) => m.days > p.paid) ?? { days: (p.cycles + 1) * TAG_RULES.cycleDays, reward: TAG_RULES.cycleReward };
}
