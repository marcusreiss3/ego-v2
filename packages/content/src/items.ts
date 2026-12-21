// Equipamentos (docs/PLANO.md seção 8): espaços, raridade, rolagem de drop, aprimorar, reforjar e desmontar.
// Tudo puro: quem chama passa o sorteio (`rng`). O banco guarda o item; o motor recebe só o resumo (`gearSummary`).

import type { AttrKey } from './types';

export type GearSlot = 'chuteira' | 'caneleira' | 'meiao' | 'munhequeira' | 'faixa' | 'luvas';
export const GEAR_SLOTS: GearSlot[] = ['chuteira', 'caneleira', 'meiao', 'munhequeira', 'faixa', 'luvas'];

/** Equipamento não tem mítica (mítico é só material). */
export type ItemRarity = 'comum' | 'rara' | 'epica' | 'lendaria';
export const ITEM_RARITIES: ItemRarity[] = ['comum', 'rara', 'epica', 'lendaria'];

export type MaterialId =
  | 'travas'
  | 'couro'
  | 'tecido'
  | 'fragmento'
  | 'ascensao'
  | 'essencia_comum'
  | 'essencia_rara'
  | 'essencia_epica'
  | 'essencia_lendaria'
  | 'essencia_mitica';

export const MATERIAL_LABEL: Record<MaterialId, string> = {
  travas: 'Travas',
  couro: 'Couro',
  tecido: 'Tecido',
  fragmento: 'Fragmento',
  ascensao: 'Cristal de ascensão',
  essencia_comum: 'Essência comum',
  essencia_rara: 'Essência rara',
  essencia_epica: 'Essência épica',
  essencia_lendaria: 'Essência lendária',
  essencia_mitica: 'Essência mítica',
};

/** De onde cada material vem e para que serve (mochila do bot e do site, guia). Material novo precisa de uso aqui. */
export const MATERIAL_INFO: Record<MaterialId, { from: string; use: string }> = {
  travas: { from: 'Partidas contra bots, treino de Finalização e desmontar chuteiras', use: 'Aprimorar chuteiras' },
  couro: { from: 'Partidas contra bots, treinos Muralha, Duelo e Reflexo, desmontar caneleiras e luvas', use: 'Aprimorar caneleiras e luvas' },
  tecido: { from: 'Partidas contra bots, treinos Rondo, Circuito e Arrancada, desmontar meiões, munhequeiras e faixas', use: 'Aprimorar meiões, munhequeiras e faixas' },
  fragmento: { from: 'Check-in, missões, partidas contra bots e desmontar qualquer peça', use: 'Reforjar (trocar um efeito secundário)' },
  ascensao: { from: 'Passe de Batalha e marcos de maestria', use: 'Aprimorar com sucesso garantido, do +6 ao +10' },
  essencia_comum: { from: 'Partidas contra bots, treino nível 1 bem feito e linhagem comum repetida', use: 'Fundir em essência rara' },
  essencia_rara: { from: 'Partidas, missões semanais, passe, treino nível 2 bem feito, linhagem rara repetida e desmontar peça rara', use: 'Lapidar peças raras ou fundir em essência épica' },
  essencia_epica: { from: 'Partidas, bônus semanal, passe, treino nível 3 bem feito, linhagem épica repetida e desmontar peça épica', use: 'Lapidar peças épicas ou fundir em essência lendária' },
  essencia_lendaria: { from: 'Partidas, passe, maestria, linhagem lendária repetida e desmontar peça lendária', use: 'Lapidar peças lendárias ou fundir em essência mítica' },
  essencia_mitica: { from: 'Fundir essências lendárias e linhagem mítica repetida', use: 'Lapidar qualquer peça direto para 100% de qualidade' },
};

/** Efeito de um item. `attr` vira bônus de rolagem (fonte "equipamento", teto +2 na seção 3.4). */
export type ItemStat =
  | { k: 'attr'; attr: AttrKey; v: number }
  /** Fôlego recuperado a mais por turno. */
  | { k: 'folegoRegen'; v: number }
  /** Fluxo ganho a mais, em %. */
  | { k: 'fluxoGanho'; v: number }
  /** Custo da corrida (negativo = mais barata; positivo = penalidade da épica). */
  | { k: 'sprintCusto'; v: number };

export type UniqueId = 'primeiro_chute' | 'primeiro_drible' | 'primeiro_passe' | 'primeiro_desarme' | 'primeira_defesa' | 'fluxo_inicial' | 'segundo_folego';

export const UNIQUE_INFO: Record<UniqueId, { name: string; desc: string }> = {
  primeiro_chute: { name: 'Pé Calibrado', desc: 'primeiro chute da partida com vantagem' },
  primeiro_drible: { name: 'Primeiro Toque', desc: 'primeiro drible da partida com vantagem' },
  primeiro_passe: { name: 'Visão Aberta', desc: 'primeiro passe da partida com vantagem' },
  primeiro_desarme: { name: 'Bote Certo', desc: 'primeiro desarme da partida com vantagem' },
  primeira_defesa: { name: 'Mão Firme', desc: 'primeira defesa da partida com vantagem' },
  fluxo_inicial: { name: 'Faixa Acesa', desc: 'começa a partida com 25 de Fluxo' },
  segundo_folego: { name: 'Segundo Fôlego', desc: '+6 de fôlego por turno quando Cansado' },
};

export interface SlotDef {
  name: string;
  /** Atributos possíveis do efeito principal (meião e faixa usam fôlego e Fluxo). */
  main: AttrKey[] | 'folegoRegen' | 'fluxoGanho';
  material: MaterialId;
  uniques: UniqueId[];
  keeperOnly?: boolean;
}

export const SLOTS: Record<GearSlot, SlotDef> = {
  chuteira: { name: 'Chuteira', main: ['finalizacao', 'velocidade'], material: 'travas', uniques: ['primeiro_chute', 'primeiro_drible'] },
  caneleira: { name: 'Caneleira', main: ['defesa', 'fisico'], material: 'couro', uniques: ['primeiro_desarme'] },
  meiao: { name: 'Meião', main: 'folegoRegen', material: 'tecido', uniques: ['segundo_folego'] },
  munhequeira: { name: 'Munhequeira', main: ['passe', 'drible'], material: 'tecido', uniques: ['primeiro_passe'] },
  faixa: { name: 'Faixa', main: 'fluxoGanho', material: 'tecido', uniques: ['fluxo_inicial'] },
  luvas: { name: 'Luvas', main: ['reflexo'], material: 'couro', uniques: ['primeira_defesa'], keeperOnly: true },
};

export interface Item {
  id: string;
  slot: GearSlot;
  rarity: ItemRarity;
  /** Qualidade 0–100: aumenta os secundários e o valor de desmontar. */
  quality: number;
  main: ItemStat;
  secondaries: ItemStat[];
  /** Penalidade da épica (troca +2/−1). */
  penalty: ItemStat | null;
  unique: UniqueId | null;
  /** Aprimoramento +0 a +10. */
  plus: number;
  /** Falhas seguidas no aprimoramento (garantia). */
  fails: number;
  createdAt: number;
}

const pick = <T>(rng: () => number, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
const ALL_ATTRS: AttrKey[] = ['finalizacao', 'passe', 'drible', 'velocidade', 'defesa', 'fisico'];

/** Valor base do efeito principal por raridade. */
function mainStat(slot: GearSlot, rarity: ItemRarity, rng: () => number): ItemStat {
  const def = SLOTS[slot];
  const strong = rarity === 'epica' || rarity === 'lendaria';
  if (def.main === 'folegoRegen') return { k: 'folegoRegen', v: strong ? 3 : 2 };
  if (def.main === 'fluxoGanho') return { k: 'fluxoGanho', v: strong ? 20 : 10 };
  return { k: 'attr', attr: pick(rng, def.main), v: strong ? 2 : 1 };
}

const SECONDARY_COUNT: Record<ItemRarity, [number, number]> = { comum: [0, 0], rara: [1, 1], epica: [1, 2], lendaria: [2, 2] };

/** Secundário sorteado (nunca repete o tipo do principal). */
function rollSecondary(rng: () => number, taken: ItemStat[]): ItemStat {
  const kinds: ItemStat['k'][] = ['attr', 'attr', 'folegoRegen', 'fluxoGanho', 'sprintCusto'];
  for (let i = 0; i < 20; i++) {
    const k = pick(rng, kinds);
    if (k === 'attr') {
      const used = taken.filter((t) => t.k === 'attr').map((t) => (t as { attr: AttrKey }).attr);
      const free = ALL_ATTRS.filter((a) => !used.includes(a));
      if (free.length) return { k: 'attr', attr: pick(rng, free), v: 1 };
      continue;
    }
    if (taken.some((t) => t.k === k)) continue;
    if (k === 'folegoRegen') return { k, v: 1 };
    if (k === 'fluxoGanho') return { k, v: 5 };
    return { k: 'sprintCusto', v: -1 };
  }
  return { k: 'folegoRegen', v: 1 };
}

let seq = 0;
export function newItemId(rng: () => number): string {
  seq = (seq + 1) % 1e6;
  return `it_${Date.now().toString(36)}${seq.toString(36)}${Math.floor(rng() * 1e8).toString(36)}`;
}

/** Item novo com rolagem: principal, secundários sorteados e qualidade. */
export function rollItem(rng: () => number, slot: GearSlot, rarity: ItemRarity, now = Date.now()): Item {
  const main = mainStat(slot, rarity, rng);
  const [lo, hi] = SECONDARY_COUNT[rarity];
  const n = lo + Math.floor(rng() * (hi - lo + 1));
  const secondaries: ItemStat[] = [];
  for (let i = 0; i < n; i++) secondaries.push(rollSecondary(rng, [main, ...secondaries]));
  return {
    id: newItemId(rng),
    slot,
    rarity,
    quality: Math.floor(rng() * 101),
    main,
    secondaries,
    penalty: rarity === 'epica' ? { k: 'sprintCusto', v: 2 } : null,
    unique: rarity === 'lendaria' ? pick(rng, SLOTS[slot].uniques) : null,
    plus: 0,
    fails: 0,
    createdAt: now,
  };
}

// ---------- aprimorar, reforjar, desmontar ----------

export const MAX_PLUS = 10;
/** Níveis de aprimoramento que dão +1 de fôlego por turno. */
export const FOLEGO_MILESTONES = [5, MAX_PLUS];
/** Falha seguida soma esta chance na próxima tentativa. */
export const UPGRADE_PITY = 0.15;
/** Cada nível de aprimoramento aumenta os secundários nesta fração. */
export const UPGRADE_SCALE = 0.05;

/** Chance de sucesso do próximo aprimoramento (+1 a +5 seguro). A garantia soma 15% por falha. */
export function upgradeChance(item: Pick<Item, 'plus' | 'fails'>): number {
  const base = [1, 1, 1, 1, 1, 0.8, 0.65, 0.5, 0.4, 0.3][item.plus] ?? 0;
  return Math.min(1, base + item.fails * UPGRADE_PITY);
}

/** Multiplicador de custo (aprimorar, reforjar) e de rendimento (desmontar) por raridade. */
export const RARITY_COST: Record<ItemRarity, number> = { comum: 1, rara: 1.5, epica: 2.2, lendaria: 3 };

export function upgradeCost(item: Pick<Item, 'plus' | 'rarity' | 'slot'>): { coins: number; material: MaterialId; qty: number } {
  const m = RARITY_COST[item.rarity];
  return { coins: Math.round((30 + item.plus * 25) * m), material: SLOTS[item.slot].material, qty: Math.ceil((1 + item.plus) * m) };
}

export function reforgeCost(item: Pick<Item, 'rarity'>): { coins: number; material: MaterialId; qty: number } {
  return { coins: Math.round(60 * RARITY_COST[item.rarity]), material: 'fragmento', qty: Math.ceil(3 * RARITY_COST[item.rarity]) };
}

/** Desmontar devolve material do espaço, fragmentos e essência da raridade. */
export function dismantleYield(item: Item): Partial<Record<MaterialId, number>> {
  const m = RARITY_COST[item.rarity];
  const out: Partial<Record<MaterialId, number>> = {
    [SLOTS[item.slot].material]: Math.ceil(m * 2 + item.plus),
    fragmento: Math.ceil(m * 2 + item.quality / 40),
  };
  if (item.rarity !== 'comum') out[`essencia_${item.rarity}` as MaterialId] = 1;
  return out;
}

/** Aplica um aprimoramento já sorteado. Depois do +5 e no +10, ganha +1 de fôlego por turno em vez de número. */
export function applyUpgrade(item: Item, success: boolean): Item {
  if (!success) return { ...item, fails: item.fails + 1 };
  return { ...item, plus: Math.min(MAX_PLUS, item.plus + 1), fails: 0 };
}

/** Rerrola um secundário (índice) mantendo o resto. */
export function reforge(item: Item, index: number, rng: () => number): Item {
  if (!item.secondaries[index]) return item;
  const others = item.secondaries.filter((_, i) => i !== index);
  const fresh = rollSecondary(rng, [item.main, ...others]);
  const secondaries = item.secondaries.map((s, i) => (i === index ? fresh : s));
  return { ...item, secondaries };
}

// ---------- essências: lapidar e fundir ----------

/** Pontos de qualidade por lapidação. */
export const POLISH_STEP = 10;
/** Essências de uma raridade que viram 1 da seguinte. */
export const FUSE_COST = 5;
export const ESSENCES: MaterialId[] = ['essencia_comum', 'essencia_rara', 'essencia_epica', 'essencia_lendaria', 'essencia_mitica'];

/** Essência que sai da fusão (null = não funde: mítica ou não é essência). */
export const fuseInto = (m: MaterialId): MaterialId | null => ESSENCES[ESSENCES.indexOf(m) + 1 || ESSENCES.length] ?? null;

/** Só fôlego, Fluxo e corrida secundários crescem com a qualidade; sem um deles, lapidar seria gasto à toa. */
export const canPolish = (item: Pick<Item, 'secondaries'>): boolean => item.secondaries.some((s) => s.k !== 'attr');

/** Custo de lapidar com a essência da raridade da peça, ou com a mítica (direto a 100%). */
export function polishCost(item: Pick<Item, 'rarity'>, mythic = false): { coins: number; material: MaterialId; qty: number } {
  return { coins: Math.round(40 * RARITY_COST[item.rarity]), material: mythic ? 'essencia_mitica' : `essencia_${item.rarity}`, qty: 1 };
}

export const applyPolish = (item: Item, mythic = false): Item => ({ ...item, quality: mythic ? 100 : Math.min(100, item.quality + POLISH_STEP) });

/** O cristal de ascensão só serve quando o próximo nível pode falhar. */
export const canUseCrystal = (item: Pick<Item, 'plus' | 'fails'>): boolean => item.plus < MAX_PLUS && upgradeChance(item) < 1;

// ---------- efeito final ----------

/** Multiplicador dos secundários: qualidade dá até +50% e cada aprimoramento +5%. */
export function itemScale(item: Pick<Item, 'quality' | 'plus'>): number {
  return 1 + (item.quality / 100) * 0.5 + item.plus * UPGRADE_SCALE;
}

/** Valores finais do item (arredondados como o motor usa). */
export function itemStats(item: Item): ItemStat[] {
  const sc = itemScale(item);
  const scaled = item.secondaries.map((s): ItemStat => {
    if (s.k === 'attr') return s; // +1 fixo: o teto de equipamento é pequeno
    if (s.k === 'fluxoGanho') return { k: s.k, v: Math.round(s.v * sc) };
    return { k: s.k, v: Math.sign(s.v) * Math.max(1, Math.round(Math.abs(s.v) * sc - 0.25)) };
  });
  const milestones = FOLEGO_MILESTONES.filter((p) => item.plus >= p).length;
  const extra: ItemStat[] = milestones ? [{ k: 'folegoRegen', v: milestones }] : [];
  return [item.main, ...scaled, ...(item.penalty ? [item.penalty] : []), ...extra];
}

export interface GearSummary {
  /** Bônus de rolagem por atributo (já limitado a +2 por atributo). */
  gear: Partial<Record<AttrKey, number>>;
  folegoRegen: number;
  fluxoGanho: number;
  sprintCusto: number;
  uniques: UniqueId[];
}

/** Junta os itens equipados no que o motor usa. */
export function gearSummary(items: Item[]): GearSummary {
  const out: GearSummary = { gear: {}, folegoRegen: 0, fluxoGanho: 0, sprintCusto: 0, uniques: [] };
  for (const it of items) {
    for (const s of itemStats(it)) {
      if (s.k === 'attr') out.gear[s.attr] = Math.min(2, (out.gear[s.attr] ?? 0) + s.v);
      else out[s.k] += s.v;
    }
    if (it.unique && !out.uniques.includes(it.unique)) out.uniques.push(it.unique);
  }
  return out;
}

/** O que muda de uma versão da peça para outra, em texto curto ("fôlego/turno +2 → +3"). Vazio = nenhum número muda. */
export function itemChanges(from: Item, to: Item): string[] {
  const sum = (it: Item) => {
    const out = { folegoRegen: 0, fluxoGanho: 0, sprintCusto: 0 };
    for (const s of itemStats(it)) if (s.k !== 'attr') out[s.k] += s.v;
    return out;
  };
  const a = sum(from), b = sum(to);
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  const out: string[] = [];
  if (a.folegoRegen !== b.folegoRegen) out.push(`fôlego/turno ${sign(a.folegoRegen)} → ${sign(b.folegoRegen)}`);
  if (a.fluxoGanho !== b.fluxoGanho) out.push(`Fluxo ${sign(a.fluxoGanho)}% → ${sign(b.fluxoGanho)}%`);
  if (a.sprintCusto !== b.sprintCusto) out.push(`custo da corrida ${sign(a.sprintCusto)} → ${sign(b.sprintCusto)}`);
  return out;
}

/** Próximo ponto em que um número muda: subindo o nível (`plus`) ou a qualidade. `now` = já no próximo passo. */
export interface NextGain {
  at: number;
  now: boolean;
  changes: string[];
}

export function nextUpgradeGain(item: Item): NextGain | null {
  for (let plus = item.plus + 1; plus <= MAX_PLUS; plus++) {
    const changes = itemChanges(item, { ...item, plus });
    if (changes.length) return { at: plus, now: plus === item.plus + 1, changes };
  }
  return null;
}

export function nextPolishGain(item: Item): NextGain | null {
  if (!canPolish(item)) return null;
  for (let it = item; it.quality < 100; ) {
    it = applyPolish(it);
    const changes = itemChanges(item, it);
    if (changes.length) return { at: it.quality, now: it.quality === applyPolish(item).quality, changes };
  }
  return null;
}

/** Frase do próximo ganho ao aprimorar (bot e site). */
export function upgradeHint(item: Item): string {
  if (item.plus >= MAX_PLUS) return 'Peça no nível máximo.';
  const g = nextUpgradeGain(item)!; // o +10 sempre dá fôlego
  return g.now ? `No +${g.at}: ${g.changes.join(', ')}.` : `O +${item.plus + 1} não muda nenhum número ainda. Próximo ganho no +${g.at}: ${g.changes.join(', ')}.`;
}

/** Frase do próximo ganho ao lapidar (bot e site). */
export function polishHint(item: Item): string {
  if (!canPolish(item)) return 'A qualidade só melhora fôlego, Fluxo ou corrida secundários, e esta peça não tem nenhum.';
  if (item.quality >= 100) return 'Qualidade no máximo.';
  const g = nextPolishGain(item);
  if (!g) return 'Neste nível, lapidar não muda nenhum número: a qualidade soma com o aprimoramento.';
  return g.now ? `Com ${g.at}%: ${g.changes.join(', ')}.` : `O próximo passo não muda nenhum número ainda. Próximo ganho com ${g.at}%: ${g.changes.join(', ')}.`;
}

/** Nota simples para escolher automaticamente o melhor item de cada espaço. */
export function itemScore(item: Item, mainAttrs: AttrKey[] = []): number {
  let v = 0;
  for (const s of itemStats(item)) {
    if (s.k === 'attr') v += s.v * (mainAttrs.includes(s.attr) ? 12 : 6);
    else if (s.k === 'folegoRegen') v += s.v * 5;
    else if (s.k === 'fluxoGanho') v += s.v * 0.6;
    else v -= s.v * 3;
  }
  return v + (item.unique ? 8 : 0);
}

const STAT_ATTR_LABEL: Record<AttrKey, string> = { finalizacao: 'Finalização', passe: 'Passe', drible: 'Drible', velocidade: 'Velocidade', defesa: 'Defesa', fisico: 'Físico', reflexo: 'Reflexo' };

export function statLabel(s: ItemStat): string {
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  if (s.k === 'attr') return `${sign(s.v)} ${STAT_ATTR_LABEL[s.attr]}`;
  if (s.k === 'folegoRegen') return `${sign(s.v)} fôlego/turno`;
  if (s.k === 'fluxoGanho') return `${sign(s.v)}% Fluxo`;
  return `${sign(s.v)} custo da corrida`;
}

export function itemName(item: Pick<Item, 'slot' | 'rarity' | 'plus'>): string {
  const r = { comum: 'Comum', rara: 'Rara', epica: 'Épica', lendaria: 'Lendária' }[item.rarity];
  return `${SLOTS[item.slot].name}${item.plus ? ` +${item.plus}` : ''} · ${r}`;
}
