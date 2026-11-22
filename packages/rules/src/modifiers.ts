// Monta os modificadores de uma rolagem a partir da situação e dos estados (docs/PLANO.md 3.4 e 3.9).

import { SITUATION, STATUS, type AttrKey } from '@ego/content';
import type { Adv, Mod, Side } from './dice';
import { cheb, opponents, teammates } from './grid';
import { getStatus, hasStatus, isTired, markedBy, removeStatus } from './state';
import type { MatchState, PlayerState } from './types';

export interface SideOpts {
  /** Conta apoio e pressão (quem age; quem só reage não conta). */
  situational?: boolean;
  extra?: Mod[];
  /** Vantagem/desvantagem vinda de técnica. */
  adv?: Adv;
}

/** Monta o lado de uma rolagem e devolve uma função que consome os estados usados. */
export function buildSide(s: MatchState, p: PlayerState, attr: AttrKey | number, opts: SideOpts = {}): { side: Side; consume: () => void } {
  const mods: Mod[] = [...(opts.extra ?? [])];
  const value = typeof attr === 'number' ? attr : p.attrs[attr];

  if (opts.situational) {
    const allies = teammates(s, p).filter((a) => !hasStatus(a, 'caido') && cheb(a.pos, p.pos) === 1).length;
    if (allies) mods.push({ source: 'situacao', value: Math.min(SITUATION.apoioMax, allies * SITUATION.apoioPorAliado), label: 'Apoio' });
    const press = opponents(s, p).filter((o) => !hasStatus(o, 'caido') && cheb(o.pos, p.pos) === 1).length;
    if (press) mods.push({ source: 'situacao', value: press * SITUATION.pressaoPorAdversario, label: 'Pressão' });
  }

  const used: Array<'desequilibrado' | 'embalado' | 'tabela' | 'reposicao' | 'comandado'> = [];
  if (hasStatus(p, 'desequilibrado')) { mods.push({ source: 'habilidade', value: STATUS.desequilibrado, label: 'Desequilibrado' }); used.push('desequilibrado'); }
  if (hasStatus(p, 'embalado')) { mods.push({ source: 'habilidade', value: STATUS.embalado, label: 'Embalado' }); used.push('embalado'); }
  if (hasStatus(p, 'tabela')) { mods.push({ source: 'situacao', value: SITUATION.tabela, label: 'Tabela' }); used.push('tabela'); }
  if (hasStatus(p, 'comandado')) { mods.push({ source: 'habilidade', value: 1, label: 'Comandado' }); used.push('comandado'); }
  if (hasStatus(p, 'humilhado')) mods.push({ source: 'habilidade', value: STATUS.humilhado, label: 'Humilhado' });
  if (markedBy(s, p)) mods.push({ source: 'habilidade', value: STATUS.marcado, label: 'Marcado' });
  if (isTired(p)) mods.push({ source: 'habilidade', value: STATUS.cansado, label: 'Cansado' });

  if (typeof attr !== 'number') {
    const g = p.gear[attr] ?? 0;
    if (g) mods.push({ source: 'equipamento', value: g, label: 'Equipamento' });
  }

  let adv: Adv = opts.adv ?? 0;
  const flow = getStatus(p, 'em_fluxo');
  if (flow && adv >= 0) adv = 1;

  return {
    side: { attr: value, mods, adv, profile: p.profile },
    consume: () => {
      for (const id of used) removeStatus(p, id);
      if (flow) {
        flow.uses -= 1;
        if (flow.uses <= 0) removeStatus(p, 'em_fluxo');
      }
    },
  };
}
