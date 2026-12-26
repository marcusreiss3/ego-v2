// Recompensas de quem usa a tag do servidor ao lado do nome. Conta em dias seguidos. Ao completar a última marca (30 dias)
// a volta fecha e todas as marcas valem de novo: 32, 37, 44… Dentro de uma volta cada marca paga uma vez só, mesmo que a
// pessoa tire a tag e recomece: sem isso, tirar e pôr a cada 2 dias renderia mais do que usar sempre.

import { addBoostRewards, type BoostReward } from './boost';

const DAY = 86_400_000;

export const TAG_RULES = {
  dayMs: DAY,
  /** Ficou sem a tag por até este tempo: a sequência continua. */
  graceMs: DAY,
};

/** Marcas em dias seguidos, da menor para a maior. A última fecha a volta. */
export const TAG_MARKS: { days: number; reward: BoostReward }[] = [
  { days: 2, reward: { shards: 0, rolls: { linhagem: 1 } } },
  { days: 7, reward: { shards: 50, rolls: { linhagem: 1 } } },
  { days: 14, reward: { shards: 75, rolls: { flow: 1 } } },
  { days: 21, reward: { shards: 100, rolls: { linhagem: 1 } } },
  { days: 30, reward: { shards: 150, rolls: { linhagem: 2, traco: 1 } } },
];

/** Dias de uma volta completa. */
export const TAG_LAP_DAYS = TAG_MARKS.at(-1)!.days;

export interface TagProgress {
  /** Maior marca já paga na volta atual (0 = nenhuma). */
  paid: number;
  /** Voltas fechadas na sequência atual. */
  laps: number;
}

/** Próxima recompensa: em quantos dias seguidos cai e o que dá. */
export function tagNext(p: TagProgress): { days: number; reward: BoostReward } {
  const m = TAG_MARKS.find((x) => x.days > p.paid)!;
  return { days: p.laps * TAG_LAP_DAYS + m.days, reward: m.reward };
}

/** O que `days` dias seguidos pagam agora. null = nada novo. */
export function tagDue(p: TagProgress, days: number): (TagProgress & { reward: BoostReward }) | null {
  let { paid, laps } = p;
  let reward: BoostReward | null = null;
  for (let next = tagNext(p); next.days <= days; next = tagNext({ paid, laps })) {
    reward = addBoostRewards(reward ?? { shards: 0, rolls: {} }, next.reward);
    paid = next.days - laps * TAG_LAP_DAYS;
    if (paid === TAG_LAP_DAYS) {
      paid = 0;
      laps++;
    }
  }
  return reward && { paid, laps, reward };
}
