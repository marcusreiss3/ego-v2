// Montador de linhagens: a partir de uma definição curta gera tetos, evoluções, variantes e árvore.

import type { Effect, LineageDef, PassiveDef, RollTag, TechDef, TechLevel, Trigger, TreeNode } from '../techniques';
import type { AttrKey, Attrs, Rarity } from '../types';

/**
 * Tetos por raridade (docs/PLANO.md 6.1, ajustado para a escala 1–20): pico e forma dos 6 atributos principais,
 * do mais alto para o mais baixo. O atributo da outra posição (Reflexo na linha, Finalização no gol) fica em 5.
 */
const CAP_SHAPE: Record<Rarity, number[]> = {
  comum: [10, 10, 10, 9, 9, 8], // soma 56
  rara: [12, 12, 11, 10, 10, 9], // 64
  epica: [13, 13, 12, 12, 11, 11], // 72
  lendaria: [15, 14, 13, 13, 13, 12], // 80
  mitica: [17, 17, 14, 14, 13, 13], // 88
};

export const CAP_SUM: Record<Rarity, number> = Object.fromEntries(
  Object.entries(CAP_SHAPE).map(([r, v]) => [r, v.reduce((a, b) => a + b, 0)]),
) as Record<Rarity, number>;

export function makeCaps(rarity: Rarity, order: AttrKey[], keeper: boolean): Attrs {
  const caps: Attrs = { finalizacao: 5, passe: 5, drible: 5, velocidade: 5, defesa: 5, fisico: 5, reflexo: 5 };
  CAP_SHAPE[rarity].forEach((v, i) => {
    const k = order[i];
    if (k) caps[k] = v;
  });
  if (!keeper) caps.reflexo = 5;
  else caps.finalizacao = 5;
  return caps;
}

const TRIGGER_TAG: Record<Trigger, RollTag> = {
  passe_perto: 'interceptacao',
  chute_contra: 'defesa_gk',
  drible_contra: 'desarme',
  desarme_contra: 'protecao',
  cruzamento_area: 'aereo',
};

const BASE_TAG: Record<string, RollTag> = { chute: 'chute', passe: 'passe', cruzamento: 'cruzamento', drible: 'drible', desarme: 'desarme' };

/** Tipo de rolagem principal da técnica (para a variante "Potente"). */
function mainTag(t: TechSpec): RollTag | null {
  if (t.kind === 'reacao' && t.trigger) return TRIGGER_TAG[t.trigger];
  if (t.base && t.base !== 'nenhuma') return BASE_TAG[t.base];
  const b = t.effects.find((e) => e.k === 'bonus' || e.k === 'vantagem') as { roll?: string } | undefined;
  return b?.roll && b.roll !== 'qualquer' ? (b.roll as RollTag) : null;
}

export type TechSpec = Omit<TechDef, 'lineage' | 'id' | 'evolutions' | 'variants'> & {
  key: string;
  evolutions?: [TechLevel, TechLevel?];
  variants?: { A: TechLevel; B: TechLevel };
};

export interface LineageSpec {
  id: string;
  name: string;
  rarity: Rarity;
  position?: 'linha' | 'goleiro';
  style: string;
  /** Ordem dos atributos do mais alto para o mais baixo (o primeiro é a especialidade). */
  order: AttrKey[];
  passives: PassiveDef[];
  techniques: TechSpec[];
  /** Despertar (só lendária e mítica). */
  awakening?: TechSpec;
  talents?: TreeNode['talent'][];
}

/** Evoluções padrão: I barateia, II reduz a recarga. Comum só tem a I. */
function defaultEvolutions(t: TechSpec, rarity: Rarity): [TechLevel, TechLevel?] {
  const one: TechLevel = { name: 'Evolução I', cost: Math.max(5, t.cost - 5) };
  if (rarity === 'comum') return [one];
  const two: TechLevel = { name: 'Evolução II', cooldown: Math.max(1, t.cooldown - 1) };
  return [one, two];
}

function defaultVariants(t: TechSpec): { A: TechLevel; B: TechLevel } {
  const tag = mainTag(t);
  const potent: Effect[] = tag ? [{ k: 'bonus', roll: tag, value: 1 }] : [{ k: 'recurso', recurso: 'fluxo', valor: 10 }];
  return {
    A: { name: 'Econômica', cost: Math.max(0, t.cost - 5) },
    B: { name: 'Potente', effects: potent },
  };
}

export function lineage(spec: LineageSpec): LineageDef {
  const keeper = spec.position === 'goleiro';
  const all = [...spec.techniques, ...(spec.awakening ? [spec.awakening] : [])];
  const techniques: TechDef[] = all.map((t) => {
    const { key, ...rest } = t;
    return {
      ...rest,
      id: `${spec.id}.${key}`,
      lineage: spec.id,
      evolutions: t.kind === 'despertar' ? undefined : t.evolutions ?? defaultEvolutions(t, spec.rarity),
      variants: t.kind === 'despertar' ? undefined : t.variants ?? defaultVariants(t),
    };
  });

  const tree: TreeNode[] = [];
  for (const t of techniques) {
    if (t.kind === 'despertar') {
      tree.push({ id: `${t.id}#n`, type: 'despertar', cost: 5, tech: t.id });
      continue;
    }
    tree.push({ id: `${t.id}#n`, type: 'tecnica', cost: 3, tech: t.id });
    (t.evolutions ?? []).forEach((ev, i) => {
      if (!ev) return;
      tree.push({ id: `${t.id}#e${i + 1}`, type: 'evolucao', cost: 2, tech: t.id, requires: i === 0 ? `${t.id}#n` : `${t.id}#e${i}` });
    });
  }
  const anyTech = tree.filter((n) => n.type === 'tecnica').map((n) => n.id);
  (spec.talents ?? []).forEach((talent, i) => {
    tree.push({ id: `${spec.id}.talento${i + 1}`, type: 'talento', cost: 1, talent, requiresAny: anyTech.length ? anyTech : undefined });
  });

  return {
    id: spec.id,
    name: spec.name,
    rarity: spec.rarity,
    position: keeper ? 'goleiro' : 'linha',
    style: spec.style,
    specialty: spec.order[0],
    caps: makeCaps(spec.rarity, spec.order, keeper),
    passives: spec.passives,
    techniques,
    tree,
  };
}

/** Custo total para completar a árvore. */
export function treeCost(l: LineageDef): number {
  return l.tree.reduce((s, n) => s + n.cost, 0);
}
