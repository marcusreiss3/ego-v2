// Árvore de habilidades (docs/PLANO.md seções 5 e 7.2): pontos de técnica, compra de nós, talentos e montagem.
// Puro: o banco guarda a lista de nós comprados; daqui sai o resto.

import { activeSlotsAt, AWAKENING_LEVEL } from './progression';
import { allLineages, getLineage, getTechnique } from './registry';
import type { TreeNode } from './techniques';
import type { AttrKey } from './types';

/** Pontos de técnica: 1 por nível + 2 iniciais (a 1ª técnica sai no nível 1). */
export const techPointsAt = (level: number) => Math.min(50, Math.max(1, level)) + 2;

/** Custo de refazer a árvore: grátis até o nível 10. */
export const treeResetCost = (level: number) => (level <= 10 ? 0 : 40 * level);

let index: Map<string, { node: TreeNode; lineage: string }> | null = null;
export function findNode(id: string): { node: TreeNode; lineage: string } | null {
  if (!index) {
    index = new Map();
    for (const l of allLineages()) for (const n of l.tree) index.set(n.id, { node: n, lineage: l.id });
  }
  return index.get(id) ?? null;
}

export interface TreeOwner {
  level: number;
  lineages: string[];
  tree: string[];
}

export function treeSpent(tree: string[]): number {
  return tree.reduce((s, id) => s + (findNode(id)?.node.cost ?? 0), 0);
}

export function techPointsFree(o: TreeOwner): number {
  return techPointsAt(o.level) - treeSpent(o.tree);
}

/** Motivo de não poder comprar (null = pode). */
export function buyProblem(o: TreeOwner, nodeId: string): string | null {
  const f = findNode(nodeId);
  if (!f) return 'Nó não existe';
  if (o.tree.includes(nodeId)) return 'Já comprado';
  if (!o.lineages.includes(f.lineage)) return 'A linhagem precisa estar num espaço';
  if (f.node.requires && !o.tree.includes(f.node.requires)) return 'Compre o nó anterior primeiro';
  if (f.node.requiresAny && !f.node.requiresAny.some((id) => o.tree.includes(id))) return 'Compre uma técnica desta linhagem primeiro';
  if (f.node.type === 'despertar' && o.level < AWAKENING_LEVEL) return `Despertar libera no nível ${AWAKENING_LEVEL}`;
  if (techPointsFree(o) < f.node.cost) return 'Pontos de técnica insuficientes';
  return null;
}

/** Técnicas liberadas e o nível de evolução (0 base, 1 Evo I, 2 Evo II). */
export function techsFromTree(tree: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of tree) {
    const f = findNode(id);
    if (!f?.node.tech) continue;
    const lvl = f.node.type === 'evolucao' ? Number(id.match(/#e(\d)$/)?.[1] ?? 0) : 0;
    out[f.node.tech] = Math.max(out[f.node.tech] ?? 0, lvl);
  }
  return out;
}

/** Ordem da compra automática: técnicas da principal até encher os espaços, Despertar, evoluções, talentos, depois as secundárias. */
function autoOrder(o: TreeOwner): string[] {
  const out: string[] = [];
  o.lineages.forEach((lid, i) => {
    const l = getLineage(lid);
    if (!l) return;
    const techNodes = l.tree.filter((n) => n.type === 'tecnica').map((n) => n.id);
    const slots = i === 0 ? activeSlotsAt(o.level) : 1;
    out.push(...techNodes.slice(0, slots));
    out.push(...l.tree.filter((n) => n.type === 'despertar').map((n) => n.id));
    out.push(...l.tree.filter((n) => n.type === 'evolucao').map((n) => n.id));
    out.push(...l.tree.filter((n) => n.type === 'talento').map((n) => n.id));
    out.push(...techNodes.slice(slots));
  });
  return out;
}

/** Compra sozinho o que der, na ordem acima. Devolve os nós comprados. */
export function autoBuy(o: TreeOwner): string[] {
  const bought: string[] = [];
  let again = true;
  while (again) {
    again = false;
    for (const id of autoOrder(o)) {
      if (buyProblem(o, id) === null) {
        o.tree.push(id);
        bought.push(id);
        again = true;
        break;
      }
    }
  }
  return bought;
}

/** Efeito dos talentos comprados (só das linhagens nos espaços). */
export function talentBonuses(o: Pick<TreeOwner, 'tree' | 'lineages'>): { caps: Partial<Record<AttrKey, number>>; folegoRegen: number; cdReduce: number } {
  const out = { caps: {} as Partial<Record<AttrKey, number>>, folegoRegen: 0, cdReduce: 0 };
  for (const id of o.tree) {
    const f = findNode(id);
    if (!f || f.node.type !== 'talento' || !f.node.talent || !o.lineages.includes(f.lineage)) continue;
    const t = f.node.talent;
    if (t.kind === 'teto') out.caps[t.attr] = (out.caps[t.attr] ?? 0) + 1;
    else if (t.kind === 'folego') out.folegoRegen += Math.max(1, Math.round(t.valor / 10));
    else out.cdReduce += 1;
  }
  return out;
}

/** Técnicas que podem ir para a montagem: liberadas e de linhagem num espaço. */
export function usableTechs(o: TreeOwner): string[] {
  const techs = techsFromTree(o.tree);
  return Object.keys(techs).filter((t) => {
    const def = getTechnique(t);
    return def && o.lineages.includes(def.lineage) && (def.kind !== 'despertar' || o.level >= AWAKENING_LEVEL);
  });
}

/** Motivo de a montagem não valer (null = vale): até N ativas pelo nível e 1 Despertar. */
export function loadoutProblem(o: TreeOwner, ids: string[]): string | null {
  const usable = new Set(usableTechs(o));
  if (new Set(ids).size !== ids.length) return 'Técnica repetida';
  for (const id of ids) if (!usable.has(id)) return `${getTechnique(id)?.name ?? id} não está liberada`;
  const aw = ids.filter((id) => getTechnique(id)?.kind === 'despertar').length;
  if (aw > 1) return 'Só 1 Despertar';
  if (ids.length - aw > activeSlotsAt(o.level)) return `Só ${activeSlotsAt(o.level)} técnica(s) ativa(s) no nível ${o.level}`;
  return null;
}

/** Mantém o que é válido da montagem atual e completa os espaços vazios com técnicas liberadas. */
export function fillLoadout(o: TreeOwner, current: string[]): string[] {
  const usable = usableTechs(o);
  const keep = current.filter((id) => usable.includes(id));
  const isAw = (id: string) => getTechnique(id)?.kind === 'despertar';
  const actives = keep.filter((id) => !isAw(id)).slice(0, activeSlotsAt(o.level));
  let aw = keep.find(isAw);
  for (const id of usable) {
    if (isAw(id)) aw ??= id;
    else if (actives.length < activeSlotsAt(o.level) && !actives.includes(id)) actives.push(id);
  }
  return aw ? [...actives, aw] : actives;
}

/** Nós de uma técnica já comprada (para migrar fichas antigas que tinham técnicas sem árvore). */
export function nodesForTechs(techs: Record<string, number>): string[] {
  const out: string[] = [];
  for (const [tech, lvl] of Object.entries(techs)) {
    if (findNode(`${tech}#n`)) out.push(`${tech}#n`);
    for (let i = 1; i <= lvl; i++) if (findNode(`${tech}#e${i}`)) out.push(`${tech}#e${i}`);
  }
  return out;
}
