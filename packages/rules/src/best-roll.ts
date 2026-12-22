// Maior rolagem de cada jogador (recorde do perfil).

import type { MatchEvent } from './types';

export interface BestRoll {
  total: number;
  /** Face do d20 (o resto do total é bônus). */
  face: number;
  label: string;
}

/** Rolagens de dado de verdade, dos dois lados da disputa. O passe automático (chance 1 contra dificuldade) não rola nada. */
export function diceRolled(events: MatchEvent[]): (BestRoll & { who: string })[] {
  return events.flatMap((e) => {
    if (e.t !== 'roll') return [];
    const r = e.roll;
    if (r.vs && 'dc' in r.vs && r.chance === 1) return [];
    const out = [{ who: r.who, total: r.total, face: r.die.face, label: r.label }];
    if (r.vs && 'who' in r.vs) out.push({ who: r.vs.who, total: r.vs.total, face: r.vs.die.face, label: `Defesa contra ${r.label}` });
    return out;
  });
}
