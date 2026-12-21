// Recompensas do grind (docs/PLANO.md seções 9 e 12.3): drops por dificuldade, bônus de foco,
// sequência de vitórias, escolha 1 de 3 cartas e áreas que liberam dificuldades e treinos.

import { GEAR_SLOTS, rollItem, type GearSlot, type Item, type ItemRarity, type MaterialId, SLOTS } from './items';

export type BotDifficulty = 'facil' | 'normal' | 'dificil' | 'infernal';
export const DIFFICULTIES: BotDifficulty[] = ['facil', 'normal', 'dificil', 'infernal'];
export const DIFFICULTY_LABEL: Record<BotDifficulty, string> = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', infernal: 'Infernal' };

export interface DifficultyReward {
  coins: number;
  /** Sorteios de drop por partida (vitória soma 1). */
  rolls: number;
  rarity: Record<ItemRarity, number>;
}

export const DIFFICULTY_REWARDS: Record<BotDifficulty, DifficultyReward> = {
  facil: { coins: 40, rolls: 1, rarity: { comum: 0.72, rara: 0.26, epica: 0.02, lendaria: 0 } },
  normal: { coins: 60, rolls: 1, rarity: { comum: 0.55, rara: 0.35, epica: 0.09, lendaria: 0.01 } },
  dificil: { coins: 90, rolls: 2, rarity: { comum: 0.38, rara: 0.38, epica: 0.2, lendaria: 0.04 } },
  infernal: { coins: 130, rolls: 2, rarity: { comum: 0.22, rara: 0.38, epica: 0.3, lendaria: 0.1 } },
};

/** Primeiras partidas do dia com drop em dobro (sem trava depois). */
export const FOCUS_MATCHES_PER_DAY = 10;

/** Multiplicador de moedas pela sequência de vitórias: 1×, 1,5×, 2×, 2,5×, 3× (máximo). */
export function streakMultiplier(streak: number): number {
  return Math.min(3, 1 + 0.5 * Math.max(0, streak - 1));
}

// ---------- áreas ----------

export type Area = 'regional' | 'bluelock' | 'liganeo' | 'copa';
export const AREAS: Area[] = ['regional', 'bluelock', 'liganeo', 'copa'];
export const AREA_LABEL: Record<Area, string> = { regional: 'Regional', bluelock: 'Blue Lock', liganeo: 'Liga Neo', copa: 'Copa' };

/** Dificuldade de bot que cada área libera (o grind liberado nunca volta a trancar). */
export const DIFFICULTY_AREA: Record<BotDifficulty, Area> = { facil: 'regional', normal: 'regional', dificil: 'bluelock', infernal: 'liganeo' };
/** Nível de treino focado por área. */
export const DRILL_LEVEL_AREA: Record<1 | 2 | 3, Area> = { 1: 'regional', 2: 'bluelock', 3: 'liganeo' };
/** Maior raridade de drop por área (Regional: comum/rara; Blue Lock: épica; Liga Neo em diante: lendária). */
export const AREA_MAX_RARITY: Record<Area, ItemRarity> = { regional: 'rara', bluelock: 'epica', liganeo: 'lendaria', copa: 'lendaria' };

/**
 * Campo (arena da Activity) de cada campeonato. Só aparência: as regras e o tamanho do campo vêm do modo.
 * `lema` corre nas placas de LED.
 */
export const CAMPO_INFO: Record<Area, { nome: string; desc: string; lema: string }> = {
  regional: { nome: 'Liga Nacional', desc: 'Estádio aberto no fim da tarde', lema: 'Toda lenda começa aqui' },
  bluelock: { nome: 'Blue Lock', desc: 'Instalação fechada, sem torcida', lema: 'Só um sai como o melhor' },
  liganeo: { nome: 'Liga Neo', desc: 'A instalação evoluída, em neon', lema: 'O mundo está assistindo' },
  copa: { nome: 'Copa do Mundo', desc: 'Três anéis lotados à noite', lema: 'O mundo inteiro parou' },
};

/** O que faz o jogador chegar a cada área (mostrado onde algo está trancado). */
export const AREA_HOW: Record<Area, string> = {
  regional: 'Área inicial',
  bluelock: 'Dispute um Jogos Regionais até o fim',
  liganeo: 'Abre com a etapa Blue Lock, ainda em preparação',
  copa: 'Abre com a Liga Neo, ainda em preparação',
};

export const areaReached = (reached: Area, need: Area) => AREAS.indexOf(reached) >= AREAS.indexOf(need);

/** Vitória que vale para a missão Competitiva: no Difícil, ou na maior dificuldade que a área já liberou. */
export function countsAsHard(difficulty: BotDifficulty, area: Area): boolean {
  const top = DIFFICULTIES.filter((d) => areaReached(area, DIFFICULTY_AREA[d])).length - 1;
  return DIFFICULTIES.indexOf(difficulty) >= Math.min(DIFFICULTIES.indexOf('dificil'), top);
}
/** Treino que vale para a missão "nível 2 ou superior": nível 2, ou 1 enquanto a área não libera o 2. */
export const countsAsHighDrill = (level: 1 | 2 | 3, area: Area): boolean => level >= 2 || !areaReached(area, DRILL_LEVEL_AREA[2]);

// ---------- drops ----------

export type Drop =
  | { kind: 'item'; item: Item }
  | { kind: 'material'; material: MaterialId; qty: number; rarity: ItemRarity }
  | { kind: 'coins'; qty: number; rarity: ItemRarity };

const RANK: ItemRarity[] = ['comum', 'rara', 'epica', 'lendaria'];

export function rollItemRarity(rng: () => number, table: Record<ItemRarity, number>, max: ItemRarity = 'lendaria'): ItemRarity {
  const u = rng();
  let acc = 0;
  let got: ItemRarity = 'comum';
  for (const r of ['lendaria', 'epica', 'rara'] as ItemRarity[]) {
    acc += table[r];
    if (u < acc) { got = r; break; }
  }
  return RANK.indexOf(got) > RANK.indexOf(max) ? max : got;
}

/** Espaço sorteado: goleiro puxa luvas com mais frequência; jogador de linha nunca recebe luvas. */
export function rollSlot(rng: () => number, keeper: boolean): GearSlot {
  const pool = GEAR_SLOTS.filter((s) => keeper || !SLOTS[s].keeperOnly);
  if (keeper && rng() < 0.35) return 'luvas';
  return pool[Math.floor(rng() * pool.length)];
}

/** Um drop: 30% equipamento, 45% material do espaço, 15% essência, 10% fragmentos. */
export function rollDrop(rng: () => number, rarity: ItemRarity, keeper: boolean, preferMaterial?: MaterialId): Drop {
  const u = rng();
  if (u < 0.3) return { kind: 'item', item: rollItem(rng, rollSlot(rng, keeper), rarity) };
  const tier = RANK.indexOf(rarity);
  if (u < 0.75) {
    const material = preferMaterial ?? SLOTS[rollSlot(rng, keeper)].material;
    return { kind: 'material', material, qty: 1 + tier + Math.floor(rng() * 3), rarity };
  }
  if (u < 0.9) return { kind: 'material', material: `essencia_${rarity}` as MaterialId, qty: 1, rarity };
  return { kind: 'material', material: 'fragmento', qty: 2 + tier * 2 + Math.floor(rng() * 3), rarity };
}

export interface MatchRewardInput {
  difficulty: BotDifficulty;
  result: 'win' | 'draw' | 'loss';
  goals: number;
  keeper: boolean;
  /** Partidas já jogadas hoje (antes desta). */
  matchesToday: number;
  /** Sequência de vitórias contando esta partida. */
  streak: number;
  area: Area;
}

export interface MatchReward {
  coins: number;
  drops: Drop[];
  focus: boolean;
  streakMult: number;
  /** 3 cartas viradas para baixo: o jogador escolhe 1. */
  cards: Drop[];
}

/** Recompensa de uma partida de treino contra bots. */
export function matchReward(rng: () => number, i: MatchRewardInput): MatchReward {
  const t = DIFFICULTY_REWARDS[i.difficulty];
  const max = AREA_MAX_RARITY[i.area];
  const focus = i.matchesToday < FOCUS_MATCHES_PER_DAY;
  const streakMult = i.result === 'win' ? streakMultiplier(i.streak) : 1;
  const resMult = i.result === 'win' ? 1 : i.result === 'draw' ? 0.75 : 0.5;
  const coins = Math.round((t.coins * resMult + i.goals * 5) * streakMult);
  const rolls = (t.rolls + (i.result === 'win' ? 1 : 0)) * (focus ? 2 : 1);
  const drops: Drop[] = [];
  for (let k = 0; k < rolls; k++) drops.push(rollDrop(rng, rollItemRarity(rng, t.rarity, max), i.keeper));
  // cartas: um degrau de raridade melhor que a tabela da dificuldade
  const better = shiftTable(t.rarity);
  const cards: Drop[] = [0, 1, 2].map(() => {
    const r = rollItemRarity(rng, better, max);
    return rng() < 0.25 ? { kind: 'coins', qty: Math.round(t.coins * (1 + RANK.indexOf(r))), rarity: r } : rollDrop(rng, r, i.keeper);
  });
  return { coins, drops, focus, streakMult, cards };
}

function shiftTable(t: Record<ItemRarity, number>): Record<ItemRarity, number> {
  return { comum: 0, rara: t.comum * 0.7 + t.rara * 0.6, epica: t.rara * 0.4 + t.epica + t.comum * 0.3, lendaria: t.lendaria * 1.5 };
}

/** Recompensa de partida entre jogadores (sem equipamento; moeda e XP). */
export function friendlyReward(result: 'win' | 'draw' | 'loss', goals: number): { coins: number } {
  return { coins: Math.round((result === 'win' ? 70 : result === 'draw' ? 50 : 35) + goals * 5) };
}
