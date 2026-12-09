// Monta os modificadores de uma rolagem a partir da situação, dos estados, das passivas e dos buffs
// (docs/PLANO.md 3.4, 3.9 e 7.3).

import { SITUATION, STATUS, type AttrKey, type RollTag } from '@ego/content';
import type { Adv, Mod, Side } from './dice';
import { consumeReroll, ignores, rollEffects, type RollCtx } from './effects';
import { cheb, opponents, teammates } from './grid';
import { getStatus, hasStatus, isExhausted, isTired, markedBy, removeStatus } from './state';
import type { MatchState, PlayerState } from './types';

export interface SideOpts {
  /** Conta apoio e pressão (quem age; quem só reage não conta). */
  situational?: boolean;
  extra?: Mod[];
  /** Vantagem/desvantagem vinda de fora (técnica, adversário). */
  adv?: Adv;
  /** Tipo da rolagem: liga passivas, auras e buffs. */
  tag?: RollTag;
  rctx?: Omit<RollCtx, 'tag'>;
}

export interface BuiltSide {
  side: Side;
  /** O adversário dessa disputa deve rolar com desvantagem. */
  foeAdv: boolean;
  consume: () => void;
}

/** Monta o lado de uma rolagem e devolve uma função que consome os estados e buffs usados. */
export function buildSide(s: MatchState, p: PlayerState, attr: AttrKey | number, opts: SideOpts = {}): BuiltSide {
  const mods: Mod[] = [...(opts.extra ?? [])];
  const value = typeof attr === 'number' ? attr : p.attrs[attr];
  const ctx = opts.tag ? { tag: opts.tag, ...opts.rctx } : undefined;

  if (opts.situational) {
    const allies = teammates(s, p).filter((a) => !hasStatus(a, 'caido') && cheb(a.pos, p.pos) === 1).length;
    if (allies) mods.push({ source: 'situacao', value: Math.min(SITUATION.apoioMax, allies * SITUATION.apoioPorAliado), label: 'Apoio' });
    if (!ignores(s, p, 'pressao', ctx)) {
      let press = opponents(s, p).filter((o) => !hasStatus(o, 'caido') && cheb(o.pos, p.pos) === 1).length;
      if (ignores(s, p, 'meia_pressao', ctx)) press = Math.floor(press / 2);
      if (press) mods.push({ source: 'situacao', value: press * SITUATION.pressaoPorAdversario, label: 'Pressão' });
    }
  }

  const used: Array<'desequilibrado' | 'embalado' | 'tabela' | 'reposicao' | 'comandado'> = [];
  if (hasStatus(p, 'desequilibrado')) { mods.push({ source: 'habilidade', value: STATUS.desequilibrado, label: 'Desequilibrado' }); used.push('desequilibrado'); }
  if (hasStatus(p, 'embalado')) { mods.push({ source: 'habilidade', value: STATUS.embalado, label: 'Embalado' }); used.push('embalado'); }
  if (hasStatus(p, 'tabela')) { mods.push({ source: 'situacao', value: SITUATION.tabela, label: 'Tabela' }); used.push('tabela'); }
  if (hasStatus(p, 'comandado')) { mods.push({ source: 'habilidade', value: 1, label: 'Comandado' }); used.push('comandado'); }
  if (hasStatus(p, 'humilhado')) mods.push({ source: 'habilidade', value: STATUS.humilhado, label: 'Humilhado' });
  if (markedBy(s, p) && !ignores(s, p, 'marcado', ctx)) mods.push({ source: 'habilidade', value: STATUS.marcado, label: 'Marcado' });
  if (isExhausted(p)) mods.push({ source: 'habilidade', value: STATUS.exausto, label: 'Exausto' });
  else if (isTired(p)) mods.push({ source: 'habilidade', value: STATUS.cansado, label: 'Cansado' });

  if (typeof attr !== 'number') {
    const g = p.gear[attr] ?? 0;
    if (g) mods.push({ source: 'equipamento', value: g, label: 'Equipamento' });
  } else if (opts.tag) {
    const gearAttr = TAG_ATTR[opts.tag];
    const g = gearAttr ? p.gear[gearAttr] ?? 0 : 0;
    if (g) mods.push({ source: 'equipamento', value: g, label: 'Equipamento' });
  }

  let adv: Adv = opts.adv ?? 0;
  let foeAdv = false;
  let reroll = false;
  let fx: ReturnType<typeof rollEffects> | null = null;
  if (ctx) {
    fx = rollEffects(s, p, ctx);
    mods.push(...fx.mods);
    if (fx.adv === 1 && adv >= 0) adv = 1;
    if (fx.adv === -1) adv = adv === 1 ? 0 : -1;
    foeAdv = fx.foeAdv;
    reroll = fx.reroll;
  }
  const flow = getStatus(p, 'em_fluxo');
  if (flow && adv >= 0) adv = 1;

  const tag = opts.tag;
  return {
    side: {
      attr: value,
      mods,
      adv,
      profile: p.profile,
      reroll,
      onReroll: tag ? () => consumeReroll(p, tag) : undefined,
    },
    foeAdv,
    consume: () => {
      for (const id of used) removeStatus(p, id);
      fx?.consume();
      if (flow) {
        flow.uses -= 1;
        if (flow.uses <= 0) removeStatus(p, 'em_fluxo');
      }
    },
  };
}

/** Atributo cujo equipamento conta numa rolagem com base calculada (chute com distância etc.). */
const TAG_ATTR: Partial<Record<RollTag, AttrKey>> = {
  chute: 'finalizacao',
  cabecada: 'finalizacao',
  passe: 'passe',
  cruzamento: 'passe',
  drible: 'drible',
  desarme: 'defesa',
  interceptacao: 'defesa',
  bloqueio: 'defesa',
  aereo: 'fisico',
  defesa_gk: 'reflexo',
  protecao: 'fisico',
};
