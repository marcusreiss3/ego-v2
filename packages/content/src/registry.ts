// Registro de linhagens e técnicas. As linhagens do jogo se registram em `lineages/`; testes podem registrar outras.

import type { LineageDef, TechDef } from './techniques';

const lineages = new Map<string, LineageDef>();
const techniques = new Map<string, TechDef>();

export function registerLineage(l: LineageDef): void {
  lineages.set(l.id, l);
  for (const t of l.techniques) techniques.set(t.id, t);
}

export function getLineage(id: string): LineageDef | undefined {
  return lineages.get(id);
}

export function getTechnique(id: string): TechDef | undefined {
  return techniques.get(id);
}

export function allLineages(): LineageDef[] {
  return [...lineages.values()];
}
