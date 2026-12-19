// Flow: a "zona" do jogador. Liberado no nível 15 (/perfil). Cada Flow é ligado a UM atributo: quando a
// condição de ativação acontece na partida, o jogador entra no Flow e ganha um buff NAQUELE atributo por
// alguns turnos (uma vez por tempo).
//
// - No nível 15 o jogador escolhe de graça um Flow inicial (um por atributo).
// - O giro de Flow (Ego Shards) dá Flows novos. Cada Flow é equilibrado individualmente: os mais raros não
//   são simplesmente "+ número", têm condições mais difíceis ou efeitos diferentes.
// - Flows do passe de batalha (`source: 'passe'`) são exclusivos e nunca saem no giro.

import { ATTR_TAGS } from './traits';
import type { AttrKey, Rarity } from './types';

export const FLOW_UNLOCK_LEVEL = 15;
/** Giro de Flow, em Ego Shards. O menor pacote (100) paga um giro. */
export const FLOW_ROLL_COST = 100;
export const FLOW_ROLL10_COST = FLOW_ROLL_COST * 9;
/** Flow repetido devolve parte do preço. */
export const FLOW_DUPLICATE_REFUND = 30;

/** Chance de cada raridade no giro de Flow (pesos relativos). */
export const FLOW_ODDS: Record<Rarity, number> = { comum: 40, rara: 33, epica: 19, lendaria: 7, mitica: 1 };

export type FlowTrigger =
  | 'na_area_adv' // começa o turno dentro da área adversária
  | 'com_bola' // começa o turno com a bola
  | 'pressionado' // com a bola e um adversário colado
  | 'time_com_bola' // o time tem a bola e ele não
  | 'adversario_perto' // portador adversário a até 2 casas
  | 'bola_na_area' // a bola está na área que ele defende
  | 'cansado' // fôlego abaixo de 40%
  | 'placar_atras' // o time está perdendo
  | 'placar_igual_2t' // empate no 2º tempo
  | 'segundo_tempo_com_bola' // 2º tempo e com a bola
  | 'fluxo_alto'; // medidor de Fluxo em 60% ou mais

export const FLOW_TRIGGER_LABEL: Record<FlowTrigger, string> = {
  na_area_adv: 'Começar o turno dentro da área adversária',
  com_bola: 'Começar o turno com a bola',
  pressionado: 'Estar com a bola e um adversário colado',
  time_com_bola: 'Seu time com a bola e você livre',
  adversario_perto: 'Portador adversário a até 2 casas',
  bola_na_area: 'Bola dentro da sua área',
  cansado: 'Fôlego abaixo de 40%',
  placar_atras: 'Seu time perdendo',
  placar_igual_2t: 'Empate no 2º tempo',
  segundo_tempo_com_bola: '2º tempo, com a bola',
  fluxo_alto: 'Medidor de Fluxo em 60% ou mais',
};

export interface FlowBuff {
  /** Bônus nas rolagens do atributo (velocidade: casas de movimento a mais). */
  value: number;
  /** Vantagem nas rolagens do atributo. */
  adv?: boolean;
  /** Turnos do próprio jogador que o Flow dura. */
  turns: number;
  /** Rolagens que o buff aguenta (por tipo de rolagem). */
  uses: number;
  /** Fôlego recuperado na hora de entrar no Flow. */
  folego?: number;
}

export interface FlowDef {
  id: string;
  name: string;
  attr: AttrKey;
  rarity: Rarity;
  trigger: FlowTrigger;
  buff: FlowBuff;
  flavor: string;
  /** inicial = escolha grátis no nível 15 · giro = sai no giro · passe = exclusivo do passe de batalha. */
  source: 'inicial' | 'giro' | 'passe';
}

export const FLOWS: FlowDef[] = [
  // ---------- iniciais (escolha grátis no nível 15) ----------
  { id: 'instinto_de_gol', name: 'Instinto de Gol', attr: 'finalizacao', rarity: 'comum', source: 'inicial', trigger: 'na_area_adv', buff: { value: 2, turns: 2, uses: 2 }, flavor: 'Dentro da área, o mundo desacelera.' },
  { id: 'maestro', name: 'Maestro', attr: 'passe', rarity: 'comum', source: 'inicial', trigger: 'com_bola', buff: { value: 2, turns: 2, uses: 1 }, flavor: 'Com a bola no pé, ele rege a orquestra.' },
  { id: 'ginga_viva', name: 'Ginga Viva', attr: 'drible', rarity: 'comum', source: 'inicial', trigger: 'pressionado', buff: { value: 2, turns: 2, uses: 2 }, flavor: 'Quanto mais apertam, mais solto ele fica.' },
  { id: 'disparada', name: 'Disparada', attr: 'velocidade', rarity: 'comum', source: 'inicial', trigger: 'time_com_bola', buff: { value: 1, turns: 2, uses: 1 }, flavor: 'Vê o espaço e explode atrás dele.' },
  { id: 'cerco', name: 'Cerco', attr: 'defesa', rarity: 'comum', source: 'inicial', trigger: 'adversario_perto', buff: { value: 2, turns: 2, uses: 2 }, flavor: 'Fecha o caminho como uma parede que anda.' },
  { id: 'coracao_de_ferro', name: 'Coração de Ferro', attr: 'fisico', rarity: 'comum', source: 'inicial', trigger: 'cansado', buff: { value: 2, turns: 3, uses: 2, folego: 15 }, flavor: 'O corpo pede para parar. Ele não ouve.' },
  { id: 'ultima_barreira', name: 'Última Barreira', attr: 'reflexo', rarity: 'comum', source: 'inicial', trigger: 'bola_na_area', buff: { value: 2, turns: 2, uses: 1 }, flavor: 'Ninguém passa. Não hoje.' },

  // ---------- raras ----------
  { id: 'sangue_frio', name: 'Sangue Frio', attr: 'finalizacao', rarity: 'rara', source: 'giro', trigger: 'placar_igual_2t', buff: { value: 3, turns: 3, uses: 1 }, flavor: 'Jogo empatado é quando ele mais gosta.' },
  { id: 'passe_da_virada', name: 'Passe da Virada', attr: 'passe', rarity: 'rara', source: 'giro', trigger: 'placar_atras', buff: { value: 2, turns: 3, uses: 2 }, flavor: 'Perdendo, ele enxerga todas as linhas.' },
  { id: 'pe_de_vento', name: 'Pé de Vento', attr: 'velocidade', rarity: 'rara', source: 'giro', trigger: 'fluxo_alto', buff: { value: 1, turns: 3, uses: 2, folego: 10 }, flavor: 'Embalado, ele vira vento.' },
  { id: 'bote_preciso', name: 'Bote Preciso', attr: 'defesa', rarity: 'rara', source: 'giro', trigger: 'bola_na_area', buff: { value: 3, turns: 2, uses: 1 }, flavor: 'Na própria área, não erra o tempo da bola.' },
  { id: 'segundo_folego', name: 'Segundo Fôlego', attr: 'fisico', rarity: 'rara', source: 'giro', trigger: 'cansado', buff: { value: 1, turns: 3, uses: 2, folego: 30 }, flavor: 'Quando todos cansam, ele recomeça.' },

  // ---------- épicas ----------
  { id: 'zona_do_artilheiro', name: 'Zona do Artilheiro', attr: 'finalizacao', rarity: 'epica', source: 'giro', trigger: 'na_area_adv', buff: { value: 1, adv: true, turns: 2, uses: 1 }, flavor: 'Um corredor de luz até o gol.' },
  { id: 'danca_sob_pressao', name: 'Dança sob Pressão', attr: 'drible', rarity: 'epica', source: 'giro', trigger: 'pressionado', buff: { value: 0, adv: true, turns: 2, uses: 2 }, flavor: 'A marcação vira palco.' },
  { id: 'leitura_total', name: 'Leitura Total', attr: 'defesa', rarity: 'epica', source: 'giro', trigger: 'adversario_perto', buff: { value: 1, adv: true, turns: 2, uses: 1 }, flavor: 'Já sabe para onde o atacante vai.' },
  { id: 'reflexo_de_ouro', name: 'Reflexo de Ouro', attr: 'reflexo', rarity: 'epica', source: 'giro', trigger: 'placar_atras', buff: { value: 2, adv: true, turns: 2, uses: 1 }, flavor: 'Perdendo, ele vira um gigante.' },

  // ---------- lendárias ----------
  { id: 'ego_desperto', name: 'Ego Desperto', attr: 'finalizacao', rarity: 'lendaria', source: 'giro', trigger: 'placar_atras', buff: { value: 3, adv: true, turns: 2, uses: 1, folego: 20 }, flavor: 'Atrás no placar, o ego acorda faminto.' },
  { id: 'olhar_imperial', name: 'Olhar Imperial', attr: 'passe', rarity: 'lendaria', source: 'giro', trigger: 'segundo_tempo_com_bola', buff: { value: 3, adv: true, turns: 2, uses: 2 }, flavor: 'No 2º tempo, o campo vira um tabuleiro.' },
  { id: 'trem_desgovernado', name: 'Trem Desgovernado', attr: 'fisico', rarity: 'lendaria', source: 'giro', trigger: 'com_bola', buff: { value: 3, turns: 2, uses: 2, folego: 20 }, flavor: 'Quem entra na frente sai voando.' },

  // ---------- mítica ----------
  { id: 'flow_absoluto', name: 'Flow Absoluto', attr: 'drible', rarity: 'mitica', source: 'giro', trigger: 'fluxo_alto', buff: { value: 3, adv: true, turns: 3, uses: 2, folego: 25 }, flavor: 'Tudo some. Só existe a bola e o gol.' },

  // ---------- exclusivos do passe de batalha ----------
  { id: 'coroa_do_campeao', name: 'Coroa do Campeão', attr: 'finalizacao', rarity: 'lendaria', source: 'passe', trigger: 'segundo_tempo_com_bola', buff: { value: 2, adv: true, turns: 2, uses: 1, folego: 15 }, flavor: 'Exclusivo do passe de batalha: a temporada é sua.' },
  { id: 'asas_do_ponta', name: 'Asas do Ponta', attr: 'velocidade', rarity: 'lendaria', source: 'passe', trigger: 'time_com_bola', buff: { value: 2, turns: 2, uses: 1, folego: 15 }, flavor: 'Exclusivo do passe de batalha: a linha lateral vira pista.' },
  { id: 'mente_de_xadrez', name: 'Mente de Xadrez', attr: 'passe', rarity: 'lendaria', source: 'passe', trigger: 'com_bola', buff: { value: 2, adv: true, turns: 2, uses: 1 }, flavor: 'Exclusivo do passe de batalha: três jogadas à frente.' },
];

const BY_ID = new Map(FLOWS.map((f) => [f.id, f]));
export const getFlow = (id: string | null | undefined): FlowDef | undefined => (id ? BY_ID.get(id) : undefined);
export const starterFlows = () => FLOWS.filter((f) => f.source === 'inicial');

/** Chance real de cada raridade no giro. */
export function flowOdds(): Record<Rarity, number> {
  const total = Object.values(FLOW_ODDS).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(FLOW_ODDS).map(([r, w]) => [r, w / total])) as Record<Rarity, number>;
}

/** Giro de Flow (nunca dá exclusivo do passe). */
export function rollFlow(rng: () => number): FlowDef {
  const odds = flowOdds();
  let u = rng();
  let rarity: Rarity = 'comum';
  for (const r of ['mitica', 'lendaria', 'epica', 'rara', 'comum'] as Rarity[]) {
    if (u < odds[r]) { rarity = r; break; }
    u -= odds[r];
  }
  const pool = FLOWS.filter((f) => f.source !== 'passe' && f.rarity === rarity);
  const list = pool.length ? pool : FLOWS.filter((f) => f.source !== 'passe');
  return list[Math.floor(rng() * list.length)];
}

/** Texto curto do efeito do Flow. */
export function flowBuffText(f: FlowDef, attrLabel: string): string {
  const parts: string[] = [];
  if (f.attr === 'velocidade') parts.push(`+${f.buff.value} casa${f.buff.value > 1 ? 's' : ''} de movimento`);
  else {
    if (f.buff.value) parts.push(`+${f.buff.value} em ${attrLabel}`);
    if (f.buff.adv) parts.push(`vantagem em ${attrLabel}`);
  }
  if (f.buff.folego) parts.push(`+${f.buff.folego} de fôlego`);
  const uses = f.attr === 'velocidade' ? '' : ` · ${f.buff.uses} rolagem${f.buff.uses > 1 ? 's' : ''}`;
  return `${parts.join(' · ')} por ${f.buff.turns} turno${f.buff.turns > 1 ? 's' : ''}${uses}`;
}

export const flowTags = (f: FlowDef) => ATTR_TAGS[f.attr];
