// Ficha de jogo: formato, normalização de fichas antigas e regras de atributos/nível que não dependem do banco.
//
// Atributos: o banco guarda `spent` (pontos distribuídos pelo jogador) e `trained` (treinamento especializado);
// `attrs` é sempre o valor efetivo = min(teto, 3 + trained + spent), recalculado em `syncDerived`.
// Nível: o banco guarda `xpTotal` (fonte de verdade); `level` e `xp` (progresso no nível) são derivados.

import {
  attrPointsAt,
  autoBuy,
  fillLoadout,
  getLineage,
  levelFromXp,
  nodesForTechs,
  rarityPointsAt,
  talentBonuses,
  techsFromTree,
  xpForLevel,
  xpToNext,
  emptyFreeRolls,
  type FreeRolls,
  type Area,
  type AttrKey,
  type Attrs,
  type GearSlot,
  type MaterialId,
  type MissionStat,
  type PityState,
} from '@ego/content';
import type { Sex } from './ficha';
import { dayKey } from './time';

/** Dados de roleplay vindos da ficha aprovada. */
export interface CharacterProfile {
  age: number;
  sex: Sex;
  appearance: { character: string; work: string };
}

/** Uma configuração salva (espaço de build). Pontos treinados NÃO fazem parte: ficam com o personagem. */
export interface BuildSnapshot {
  lineages: string[];
  spent: Attrs;
  tree: string[];
  loadout: string[];
  autoAttrs: boolean;
  autoTree: boolean;
  savedAt: number;
}

export interface CharacterRow {
  discordId: string;
  name: string;
  position: 'linha' | 'goleiro';
  /** Derivado de `xpTotal`. */
  level: number;
  /** Progresso dentro do nível (derivado de `xpTotal`). */
  xp: number;
  /** XP de personagem acumulado: a fonte de verdade do nível e do prestígio. */
  xpTotal: number;
  /** Valor efetivo de cada atributo (derivado de spent + trained + teto). */
  attrs: Attrs;
  /** Pontos distribuídos pelo jogador. */
  spent: Attrs;
  /** Pontos ganhos no treinamento especializado (não somem ao redistribuir nem ao trocar a linhagem). */
  trained: Attrs;
  /** Pontos de atributo ainda não gastos (= total do nível − soma de `spent`). */
  freePoints: number;
  /** Linhagens, a primeira é a principal. */
  lineages: string[];
  techs: Record<string, number>;
  loadout: string[];
  variants: Record<string, 'A' | 'B'>;
  pity: PityState;
  /** Moeda de jogo (toda mudança passa pelo currency_ledger). */
  coins: number;
  /** Maior área alcançada (libera dificuldades e treinos). */
  area: Area;
  /** Time do jogador (null = sem time). Definido por regras futuras; não confundir com a área. */
  team: string | null;
  /** Vitórias seguidas contra bots. */
  streak: number;
  /** Partidas do dia (fuso configurado) para o bônus de foco. */
  daily: { day: string; matches: number };
  /** Item equipado por espaço. */
  equipped: Partial<Record<GearSlot, string>>;
  materials: Partial<Record<MaterialId, number>>;
  /** Gasta pontos sozinho ao subir de nível (desliga quando o jogador distribui na mão). */
  autoAttrs: boolean;
  /** Nós da árvore comprados (técnicas, evoluções, talentos, Despertar). */
  tree: string[];
  /** Compra nós sozinho ao subir de nível (desliga quando o jogador compra na mão). */
  autoTree: boolean;
  /** Linhagens que o jogador tem (cópias; acima de 1 vira Ressonância). */
  owned: Record<string, number>;
  /** Check-in do dia (as missões novas ficam na tabela mission_progress). */
  missions: { day: string; stats: Partial<Record<MissionStat, number>>; claimed: string[]; checkin: boolean };
  /** Espaços de build (o 2º libera no nível 40). */
  builds: { active: number; slots: (BuildSnapshot | null)[]; lastSwapDay: string | null };
  /** Idade, sexo e aparência (fichas criadas pelo /ficha guiado). */
  profile?: CharacterProfile;
  /** Traços nos espaços (o 1º vem da criação; os outros, de espaços comprados com Ego Shards). */
  traits: string[];
  /** Espaços de traço liberados (1 + comprados). */
  traitSlots: number;
  /** Traço Mítico sorteado esperando a escolha (3 opções). */
  traitPending: { choices: string[]; slot?: number } | null;
  /** Giros grátis guardados (códigos de resgate). */
  freeRolls: FreeRolls;
  /** Flows: coleção (cópias) e o equipado. Liberado no nível 15. */
  flows: { owned: Record<string, number>; equipped: string | null };
  /** Maior total de rolagem numa partida (contado desde 22/12/2026). */
  bestRoll?: { total: number; face: number; label: string; at: number };
  /** [Testes] Modo teste ligado pela staff (tudo liberado; traços escolhidos à mão). */
  testMode?: boolean;
  createdAt: number;
  updatedAt: number;
}

export const BASE_ATTR = 3;
export const zeroAttrs = (): Attrs => ({ finalizacao: 0, passe: 0, drible: 0, velocidade: 0, defesa: 0, fisico: 0, reflexo: 0 });
const KEYS = Object.keys(zeroAttrs()) as AttrKey[];
export const sumAttrs = (a: Partial<Attrs>) => KEYS.reduce((s, k) => s + (a[k] ?? 0), 0);

/** Tetos de atributo: da linhagem principal, +1 na especialidade de cada secundária (máximo 20). */
export function capsOf(c: Pick<CharacterRow, 'lineages'> & { tree?: string[] }): Attrs {
  const main = getLineage(c.lineages[0]);
  const caps = { ...(main?.caps ?? { finalizacao: 10, passe: 10, drible: 10, velocidade: 10, defesa: 10, fisico: 10, reflexo: 10 }) };
  for (const id of c.lineages.slice(1)) {
    const l = getLineage(id);
    if (l) caps[l.specialty] = Math.min(20, caps[l.specialty] + 1);
  }
  if (c.tree) for (const [k, v] of Object.entries(talentBonuses({ tree: c.tree, lineages: c.lineages }).caps) as [AttrKey, number][]) caps[k] = Math.min(20, caps[k] + v);
  return caps;
}

/** Talentos que valem na partida (fôlego por turno e recarga menor). */
export function talentFx(c: Pick<CharacterRow, 'tree' | 'lineages'>): { folegoRegen: number; cdReduce: number } {
  const b = talentBonuses(c);
  return { folegoRegen: b.folegoRegen, cdReduce: b.cdReduce };
}

/** Recalcula técnicas e montagem a partir da árvore (e compra sozinho se o automático estiver ligado). */
export function refreshTree(c: CharacterRow): void {
  if (c.autoTree) autoBuy(c);
  c.techs = techsFromTree(c.tree);
  c.loadout = fillLoadout(c, c.loadout ?? []);
}

/** Espaços de linhagem pelo nível (1ª no 1, 2ª no 10, 3ª no 30). */
export const lineageSlotsAt = (level: number) => (level >= 30 ? 3 : level >= 10 ? 2 : 1);

/** Custo de redistribuir atributos: grátis até o nível 10. */
export const respecCost = (level: number) => (level <= 10 ? 0 : 50 * level);

/** Ordem de gasto automático dos pontos: dos tetos mais altos da linhagem principal para os mais baixos. */
export function spendOrder(lineageId: string): AttrKey[] {
  const l = getLineage(lineageId);
  if (!l) return ['finalizacao', 'passe', 'drible', 'velocidade', 'defesa', 'fisico'];
  return (Object.entries(l.caps) as [AttrKey, number][]).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** Pontos de atributo disponíveis no nível (nível + raridade da principal). */
export function totalPoints(c: Pick<CharacterRow, 'level' | 'lineages'>): number {
  const main = getLineage(c.lineages[0]);
  return attrPointsAt(c.level) + (main ? rarityPointsAt(main.rarity, c.level) : 0);
}

/** Quanto ainda cabe de pontos distribuídos num atributo (teto − 3 − treinados − distribuídos). */
export function roomOf(c: Pick<CharacterRow, 'spent' | 'trained'>, caps: Attrs, k: AttrKey): number {
  return Math.max(0, caps[k] - BASE_ATTR - (c.trained[k] ?? 0) - (c.spent[k] ?? 0));
}

/**
 * Recalcula o que é derivado: nível e progresso (de `xpTotal`), pontos livres e atributos efetivos.
 * Se os pontos distribuídos passarem do total do nível (XP removido pela staff), tudo volta a ser livre.
 */
export function syncDerived(c: CharacterRow): void {
  const info = levelFromXp(c.xpTotal);
  c.level = info.level;
  c.xp = info.into;
  const total = totalPoints(c);
  if (sumAttrs(c.spent) > total) c.spent = zeroAttrs();
  c.freePoints = total - sumAttrs(c.spent);
  const caps = capsOf(c);
  for (const k of KEYS) c.attrs[k] = Math.min(Math.max(BASE_ATTR, caps[k]), BASE_ATTR + (c.trained[k] ?? 0) + (c.spent[k] ?? 0));
}

/** Quebra de cada atributo para o perfil e o site: distribuídos, treinados, guardados (acima do teto) e efetivo. */
export function attrBreakdown(c: CharacterRow): Record<AttrKey, { spent: number; trained: number; stored: number; effective: number; cap: number }> {
  const caps = capsOf(c);
  const out = {} as Record<AttrKey, { spent: number; trained: number; stored: number; effective: number; cap: number }>;
  for (const k of KEYS) {
    const raw = BASE_ATTR + c.trained[k] + c.spent[k];
    out[k] = { spent: c.spent[k], trained: c.trained[k], stored: Math.max(0, raw - Math.max(BASE_ATTR, caps[k])), effective: c.attrs[k], cap: caps[k] };
  }
  return out;
}

/** Gasta pontos livres até os tetos da linhagem (2 rodadas para os dois primeiros, 1 para o resto). */
export function autoSpend(c: CharacterRow): void {
  const main = getLineage(c.lineages[0]);
  if (!main) return;
  syncDerived(c);
  const caps = capsOf(c);
  const order = spendOrder(main.id).slice(0, 6);
  while (c.freePoints > 0) {
    let moved = false;
    for (let i = 0; i < order.length && c.freePoints > 0; i++) {
      const k = order[i];
      const rounds = i < 2 ? 2 : 1;
      for (let r = 0; r < rounds && c.freePoints > 0; r++) {
        if (roomOf(c, caps, k) <= 0) break;
        c.spent[k]++;
        c.freePoints--;
        moved = true;
      }
    }
    if (!moved) break; // o que não cabe nos tetos fica guardado
  }
  syncDerived(c);
}

/** Devolve os pontos distribuídos para "livres" (os treinados ficam). */
export function refundSpent(c: CharacterRow): void {
  c.spent = zeroAttrs();
  syncDerived(c);
}

/** Técnicas e montagem a partir da árvore (nome antigo mantido para quem já chamava). */
export function autoLoadout(c: CharacterRow): void {
  c.tree ??= [];
  c.autoTree ??= true;
  refreshTree(c);
}

/** XP acumulado equivalente para fichas da curva antiga (100 + 40/nível): mantém o nível e a fração do nível. */
export function legacyXpTotal(level: number, xp: number): number {
  const oldNeed = 100 + 40 * (Math.max(1, level) - 1);
  const frac = level >= 50 ? 0 : Math.min(0.999, Math.max(0, xp / oldNeed));
  return xpForLevel(level) + Math.floor(frac * (level >= 50 ? 0 : xpToNext(level)));
}

/** Preenche campos novos em fichas antigas e recalcula o que é derivado. */
export function normalize(c: CharacterRow): CharacterRow {
  c.coins ??= 0;
  c.area ??= 'regional';
  c.team ??= null;
  c.streak ??= 0;
  c.daily ??= { day: dayKey(), matches: 0 };
  c.equipped ??= {};
  c.materials ??= {};
  c.autoAttrs ??= true;
  c.autoTree ??= true;
  // fichas antigas: técnicas vinham sem árvore → vira nós comprados
  c.tree ??= nodesForTechs(c.techs ?? {});
  c.owned ??= Object.fromEntries(c.lineages.map((id) => [id, 1]));
  c.missions ??= { day: dayKey(), stats: {}, claimed: [], checkin: false };
  if (c.missions.day !== dayKey()) c.missions = { day: dayKey(), stats: {}, claimed: [], checkin: false };
  c.builds ??= { active: 0, slots: [null, null], lastSwapDay: null };
  c.traits ??= [];
  c.traitSlots ??= 1;
  c.traitPending ??= null;
  c.freeRolls = { ...emptyFreeRolls(), ...c.freeRolls };
  c.flows ??= { owned: {}, equipped: null };
  // fichas antigas: nível pela curva antiga vira XP acumulado na curva nova (o nível é mantido)
  if (typeof c.xpTotal !== 'number') c.xpTotal = legacyXpTotal(c.level ?? 1, c.xp ?? 0);
  // fichas antigas: `attrs` era 3 + distribuídos
  if (!c.spent) {
    c.spent = zeroAttrs();
    for (const k of KEYS) c.spent[k] = Math.max(0, (c.attrs?.[k] ?? BASE_ATTR) - BASE_ATTR);
  }
  c.trained ??= zeroAttrs();
  c.attrs ??= { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 };
  for (const k of KEYS) {
    c.spent[k] ??= 0;
    c.trained[k] ??= 0;
  }
  syncDerived(c);
  return c;
}
