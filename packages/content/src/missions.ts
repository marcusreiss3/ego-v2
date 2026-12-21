// Missões (diárias e semanais) e check-in. Todas as definições e recompensas ficam aqui:
// o banco só guarda o progresso de cada jogador por período (dia, semana ou "para sempre").
//
// Diárias: Narrativa + Treinamento + Campo (sorteada do grupo de campo, ou fixada pela staff) + bônus.
// Semanais: Narrativa + Campo (grupo semanal) + Competitiva + bônus.
// Integração: uma vez por jogador, para quem está começando.

import type { MaterialId } from './items';
import { RP_CONFIG } from './progress';

/** Contadores que alimentam as missões. Vêm de dados reais: mensagens de RP, treinos e estatísticas do motor. */
export type MissionStat =
  | 'rpMessages'
  | 'trainings'
  | 'trainingsL2'
  | 'matches'
  | 'wins'
  | 'hardWins'
  | 'goals'
  | 'assists'
  | 'passes'
  | 'dribbles'
  | 'tackles'
  | 'saves'
  | 'actions'
  | 'competitive'
  | 'missions';

export type MissionPeriod = 'daily' | 'weekly';
export type MissionCategory = 'narrativa' | 'treinamento' | 'campo' | 'competitiva' | 'bonus';

export interface MissionDef {
  id: string;
  name: string;
  /** Objetivo, como aparece no /missoes. */
  desc: string;
  category: MissionCategory;
  period: MissionPeriod;
  stat: MissionStat;
  goal: number;
  /** XP de personagem. */
  xp: number;
  coins: number;
  materials?: Partial<Record<MaterialId, number>>;
  /** Unidade para "Falta: N …" (singular, plural). */
  unit: [string, string];
  /** Ícone (assets/icons, sem extensão). */
  icon: string;
  /** Só aparece para goleiro / só para linha. */
  position?: 'linha' | 'goleiro';
}

const d = (m: Omit<MissionDef, 'period'>): MissionDef => ({ ...m, period: 'daily' });
const w = (m: Omit<MissionDef, 'period'>): MissionDef => ({ ...m, period: 'weekly' });

// ---------- diárias ----------

export const DAILY_NARRATIVE = d({ id: 'd_narrativa', name: 'Narrativa', desc: 'Mande 5 mensagens nos canais de RP.', category: 'narrativa', stat: 'rpMessages', goal: 5, xp: 125, coins: 80, unit: ['mensagem', 'mensagens'], icon: 'faixa' });
export const DAILY_TRAINING = d({ id: 'd_treino', name: 'Treinamento', desc: `Faça um treino focado na Activity ou mande ${RP_CONFIG.trainingMessages} mensagens de RP no dia.`, category: 'treinamento', stat: 'trainings', goal: 1, xp: 125, coins: 60, materials: { fragmento: 2 }, unit: ['treinamento', 'treinamentos'], icon: 'treino' });

/** Objetivos esportivos da missão diária de Campo (o mesmo grupo que existia nas missões antigas, agora com XP). */
export const FIELD_DAILY_POOL: MissionDef[] = [
  d({ id: 'd_jogar3', name: 'Campo', desc: 'Jogue 3 partidas na Activity.', category: 'campo', stat: 'matches', goal: 3, xp: 125, coins: 80, unit: ['partida', 'partidas'], icon: 'apito' }),
  d({ id: 'd_vencer1', name: 'Campo', desc: 'Vença 1 partida na Activity.', category: 'campo', stat: 'wins', goal: 1, xp: 125, coins: 100, unit: ['vitória', 'vitórias'], icon: 'trofeu-regional' }),
  d({ id: 'd_gol2', name: 'Campo', desc: 'Marque 2 gols em partidas na Activity.', category: 'campo', stat: 'goals', goal: 2, xp: 125, coins: 60, materials: { travas: 3 }, unit: ['gol', 'gols'], icon: 'bola', position: 'linha' }),
  d({ id: 'd_assist2', name: 'Campo', desc: 'Dê 2 assistências em partidas na Activity.', category: 'campo', stat: 'assists', goal: 2, xp: 125, coins: 80, materials: { tecido: 3 }, unit: ['assistência', 'assistências'], icon: 'acao-passe', position: 'linha' }),
  d({ id: 'd_passe15', name: 'Campo', desc: 'Acerte 15 passes em partidas na Activity.', category: 'campo', stat: 'passes', goal: 15, xp: 125, coins: 60, materials: { tecido: 3 }, unit: ['passe', 'passes'], icon: 'acao-passe' }),
  d({ id: 'd_drible5', name: 'Campo', desc: 'Acerte 5 dribles em partidas na Activity.', category: 'campo', stat: 'dribbles', goal: 5, xp: 125, coins: 80, unit: ['drible', 'dribles'], icon: 'acao-drible', position: 'linha' }),
  d({ id: 'd_desarme4', name: 'Campo', desc: 'Faça 4 desarmes em partidas na Activity.', category: 'campo', stat: 'tackles', goal: 4, xp: 125, coins: 60, materials: { couro: 3 }, unit: ['desarme', 'desarmes'], icon: 'acao-desarme', position: 'linha' }),
  d({ id: 'd_defesa4', name: 'Campo', desc: 'Faça 4 defesas em partidas na Activity.', category: 'campo', stat: 'saves', goal: 4, xp: 125, coins: 80, materials: { couro: 3 }, unit: ['defesa', 'defesas'], icon: 'luvas-goleiro', position: 'goleiro' }),
  d({ id: 'd_acoes20', name: 'Campo', desc: 'Some 20 ações certas (passes, dribles, desarmes, interceptações e defesas) em partidas.', category: 'campo', stat: 'actions', goal: 20, xp: 125, coins: 80, unit: ['ação', 'ações'], icon: 'acao-chute' }),
];

export const DAILY_BONUS = d({ id: 'd_bonus', name: 'Bônus diário', desc: 'Complete as três missões diárias.', category: 'bonus', stat: 'missions', goal: 3, xp: 125, coins: 100, materials: { fragmento: 2 }, unit: ['missão', 'missões'], icon: 'bau' });

// ---------- semanais ----------

export const WEEKLY_NARRATIVE = w({ id: 'w_narrativa', name: 'Narrativa', desc: 'Mande 30 mensagens nos canais de RP.', category: 'narrativa', stat: 'rpMessages', goal: 30, xp: 500, coins: 300, unit: ['mensagem', 'mensagens'], icon: 'faixa' });

/** Desafios esportivos semanais (sorteados por semana, ou fixados pela staff). */
export const FIELD_WEEKLY_POOL: MissionDef[] = [
  w({ id: 'w_vencer10', name: 'Campo', desc: 'Vença 10 partidas na Activity.', category: 'campo', stat: 'wins', goal: 10, xp: 500, coins: 400, materials: { fragmento: 6 }, unit: ['vitória', 'vitórias'], icon: 'trofeu-regional' }),
  w({ id: 'w_treino3', name: 'Campo', desc: 'Complete 3 treinos focados de nível 2 ou 3 (na área Regional, o nível 1 vale).', category: 'campo', stat: 'trainingsL2', goal: 3, xp: 500, coins: 300, materials: { essencia_rara: 1 }, unit: ['treino', 'treinos'], icon: 'treino' }),
  w({ id: 'w_gol10', name: 'Campo', desc: 'Marque 10 gols em partidas na Activity.', category: 'campo', stat: 'goals', goal: 10, xp: 500, coins: 350, materials: { travas: 6 }, unit: ['gol', 'gols'], icon: 'bola', position: 'linha' }),
  w({ id: 'w_defesa15', name: 'Campo', desc: 'Faça 15 defesas em partidas na Activity.', category: 'campo', stat: 'saves', goal: 15, xp: 500, coins: 350, materials: { couro: 6 }, unit: ['defesa', 'defesas'], icon: 'luvas-goleiro', position: 'goleiro' }),
];

/** Competitiva: evento oficial elegível OU vitória no Difícil/Infernal quando não houver evento. */
export const WEEKLY_COMPETITIVE = w({ id: 'w_competitiva', name: 'Competitiva', desc: 'Dispute um evento oficial ou vença bots no Difícil ou acima (na área Regional, o Normal vale).', category: 'competitiva', stat: 'competitive', goal: 1, xp: 500, coins: 400, materials: { essencia_rara: 1 }, unit: ['desafio', 'desafios'], icon: 'trofeu-copa' });

export const WEEKLY_BONUS = w({ id: 'w_bonus', name: 'Bônus semanal', desc: 'Complete as três missões semanais.', category: 'bonus', stat: 'missions', goal: 3, xp: 700, coins: 600, materials: { essencia_epica: 1 }, unit: ['missão', 'missões'], icon: 'bau' });

/** Todas as definições, por id. */
export const MISSION_DEFS: Record<string, MissionDef> = Object.fromEntries(
  [DAILY_NARRATIVE, DAILY_TRAINING, ...FIELD_DAILY_POOL, DAILY_BONUS, WEEKLY_NARRATIVE, ...FIELD_WEEKLY_POOL, WEEKLY_COMPETITIVE, WEEKLY_BONUS].map((m) => [m.id, m]),
);

export const getMission = (id: string): MissionDef | undefined => MISSION_DEFS[id];

function hash(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  return h >>> 0;
}

function pick(pool: MissionDef[], seed: string, position: 'linha' | 'goleiro', forced?: string | null): MissionDef {
  const ok = pool.filter((m) => !m.position || m.position === position);
  const f = forced ? ok.find((m) => m.id === forced) : undefined;
  return f ?? ok[hash(seed) % ok.length];
}

/** Missões do período para o jogador (sempre as mesmas no mesmo dia/semana). O bônus vem por último. */
export function missionsFor(period: MissionPeriod, key: string, discordId: string, position: 'linha' | 'goleiro', forced: { field?: string | null } = {}): MissionDef[] {
  if (period === 'daily') return [DAILY_NARRATIVE, DAILY_TRAINING, pick(FIELD_DAILY_POOL, `${key}:${discordId}`, position, forced.field), DAILY_BONUS];
  return [WEEKLY_NARRATIVE, pick(FIELD_WEEKLY_POOL, `w${key}:${discordId}`, position, forced.field), WEEKLY_COMPETITIVE, WEEKLY_BONUS];
}

/** Missões do dia (sem o bônus). Mantido para quem só precisa da lista. */
export function dailyMissions(day: string, discordId: string, position: 'linha' | 'goleiro'): MissionDef[] {
  return missionsFor('daily', day, discordId, position).filter((m) => m.category !== 'bonus');
}

export const CHECKIN_REWARD = { coins: 50, materials: { fragmento: 2 } as Partial<Record<MaterialId, number>> };

// ---------- giro de linhagem ----------

export const SPIN_COST = 500;
/** 10 giros de uma vez custam 9. */
export const SPIN10_COST = SPIN_COST * 9;
/** Cópias além da primeira viram Ressonância (máximo 5). */
export const MAX_RESONANCE = 5;
