// Formato de dados de passivas, técnicas e linhagens (docs/PLANO.md seções 6 e 7).
// Uma linhagem nova é só dados montados com estas peças.

import type { Attrs, AttrKey, Rarity } from './types';

/** Rolagens que um efeito pode afetar. */
export type RollTag =
  | 'chute'
  | 'cabecada'
  | 'passe'
  | 'cruzamento'
  | 'drible'
  | 'desarme'
  | 'interceptacao'
  | 'bloqueio'
  | 'aereo'
  | 'defesa_gk'
  | 'protecao';

/** Regras que um efeito pode desligar para quem tem o efeito. */
export type RuleId =
  | 'distancia_chute' // sem penalidade de distância no chute
  | 'canto' // sem penalidade de canto
  | 'zona_goleiro' // o goleiro não escolhe zona (sem bônus/penalidade de leitura)
  | 'bloqueio' // ninguém bloqueia o chute
  | 'interceptacao' // o passe não pode ser cortado no caminho
  | 'dc_passe' // o passe não rola contra a dificuldade (só interceptação)
  | 'caido' // não fica Caído
  | 'pressao' // não sofre Pressão
  | 'meia_pressao' // Pressão pela metade
  | 'marcado'; // não sofre Marcado

/** Condições para um efeito valer. */
export type Cond =
  | 'sem_bola'
  | 'com_bola'
  | 'sem_aliado_2' // nenhum aliado a até 2 casas
  | 'na_area_adv' // dentro da área adversária
  | 'zona_meio' // chute mirado na coluna do meio
  | 'zona_canto'
  | 'chute_longe' // chute de 5+ casas
  | 'passe_para_area' // passe/cruzamento que vai para a área que ele defende
  | 'moveu_3' // andou 3+ casas neste turno
  | 'entrou_area_livre' // entrou na área adversária por uma casa sem adversário colado
  | 'recebeu_passe' // recebeu passe desde o último turno
  | 'drible_seguido'; // driblou com sucesso no turno anterior

export type Target = 'self' | 'alvo' | 'aliado' | 'aliados_2' | 'adversarios_2';

export type StatusName =
  | 'caido'
  | 'desequilibrado'
  | 'fora_posicao'
  | 'marcado'
  | 'humilhado'
  | 'embalado'
  | 'em_fluxo'
  | 'protegendo';

export type Effect = { cond?: Cond } & (
  | { k: 'bonus'; roll: RollTag | 'qualquer'; value: number }
  | { k: 'vantagem'; roll: RollTag | 'qualquer' }
  /** O adversário da disputa rola com desvantagem. */
  | { k: 'desvantagemAlvo'; roll: RollTag | 'qualquer' }
  | { k: 'estado'; alvo: Target; estado: StatusName; turnos?: number; usos?: number }
  | { k: 'mover'; alvo: 'self' | 'aliado'; casas: number }
  | { k: 'ignorar'; regra: RuleId }
  | { k: 'alcance'; tipo: 'movimento' | 'movimento_reta' | 'passe' | 'reacao' | 'goleiro_area'; valor: number }
  | { k: 'recurso'; recurso: 'folego' | 'fluxo'; valor: number }
  /** Rerrola falha crítica (1 natural) N vezes por partida. */
  | { k: 'rerrolar'; roll: RollTag | 'qualquer'; usos: number }
  /** Bônus para aliados a até `raio` casas. */
  | { k: 'aura'; raio: number; roll: RollTag | 'qualquer'; value: number }
  /** Efeitos depois de uma rolagem bem-sucedida/fracassada desse tipo (passiva) ou da técnica. */
  | { k: 'aoSucesso'; roll?: RollTag; efeitos: Effect[] }
  | { k: 'aoFalhar'; roll?: RollTag; efeitos: Effect[] }
  /** Marca uma casa: se terminar nela e receber passe em até 2 turnos, o chute ganha vantagem. */
  | { k: 'marcarCasa' }
  /** Regra única implementada no motor (míticas e casos especiais). */
  | { k: 'especial'; id: SpecialId; valor?: number }
);

export type SpecialId =
  | 'copiar_tecnica' // copia a última técnica de ação usada a até 2 casas (1×/partida)
  | 'ritmo' // cada drible seguido acumula +1 (máx. valor)
  | 'zona_oposta' // errar a zona do lado oposto vale `valor` em vez de −4
  | 'ver_acao' // vê a ação planejada do portador colado (tela/IA)
  | 'ver_casas_livres' // vê casas sem cobertura (tela)
  | 'primeira'; // pode finalizar de primeira ao receber

export type TechKind = 'acao' | 'apoio' | 'reacao' | 'despertar';

/** Ação básica em que a técnica de ação se apoia. */
export type TechBase = 'chute' | 'passe' | 'cruzamento' | 'drible' | 'desarme' | 'nenhuma';

/** Gatilho de técnica de reação. */
export type Trigger = 'passe_perto' | 'chute_contra' | 'drible_contra' | 'desarme_contra' | 'cruzamento_area';

export interface TechLevel {
  name: string;
  /** Efeitos somados aos da técnica base. */
  effects?: Effect[];
  cost?: number;
  cooldown?: number;
}

export interface TechDef {
  id: string;
  lineage: string;
  name: string;
  kind: TechKind;
  /** Para técnicas de ação/Despertar com jogada: a ação básica usada. */
  base?: TechBase;
  /** Para reações: quando dispara. */
  trigger?: Trigger;
  /** Alvo que a técnica pede ao usar. */
  target?: 'nenhum' | 'aliado' | 'adversario' | 'casa';
  /** Alcance (casas) do alvo. */
  range?: number;
  cost: number;
  cooldown: number;
  effects: Effect[];
  /** Evolução I e II. */
  evolutions?: [TechLevel, TechLevel?];
  /** Variantes desbloqueadas pelo nível da linhagem (15 e 25). */
  variants?: { A: TechLevel; B: TechLevel };
  /** Descrição curta para a tela (o que acontece). */
  desc: string;
}

export interface PassiveDef {
  id: string;
  name: string;
  desc: string;
  effects: Effect[];
}

export interface TreeNode {
  id: string;
  /** Técnica (3), evolução (2), talento (1), Despertar (5). */
  type: 'tecnica' | 'evolucao' | 'talento' | 'despertar';
  cost: number;
  requires?: string;
  /** Basta um destes nós (talento: qualquer técnica da linhagem). */
  requiresAny?: string[];
  /** Técnica liberada ou evoluída. */
  tech?: string;
  /** Talento: efeito pequeno. */
  talent?: { kind: 'teto'; attr: AttrKey } | { kind: 'recarga' } | { kind: 'folego'; valor: number };
}

export interface LineageDef {
  id: string;
  name: string;
  rarity: Rarity;
  position: 'linha' | 'goleiro';
  style: string;
  /** Atributo da especialidade (+1 de teto quando é secundária). */
  specialty: AttrKey;
  /** Tetos de atributo quando é a principal. */
  caps: Attrs;
  passives: PassiveDef[];
  techniques: TechDef[];
  tree: TreeNode[];
}
