// Passe de Batalha: temporada com 50 níveis e duas trilhas (gratuita e premium) no mesmo progresso.
//
// - Temporada = nome, início, fim, preço premium (Ego Shards), faixas de XP, recompensas por nível/trilha e dias de
//   resgate depois do fim. Fica em RASCUNHO até estar completa e a staff publicar (/admin passe-*).
// - XP do passe é separado do XP de personagem: sai dos eventos de progressão que o jogo já registra
//   (partida, treino, mensagem de RP, missão, evento oficial). Quanto cada atividade vale fica no servidor (PASS_XP_DEFAULT,
//   editável por /admin passe-xp).
// - Recompensas usam os tipos que a economia e o inventário já entregam: moedas, Ego Shards, materiais,
//   equipamento (sorteado na raridade dada), XP de personagem, giro grátis (linhagem, Flow ou traço), Flow exclusivo e visual.

import { getCosmetic } from './premium';
import { getFlow } from './flows';
import { FREE_ROLL_KINDS, FREE_ROLL_LABEL, type FreeRolls } from './codes';
import { GEAR_SLOTS, MATERIAL_LABEL, type GearSlot, type ItemRarity, type MaterialId } from './items';

export const PASS_LEVELS = 50;

export type PassTrack = 'free' | 'premium';
export const PASS_TRACK_LABEL: Record<PassTrack, string> = { free: 'Gratuita', premium: 'Premium' };

export type PassReward =
  | { type: 'moedas'; amount: number }
  | { type: 'shards'; amount: number }
  | { type: 'material'; material: MaterialId; amount: number }
  | { type: 'item'; rarity: ItemRarity; slot?: GearSlot }
  | { type: 'xp'; amount: number }
  | { type: 'giro'; kind: keyof FreeRolls; amount: number }
  | { type: 'flow'; id: string }
  | { type: 'cosmetico'; id: string };

export const PASS_REWARD_TYPES: PassReward['type'][] = ['moedas', 'shards', 'material', 'item', 'xp', 'giro', 'flow', 'cosmetico'];

/** XP para ir de um nível ao seguinte, por faixa (`upTo` = último nível de partida da faixa). */
export interface PassXpBand {
  upTo: number;
  xp: number;
}

export interface PassSeasonData {
  name: string;
  /** Início e fim (epoch ms). */
  startsAt: number;
  endsAt: number;
  /** Preço da trilha premium em Ego Shards (proposta inicial 550, confirmar antes de publicar). */
  premiumPrice: number;
  xpBands: PassXpBand[];
  /** Recompensa por nível (1..50) e trilha. Nível sem recompensa na gratuita é permitido; na premium, não. */
  rewards: { free: Record<string, PassReward | null>; premium: Record<string, PassReward | null> };
  /** Dias para resgatar o que já foi desbloqueado depois do fim. */
  claimDays: number;
}

export type PassSeasonStatus = 'rascunho' | 'publicada';

export const PASS_LIMITS = {
  premiumPrice: 100_000,
  bandXp: 100_000,
  claimDays: 60,
  coins: 1_000_000,
  shards: 10_000,
  material: 10_000,
  xp: 100_000,
  giros: 100,
} as const;

export const PASS_DEFAULT_PRICE = 550;
export const PASS_DEFAULT_BANDS: PassXpBand[] = [
  { upTo: 10, xp: 400 },
  { upTo: 30, xp: 600 },
  { upTo: 49, xp: 800 },
];
export const PASS_DEFAULT_CLAIM_DAYS = 7;

/** XP do passe por atividade (chaves = tipo do evento de progressão). */
export interface PassXpConfig {
  /** Partida da Activity (bots ou jogadores). */
  partida: number;
  /** Extra por vitória numa partida. */
  vitoria: number;
  /** Partida oficial de evento. */
  'partida-oficial': number;
  /** Treino focado da Activity ou treino do dia pelo RP. */
  treino: number;
  /** Mensagem de RP paga. */
  'rp-mensagem': number;
  /** Participação em evento oficial registrada. */
  evento: number;
  /** Missão diária concluída (inclui a bônus). */
  'missao-diaria': number;
  /** Missão semanal concluída (inclui a bônus). */
  'missao-semanal': number;
}

export const PASS_XP_LABEL: Record<keyof PassXpConfig, string> = {
  partida: 'Partida',
  vitoria: 'Vitória (extra)',
  'partida-oficial': 'Partida oficial',
  treino: 'Treino',
  'rp-mensagem': 'Mensagem de RP',
  evento: 'Evento oficial',
  'missao-diaria': 'Missão diária',
  'missao-semanal': 'Missão semanal',
};

export const PASS_XP_DEFAULT: PassXpConfig = {
  partida: 60,
  vitoria: 30,
  'partida-oficial': 120,
  treino: 40,
  'rp-mensagem': 8,
  evento: 120,
  'missao-diaria': 80,
  'missao-semanal': 250,
};

/** XP do passe para um evento de progressão (0 = não conta). */
export function passXpFor(cfg: PassXpConfig, kind: string, stats: Record<string, number | undefined> = {}): number {
  switch (kind) {
    case 'partida':
      return cfg.partida + (stats.wins ? cfg.vitoria : 0);
    case 'partida-oficial':
    case 'treino':
    case 'rp-mensagem':
    case 'evento':
    case 'missao-diaria':
    case 'missao-semanal':
      return cfg[kind];
    default:
      return 0;
  }
}

/** XP para sair do nível `lv` (1..49) e chegar ao seguinte. */
export function passStepXp(bands: PassXpBand[], lv: number): number {
  const sorted = [...bands].sort((a, b) => a.upTo - b.upTo);
  return (sorted.find((b) => lv <= b.upTo) ?? sorted[sorted.length - 1])?.xp ?? 0;
}

/** XP acumulado para chegar ao nível `lv` (nível 1 = 0). */
export function passXpForLevel(bands: PassXpBand[], lv: number): number {
  let t = 0;
  for (let l = 1; l < Math.min(lv, PASS_LEVELS); l++) t += passStepXp(bands, l);
  return t;
}

/** Nível e progresso a partir do XP acumulado (para no 50). */
export function passLevelOf(bands: PassXpBand[], xp: number): { level: number; into: number; need: number; max: boolean } {
  let lv = 1;
  let acc = 0;
  while (lv < PASS_LEVELS) {
    const step = passStepXp(bands, lv);
    if (step <= 0 || xp < acc + step) return { level: lv, into: xp - acc, need: step, max: false };
    acc += step;
    lv++;
  }
  return { level: PASS_LEVELS, into: 0, need: 0, max: true };
}

const MATERIALS = new Set(Object.keys(MATERIAL_LABEL));
const RARITIES: ItemRarity[] = ['comum', 'rara', 'epica', 'lendaria'];
const posInt = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= max;

/** Confere uma recompensa (null = válida). */
export function passRewardProblem(r: unknown): string | null {
  const x = r as PassReward;
  if (!x || typeof x !== 'object') return 'recompensa vazia';
  switch (x.type) {
    case 'moedas':
      return posInt(x.amount, PASS_LIMITS.coins) ? null : 'moedas: quantidade inválida';
    case 'shards':
      return posInt(x.amount, PASS_LIMITS.shards) ? null : 'Shards: quantidade inválida';
    case 'xp':
      return posInt(x.amount, PASS_LIMITS.xp) ? null : 'XP: quantidade inválida';
    case 'giro':
      if (!(FREE_ROLL_KINDS as readonly string[]).includes(x.kind)) return `giro "${x.kind}" não existe (linhagem, flow ou traco)`;
      return posInt(x.amount, PASS_LIMITS.giros) ? null : 'giro: quantidade inválida';
    case 'material':
      if (!MATERIALS.has(x.material)) return `material "${x.material}" não existe`;
      return posInt(x.amount, PASS_LIMITS.material) ? null : 'material: quantidade inválida';
    case 'item':
      if (!RARITIES.includes(x.rarity)) return `raridade "${x.rarity}" inválida`;
      return x.slot && !GEAR_SLOTS.includes(x.slot) ? `espaço "${x.slot}" inválido` : null;
    case 'flow': {
      const f = getFlow(x.id);
      return f ? null : `Flow "${x.id}" não existe`;
    }
    case 'cosmetico': {
      const c = getCosmetic(x.id);
      if (!c) return `visual "${x.id}" não existe`;
      return c.live ? null : `${c.name} ainda está em produção`;
    }
    default:
      return `tipo "${(x as { type: string }).type}" não existe`;
  }
}

/** O que falta para a temporada poder ser publicada (lista vazia = completa). */
export function passSeasonProblems(s: PassSeasonData): string[] {
  const out: string[] = [];
  if (!s.name?.trim()) out.push('falta o nome');
  if (!Number.isFinite(s.startsAt) || !Number.isFinite(s.endsAt) || s.endsAt <= s.startsAt) out.push('datas inválidas (o fim precisa ser depois do início)');
  if (!posInt(s.premiumPrice, PASS_LIMITS.premiumPrice)) out.push('preço premium inválido');
  if (!s.xpBands?.length || s.xpBands.some((b) => !posInt(b.xp, PASS_LIMITS.bandXp) || !posInt(b.upTo, PASS_LEVELS))) out.push('faixas de XP inválidas');
  else if (Math.max(...s.xpBands.map((b) => b.upTo)) < PASS_LEVELS - 1) out.push(`as faixas de XP precisam cobrir até o nível ${PASS_LEVELS - 1}`);
  if (!Number.isInteger(s.claimDays) || s.claimDays < 0 || s.claimDays > PASS_LIMITS.claimDays) out.push('dias de resgate inválidos');
  const missing: number[] = [];
  let free = 0;
  for (let lv = 1; lv <= PASS_LEVELS; lv++) {
    const p = s.rewards?.premium?.[lv];
    if (!p) missing.push(lv);
    else {
      const e = passRewardProblem(p);
      if (e) out.push(`premium nível ${lv}: ${e}`);
    }
    const f = s.rewards?.free?.[lv];
    if (f) {
      free++;
      const e = passRewardProblem(f);
      if (e) out.push(`gratuita nível ${lv}: ${e}`);
    }
  }
  if (missing.length) out.push(`trilha premium sem recompensa nos níveis ${compactLevels(missing)}`);
  if (!free) out.push('a trilha gratuita não tem nenhuma recompensa');
  return out;
}

/** "1-3, 7, 9-10". */
export function compactLevels(ls: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ls.length; i++) {
    let j = i;
    while (j + 1 < ls.length && ls[j + 1] === ls[j] + 1) j++;
    out.push(i === j ? String(ls[i]) : `${ls[i]}-${ls[j]}`);
    i = j;
  }
  return out.join(', ');
}

const RARITY_NAME: Record<ItemRarity, string> = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária' };

/** Texto curto da recompensa (site e bot). */
export function passRewardLabel(r: PassReward | null | undefined): string {
  if (!r) return '—';
  const n = (v: number) => v.toLocaleString('pt-BR');
  switch (r.type) {
    case 'moedas':
      return `${n(r.amount)} moedas`;
    case 'shards':
      return `${n(r.amount)} Ego Shards`;
    case 'xp':
      return `${n(r.amount)} XP de personagem`;
    case 'giro':
      return `${n(r.amount)} ${FREE_ROLL_LABEL[r.kind][r.amount === 1 ? 'one' : 'many']}`;
    case 'material':
      return `${n(r.amount)}× ${MATERIAL_LABEL[r.material] ?? r.material}`;
    case 'item':
      return `Equipamento ${RARITY_NAME[r.rarity] ?? r.rarity}${r.slot ? ` (${r.slot})` : ''}`;
    case 'flow':
      return `Flow: ${getFlow(r.id)?.name ?? r.id}`;
    case 'cosmetico':
      return getCosmetic(r.id)?.name ?? r.id;
  }
}

/** Ícone (nome do glifo do site / emoji do bot) por tipo de recompensa. */
export const PASS_REWARD_ICON: Record<PassReward['type'], string> = {
  moedas: 'moeda-jogo',
  shards: 'moeda-premium',
  xp: 'xp',
  giro: 'giro',
  material: 'bau',
  item: 'chuteira',
  flow: 'fluxo',
  cosmetico: 'loja',
};

/** Ícone do giro grátis por tipo (o mesmo do /codigo e do boost). */
export const FREE_ROLL_ICON: Record<keyof FreeRolls, string> = { linhagem: 'giro', flow: 'fluxo', traco: 'ficha-traco' };
/** Nome curto do giro, para caber na célula do passe. */
export const FREE_ROLL_SHORT: Record<keyof FreeRolls, string> = { linhagem: 'Linhagem', flow: 'Flow', traco: 'Traço' };
