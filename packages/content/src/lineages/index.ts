import { registerLineage } from '../registry';
import type { LineageDef } from '../techniques';
import type { Rarity } from '../types';
import { COMUNS, EPICAS, RARAS } from './linha-base';
import { GOLEIROS, LENDARIAS, MITICAS } from './linha-top';

export { CAP_SUM, lineage, makeCaps, treeCost } from './build';

/** Todas as linhagens do jogo (docs/PLANO.md 6.2). */
export const LINEAGES: LineageDef[] = [...COMUNS, ...RARAS, ...EPICAS, ...LENDARIAS, ...MITICAS, ...GOLEIROS];

for (const l of LINEAGES) registerLineage(l);

export function lineagesBy(rarity: Rarity, position: 'linha' | 'goleiro'): LineageDef[] {
  return LINEAGES.filter((l) => l.rarity === rarity && l.position === position);
}
