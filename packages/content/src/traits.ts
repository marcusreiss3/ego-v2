// Traços (traits): uma característica nata do jogador, sorteada na criação da ficha (/ficha).
// Primeiro sai a raridade; de Comum a Lendária o traço é sorteado direto. Na Mítica o jogador recebe três
// Traços Míticos e escolhe um. Mais espaços de traço são comprados no site com Ego Shards.
//
// No motor, os bônus de rolagem dos traços somam numa fonte própria ("Traço", no máximo +2 por rolagem) e
// não brigam com as passivas de linhagem; os outros efeitos (vantagem, alcance, efeitos ao acertar...) usam
// as mesmas peças das passivas. Fôlego extra fica em `stamina`.

import { MOD_CAPS } from './rules';
import type { Effect, RollTag } from './techniques';
import type { AttrKey, Rarity } from './types';

export interface TraitStamina {
  /** Fôlego máximo a mais. */
  max?: number;
  /** Fôlego a mais por turno. */
  regen?: number;
  /** Soma no custo da corrida (negativo = mais barata). */
  sprint?: number;
}

export interface TraitDef {
  id: string;
  name: string;
  rarity: Rarity;
  /** Atributo em que o traço se apoia. */
  focus: AttrKey;
  /** Frase de clima (aparece em itálico). */
  flavor: string;
  /** Regra em texto curto (o que faz em campo). */
  desc: string;
  effects: Effect[];
  stamina?: TraitStamina;
}

/** Chance de cada raridade no sorteio do traço (pesos relativos; a soma é normalizada). */
export const TRAIT_ODDS: Record<Rarity, number> = { comum: 47, rara: 30, epica: 15, lendaria: 4, mitica: 0.5 };
/** Preço de cada espaço de traço extra, em Ego Shards (site): o 2º e o 3º. */
export const TRAIT_SLOT_COSTS = [250, 500] as const;
/** Preço de um regiro de traço pago (site): sorteia de novo o traço de um espaço e o novo entra no lugar. */
export const TRAIT_REROLL_COST = 150;
/** Preço do espaço número `n` (2 ou 3). */
export const traitSlotCost = (n: number): number => TRAIT_SLOT_COSTS[Math.max(0, Math.min(TRAIT_SLOT_COSTS.length - 1, n - 2))];
/** Espaços de traço: 1 de graça na criação + até 2 comprados. */
export const MAX_TRAIT_SLOTS = 3;
/** Quantos Traços Míticos aparecem para escolher. */
export const MYTHIC_TRAIT_CHOICES = 3;
/** Teto da soma dos bônus de traço numa rolagem (fonte própria: não disputa espaço com passivas e técnicas). */
export const TRAIT_BONUS_CAP = MOD_CAPS.traco.max;

/** Rolagens ligadas a cada atributo (velocidade não rola: mexe em movimento e fôlego). */
export const ATTR_TAGS: Record<AttrKey, RollTag[]> = {
  finalizacao: ['chute', 'cabecada'],
  passe: ['passe', 'cruzamento'],
  drible: ['drible'],
  velocidade: [],
  defesa: ['desarme', 'interceptacao', 'bloqueio'],
  fisico: ['aereo', 'protecao'],
  reflexo: ['defesa_gk'],
};

const b = (roll: RollTag, value: number, cond?: Effect['cond']): Effect => ({ k: 'bonus', roll, value, ...(cond ? { cond } : {}) });

export const TRAITS: TraitDef[] = [
  // ---------- Comuns ----------
  { id: 'artilheiro', name: 'Artilheiro', rarity: 'comum', focus: 'finalizacao', flavor: 'Nasceu para empurrar a bola para a rede.', desc: '+1 em chute e cabeçada.', effects: [b('chute', 1), b('cabecada', 1)] },
  { id: 'constituicao_atletica', name: 'Constituição Atlética', rarity: 'comum', focus: 'fisico', flavor: 'Corpo feito para aguentar os 90 minutos.', desc: '+1 em disputa aérea e proteção · +10 de fôlego máximo.', effects: [b('aereo', 1), b('protecao', 1)], stamina: { max: 10 } },
  { id: 'passo_leve', name: 'Passo Leve', rarity: 'comum', focus: 'velocidade', flavor: 'Mal encosta no gramado.', desc: 'Corrida custa 4 de fôlego a menos · +1 de fôlego por turno.', effects: [], stamina: { sprint: -4, regen: 1 } },
  { id: 'controle_hipnotico', name: 'Controle Hipnótico', rarity: 'comum', focus: 'drible', flavor: 'A bola parece colada no pé.', desc: '+1 em drible.', effects: [b('drible', 1)] },
  { id: 'distribuidor_tatico', name: 'Distribuidor Tático', rarity: 'comum', focus: 'passe', flavor: 'Sabe onde cada companheiro vai estar.', desc: '+1 em passe e cruzamento.', effects: [b('passe', 1), b('cruzamento', 1)] },
  { id: 'olhos_de_gato', name: 'Olhos de Gato', rarity: 'comum', focus: 'reflexo', flavor: 'Enxerga a bola antes de ela sair do pé.', desc: '+1 em defesa do goleiro e interceptação.', effects: [b('defesa_gk', 1), b('interceptacao', 1)] },
  { id: 'carrapato', name: 'Carrapato', rarity: 'comum', focus: 'defesa', flavor: 'Gruda no atacante e não larga mais.', desc: '+1 em desarme.', effects: [b('desarme', 1)] },

  // ---------- Raras ----------
  { id: 'faro_de_gol', name: 'Faro de Gol', rarity: 'rara', focus: 'finalizacao', flavor: 'Sente o cheiro do gol dentro da área.', desc: '+1 em chute · +1 a mais dentro da área adversária.', effects: [b('chute', 1), b('chute', 1, 'na_area_adv'), b('cabecada', 1, 'na_area_adv')] },
  { id: 'arranque_explosivo', name: 'Arranque Explosivo', rarity: 'rara', focus: 'velocidade', flavor: 'Os primeiros três passos decidem tudo.', desc: '+1 casa de movimento sem a bola · corrida 3 mais barata.', effects: [{ k: 'alcance', tipo: 'movimento', valor: 1, cond: 'sem_bola' }], stamina: { sprint: -3 } },
  { id: 'corpo_de_aco', name: 'Corpo de Aço', rarity: 'rara', focus: 'fisico', flavor: 'Trombar com ele é trombar com um muro.', desc: '+1 em proteção e disputa aérea · +12 de fôlego máximo · +1 de fôlego por turno.', effects: [b('protecao', 1), b('aereo', 1)], stamina: { max: 12, regen: 1 } },
  { id: 'ginga_de_rua', name: 'Ginga de Rua', rarity: 'rara', focus: 'drible', flavor: 'Aprendeu a driblar na quadra do bairro.', desc: '+1 em drible · drible certo dá +10 de Fluxo.', effects: [b('drible', 1), { k: 'aoSucesso', roll: 'drible', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 10 }] }] },
  { id: 'passe_de_trivela', name: 'Passe de Trivela', rarity: 'rara', focus: 'passe', flavor: 'A bola faz a curva que ninguém espera.', desc: '+1 em passe e cruzamento · passe certo dá +5 de Fluxo.', effects: [b('passe', 1), b('cruzamento', 1), { k: 'aoSucesso', roll: 'passe', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 5 }] }] },
  { id: 'leitura_defensiva', name: 'Leitura Defensiva', rarity: 'rara', focus: 'defesa', flavor: 'Lê a jogada um segundo antes.', desc: '+1 em interceptação, bloqueio e desarme.', effects: [b('interceptacao', 1), b('bloqueio', 1), b('desarme', 1)] },
  { id: 'reflexo_felino', name: 'Reflexo Felino', rarity: 'rara', focus: 'reflexo', flavor: 'Salta antes de pensar.', desc: '+1 em defesa do goleiro · rerrola 1 falha crítica do goleiro por partida.', effects: [b('defesa_gk', 1), { k: 'rerrolar', roll: 'defesa_gk', usos: 1 }] },

  // ---------- Épicas ----------
  { id: 'canhao_de_fora', name: 'Canhão de Fora da Área', rarity: 'epica', focus: 'finalizacao', flavor: 'Distância não é desculpa.', desc: '+2 em chute de 5+ casas · +1 nos outros chutes.', effects: [b('chute', 1), b('chute', 1, 'chute_longe')] },
  { id: 'visao_espacial', name: 'Visão Espacial', rarity: 'epica', focus: 'passe', flavor: 'O campo inteiro cabe na cabeça.', desc: '+1 em passe e cruzamento · +1 de alcance de passe.', effects: [b('passe', 1), b('cruzamento', 1), { k: 'alcance', tipo: 'passe', valor: 1 }] },
  { id: 'pernas_de_borracha', name: 'Pernas de Borracha', rarity: 'epica', focus: 'drible', flavor: 'Ginga que desmonta qualquer marcador.', desc: '+1 em drible · drible certo deixa o marcador Desequilibrado.', effects: [b('drible', 1), { k: 'aoSucesso', roll: 'drible', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'desequilibrado' }] }] },
  { id: 'velocista_nato', name: 'Velocista Nato', rarity: 'epica', focus: 'velocidade', flavor: 'Ninguém alcança, ninguém acompanha.', desc: '+1 casa de movimento · corrida 4 mais barata.', effects: [{ k: 'alcance', tipo: 'movimento', valor: 1 }], stamina: { sprint: -4 } },
  { id: 'dominio_aereo', name: 'Domínio Aéreo', rarity: 'epica', focus: 'fisico', flavor: 'Bola alta é dele.', desc: '+2 em disputa aérea · +1 em cabeçada · +10 de fôlego máximo.', effects: [b('aereo', 2), b('cabecada', 1)], stamina: { max: 10 } },
  { id: 'cao_de_caca', name: 'Cão de Caça', rarity: 'epica', focus: 'defesa', flavor: 'Fareja a bola e não desiste.', desc: '+1 em desarme e interceptação · desarme certo deixa o adversário Desequilibrado.', effects: [b('desarme', 1), b('interceptacao', 1), { k: 'aoSucesso', roll: 'desarme', efeitos: [{ k: 'estado', alvo: 'alvo', estado: 'desequilibrado' }] }] },
  { id: 'muralha_viva', name: 'Muralha Viva', rarity: 'epica', focus: 'reflexo', flavor: 'O gol parece menor com ele embaixo da trave.', desc: '+1 em defesa do goleiro e disputa aérea · sai 1 casa além da área.', effects: [b('defesa_gk', 1), b('aereo', 1), { k: 'alcance', tipo: 'goleiro_area', valor: 1 }] },

  // ---------- Lendárias ----------
  { id: 'ego_de_artilheiro', name: 'Ego de Artilheiro', rarity: 'lendaria', focus: 'finalizacao', flavor: 'O gol é meu. Só meu.', desc: '+1 em chute · +1 a mais dentro da área · gol ou chute certo dá +20 de Fluxo.', effects: [b('chute', 1), b('chute', 1, 'na_area_adv'), b('cabecada', 2, 'na_area_adv'), { k: 'aoSucesso', roll: 'chute', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 20 }] }] },
  { id: 'metavisao', name: 'Metavisão', rarity: 'lendaria', focus: 'passe', flavor: 'Vê o jogo de cima, como num tabuleiro.', desc: '+2 em passe · aliados a até 2 casas ganham +1 em chute.', effects: [b('passe', 2), b('cruzamento', 1), { k: 'aura', raio: 2, roll: 'chute', value: 1 }] },
  { id: 'danca_caotica', name: 'Dança Caótica', rarity: 'lendaria', focus: 'drible', flavor: 'Nem ele sabe o que vai fazer.', desc: '+1 em drible · dribles seguidos acumulam até +2 · drible certo dá +10 de Fluxo.', effects: [b('drible', 1), { k: 'especial', id: 'ritmo', valor: 2 }, { k: 'aoSucesso', roll: 'drible', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 10 }] }] },
  { id: 'relampago', name: 'Relâmpago', rarity: 'lendaria', focus: 'velocidade', flavor: 'Quando você vê, ele já passou.', desc: '+1 casa de movimento · +1 em linha reta · corrida 5 mais barata.', effects: [{ k: 'alcance', tipo: 'movimento', valor: 1 }, { k: 'alcance', tipo: 'movimento_reta', valor: 1 }], stamina: { sprint: -5 } },
  { id: 'fisico_monstruoso', name: 'Físico Monstruoso', rarity: 'lendaria', focus: 'fisico', flavor: 'Força bruta em estado puro.', desc: '+2 em proteção · +1 em disputa aérea · não fica Caído · +18 de fôlego máximo.', effects: [b('protecao', 2), b('aereo', 1), { k: 'ignorar', regra: 'caido' }], stamina: { max: 18 } },
  { id: 'imperador_da_zaga', name: 'Imperador da Zaga', rarity: 'lendaria', focus: 'defesa', flavor: 'Comanda a defesa como um general.', desc: '+2 em desarme · aliados a até 2 casas ganham +1 em interceptação.', effects: [b('desarme', 2), b('interceptacao', 1), { k: 'aura', raio: 2, roll: 'interceptacao', value: 1 }] },
  { id: 'guardiao_absoluto', name: 'Guardião Absoluto', rarity: 'lendaria', focus: 'reflexo', flavor: 'Fecha o gol como uma porta de aço.', desc: '+2 em defesa do goleiro · errar o lado da leitura custa só −2.', effects: [b('defesa_gk', 2), { k: 'especial', id: 'zona_oposta', valor: -2 }] },

  // ---------- Míticas (o jogador escolhe 1 de 3) ----------
  { id: 'devorador_de_gols', name: 'Devorador de Gols', rarity: 'mitica', focus: 'finalizacao', flavor: 'Devora cada chance como um predador faminto.', desc: '+2 em chute · vantagem no chute dentro da área adversária · chute certo dá +25 de Fluxo.', effects: [b('chute', 2), b('cabecada', 2), { k: 'vantagem', roll: 'chute', cond: 'na_area_adv' }, { k: 'aoSucesso', roll: 'chute', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 25 }] }] },
  { id: 'olho_do_predador', name: 'Olho do Predador', rarity: 'mitica', focus: 'finalizacao', flavor: 'Enxerga o buraco na defesa antes de ele existir.', desc: '+1 em chute · finaliza de primeira ao receber passe · vantagem no chute logo depois de receber passe.', effects: [b('chute', 1), { k: 'especial', id: 'primeira' }, { k: 'vantagem', roll: 'chute', cond: 'recebeu_passe' }] },
  { id: 'visao_do_imperador', name: 'Visão do Imperador', rarity: 'mitica', focus: 'passe', flavor: 'O jogo inteiro dança conforme a vontade dele.', desc: '+2 em passe e cruzamento · o passe não rola contra a dificuldade · +1 de alcance de passe.', effects: [b('passe', 2), b('cruzamento', 2), { k: 'ignorar', regra: 'dc_passe' }, { k: 'alcance', tipo: 'passe', valor: 1 }] },
  { id: 'monstro_interior', name: 'Monstro Interior', rarity: 'mitica', focus: 'drible', flavor: 'Uma voz dentro dele pede: dribla todo mundo.', desc: '+2 em drible · vantagem no drible sem aliado a até 2 casas · dribles seguidos acumulam até +3.', effects: [b('drible', 2), { k: 'vantagem', roll: 'drible', cond: 'sem_aliado_2' }, { k: 'especial', id: 'ritmo', valor: 3 }] },
  { id: 'explosao_supersonica', name: 'Explosão Supersônica', rarity: 'mitica', focus: 'velocidade', flavor: 'Rompe a barreira do som com a bola no pé.', desc: '+1 casa de movimento · +2 em linha reta · corrida 7 mais barata · +2 de fôlego por turno.', effects: [{ k: 'alcance', tipo: 'movimento', valor: 1 }, { k: 'alcance', tipo: 'movimento_reta', valor: 2 }], stamina: { sprint: -7, regen: 2 } },
  { id: 'rei_do_campo', name: 'Rei do Campo', rarity: 'mitica', focus: 'fisico', flavor: 'O campo é o reino dele, e ninguém tira a coroa.', desc: '+2 em proteção e disputa aérea · Pressão pela metade com a bola · +25 de fôlego máximo.', effects: [b('protecao', 2), b('aereo', 2), { k: 'ignorar', regra: 'meia_pressao', cond: 'com_bola' }], stamina: { max: 25 } },
  { id: 'sombra_implacavel', name: 'Sombra Implacável', rarity: 'mitica', focus: 'defesa', flavor: 'Some do mapa e reaparece com a bola.', desc: '+2 em desarme e interceptação · quem você desarma rola com desvantagem · desarme certo dá +15 de Fluxo.', effects: [b('desarme', 2), b('interceptacao', 2), { k: 'desvantagemAlvo', roll: 'desarme' }, { k: 'aoSucesso', roll: 'desarme', efeitos: [{ k: 'recurso', recurso: 'fluxo', valor: 15 }] }] },
  { id: 'muralha_divina', name: 'Muralha Divina', rarity: 'mitica', focus: 'reflexo', flavor: 'Diante dele, o gol simplesmente fecha.', desc: '+2 em defesa do goleiro · rerrola 2 falhas críticas do goleiro por partida · errar o lado da leitura custa só −1.', effects: [b('defesa_gk', 2), { k: 'rerrolar', roll: 'defesa_gk', usos: 2 }, { k: 'especial', id: 'zona_oposta', valor: -1 }] },
];

const BY_ID = new Map(TRAITS.map((t) => [t.id, t]));
export const getTrait = (id: string): TraitDef | undefined => BY_ID.get(id);
export const traitsOf = (rarity: Rarity) => TRAITS.filter((t) => t.rarity === rarity);

/** Chance real (0–1) de cada raridade, já normalizada. */
export function traitOdds(): Record<Rarity, number> {
  const total = Object.values(TRAIT_ODDS).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(TRAIT_ODDS).map(([r, w]) => [r, w / total])) as Record<Rarity, number>;
}

export function rollTraitRarity(rng: () => number): Rarity {
  const odds = traitOdds();
  let u = rng();
  for (const r of ['mitica', 'lendaria', 'epica', 'rara'] as Rarity[]) {
    if (u < odds[r]) return r;
    u -= odds[r];
  }
  return 'comum';
}

export type TraitRoll = { rarity: Exclude<Rarity, 'mitica'>; trait: string } | { rarity: 'mitica'; choices: string[] };

/**
 * Sorteia um traço. `exclude` = traços que o jogador já tem (não repete; se não sobrar nenhum da raridade,
 * libera todos dela). Mítica devolve três opções para escolher.
 */
export function rollTrait(rng: () => number, exclude: string[] = []): TraitRoll {
  const rarity = rollTraitRarity(rng);
  let pool = traitsOf(rarity).filter((t) => !exclude.includes(t.id));
  if (!pool.length) pool = traitsOf(rarity);
  if (rarity === 'mitica') {
    const left = [...pool];
    const choices: string[] = [];
    while (choices.length < MYTHIC_TRAIT_CHOICES && left.length) choices.push(left.splice(Math.floor(rng() * left.length), 1)[0].id);
    return { rarity, choices };
  }
  return { rarity, trait: pool[Math.floor(rng() * pool.length)].id };
}

/** Fôlego extra somado de todos os traços. */
export function traitStamina(ids: string[] = []): Required<TraitStamina> {
  const out = { max: 0, regen: 0, sprint: 0 };
  for (const id of ids) {
    const s = getTrait(id)?.stamina;
    if (!s) continue;
    out.max += s.max ?? 0;
    out.regen += s.regen ?? 0;
    out.sprint += s.sprint ?? 0;
  }
  return out;
}
