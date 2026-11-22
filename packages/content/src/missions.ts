// Missões diárias e check-in (docs/PLANO.md seção 11: calendário diário).
// 3 missões por dia, sorteadas do grupo abaixo com semente (dia + jogador): todo mundo vê as suas, fixas no dia.

import type { MaterialId } from './items';

export type MissionStat = 'matches' | 'wins' | 'hardWins' | 'goals' | 'passes' | 'dribbles' | 'tackles' | 'saves' | 'drills';

export interface MissionDef {
  id: string;
  label: string;
  stat: MissionStat;
  goal: number;
  coins: number;
  materials?: Partial<Record<MaterialId, number>>;
  /** Só aparece para goleiro / só para linha. */
  position?: 'linha' | 'goleiro';
}

export const MISSION_POOL: MissionDef[] = [
  { id: 'jogar3', label: 'Jogue 3 partidas', stat: 'matches', goal: 3, coins: 80 },
  { id: 'vencer1', label: 'Vença 1 partida contra bots', stat: 'wins', goal: 1, coins: 100 },
  { id: 'vencer3', label: 'Vença 3 partidas contra bots', stat: 'wins', goal: 3, coins: 200, materials: { fragmento: 4 } },
  { id: 'dificil', label: 'Vença no Difícil ou no Infernal', stat: 'hardWins', goal: 1, coins: 150, materials: { essencia_rara: 1 } },
  { id: 'gol2', label: 'Marque 2 gols', stat: 'goals', goal: 2, coins: 60, materials: { travas: 3 }, position: 'linha' },
  { id: 'passe15', label: 'Acerte 15 passes', stat: 'passes', goal: 15, coins: 60, materials: { tecido: 3 } },
  { id: 'drible5', label: 'Acerte 5 dribles', stat: 'dribbles', goal: 5, coins: 80, position: 'linha' },
  { id: 'desarme4', label: 'Faça 4 desarmes', stat: 'tackles', goal: 4, coins: 60, materials: { couro: 3 }, position: 'linha' },
  { id: 'defesa4', label: 'Faça 4 defesas', stat: 'saves', goal: 4, coins: 80, materials: { couro: 3 }, position: 'goleiro' },
  { id: 'treino2', label: 'Complete 2 treinos focados', stat: 'drills', goal: 2, coins: 50, materials: { fragmento: 3 } },
];

export const MISSIONS_PER_DAY = 3;
export const CHECKIN_REWARD = { coins: 50, materials: { fragmento: 2 } as Partial<Record<MaterialId, number>> };

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Missões do dia para o jogador (sempre as mesmas no mesmo dia). */
export function dailyMissions(day: string, discordId: string, position: 'linha' | 'goleiro'): MissionDef[] {
  const pool = MISSION_POOL.filter((m) => !m.position || m.position === position);
  let s = hash(`${day}:${discordId}`);
  const rng = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out: MissionDef[] = [];
  const left = [...pool];
  while (out.length < MISSIONS_PER_DAY && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
  return out;
}

// ---------- giro de linhagem ----------

export const SPIN_COST = 500;
/** 10 giros de uma vez custam 9. */
export const SPIN10_COST = SPIN_COST * 9;
/** Cópias além da primeira viram Ressonância (máximo 5). */
export const MAX_RESONANCE = 5;
