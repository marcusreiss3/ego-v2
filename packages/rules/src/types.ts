import type { Attrs, Cell, ModeId, Rarity, Role, RollTag, RuleId, Team } from '@ego/content';
import type { DiceProfile, Die, Mod } from './dice';
import type { RngState } from './rng';

export type { Attrs, Cell, ModeId, Rarity, Role, Team };

export type StatusId =
  | 'caido'
  | 'desequilibrado'
  | 'fora_posicao'
  | 'marcado'
  | 'humilhado'
  | 'embalado'
  | 'em_fluxo'
  | 'protegendo'
  | 'pedindo'
  | 'tabela'
  | 'reposicao'
  | 'comandado'
  /** Acabou de ser driblado ou de perder a bola: não desarma nem reage até o próximo turno do próprio time passar. */
  | 'batido';

export interface Status {
  id: StatusId;
  /** Turnos do time (caído) ou do próprio jogador restantes; 0 = até ser consumido. */
  turns: number;
  /** Usos restantes (em_fluxo); 0 = ilimitado dentro da duração. */
  uses: number;
  /** Quem aplicou (marcado; batido: quem passou por ele ou tomou a bola). */
  by?: string;
  /** Turno da partida em que foi aplicado (batido). */
  since?: number;
}

export interface PlayerStats {
  goals: number;
  assists: number;
  shots: number;
  passes: number;
  passesOk: number;
  dribbles: number;
  dribblesOk: number;
  tackles: number;
  tacklesOk: number;
  interceptions: number;
  saves: number;
  turns: number;
}

export interface Buff {
  roll: RollTag | "qualquer";
  value: number;
  adv: -1 | 0 | 1;
  /** Desvantagem para o adversário da disputa. */
  foeAdv?: boolean;
  ignores?: RuleId[];
  uses: number;
  /** Turnos do próprio jogador até expirar. */
  turns: number;
  label: string;
}

export interface PlayerSetup {
  id: string;
  team: Team;
  keeper: boolean;
  role: Role;
  name: string;
  number: number;
  attrs: Attrs;
  /** Raridade da linhagem principal (define o perfil do dado). */
  rarity: Rarity;
  /** Linhagens (ids de conteúdo), a primeira é a principal. */
  lineages: string[];
  /** Técnicas montadas: até 4 ativas + 1 Despertar. */
  loadout: string[];
  /** Técnicas compradas e o nível de evolução (0 base, 1 Evo I, 2 Evo II). */
  techs?: Record<string, number>;
  /** Variante escolhida por técnica (nível 15/25 da linhagem). */
  variants?: Record<string, "A" | "B">;
  /** Bônus de rolagem vindo de equipamento por atributo (já limitado pelo item). */
  gear: Partial<Record<keyof Attrs, number>>;
  /** Efeitos de equipamento fora da rolagem (docs/PLANO.md seção 8). */
  gearFx?: GearFx;
  /** Traços do jogador (ids de conteúdo): bônus próprios e fôlego extra. */
  traits?: string[];
  /** Flow equipado (id de conteúdo): ativa sozinho quando a condição acontece, 1× por tempo. */
  flow?: string | null;
  /** Retrato na Activity (caminho servido pelo servidor: foto da ficha ou bot de escola). */
  portrait?: string | null;
  /** Visuais (só aparência, nunca entram nas regras): aura, trilha, entrada e comemoração. */
  cosmetics?: { aura?: string | null; trilha?: string | null; entrada?: string | null; comemoracao?: string | null };
  /** Usuário do Discord que controla; null = bot. */
  human: string | null;
  /** Dificuldade quando é bot. */
  difficulty: Difficulty;
}

export interface GearFx {
  /** Fôlego a mais por turno. */
  folegoRegen?: number;
  /** Fluxo ganho a mais, em %. */
  fluxoGanho?: number;
  /** Soma no custo da corrida. */
  sprintCusto?: number;
  /** Recarga a menos nas técnicas (talento da árvore, mínimo 1). */
  cdReduce?: number;
  /** Efeitos únicos de itens lendários. */
  uniques?: string[];
}

export type Difficulty = 'facil' | 'normal' | 'dificil' | 'infernal';

export interface PlayerState extends PlayerSetup {
  pos: Cell;
  folego: number;
  /** Fôlego máximo (Físico + traços). */
  folegoMax: number;
  fluxo: number;
  statuses: Status[];
  profile: DiceProfile;
  cooldowns: Record<string, number>;
  /** Técnica de reação armada (fase 2). */
  armed: string | null;
  /** Tempo (1 ou 2) em que já usou o Despertar. */
  awakenedHalf: number;
  /** Palpite de zona do goleiro humano para o próximo chute. */
  keeperGuess: number | null;
  /** Usos restantes de passivas "1 vez por partida". */
  oncePerMatch: Record<string, number>;
  /** Marcadores livres de técnicas (casa marcada, contadores de passivas). */
  flags: Record<string, number>;
  /** Bônus temporários de técnicas (próxima rolagem de um tipo). */
  buffs: Buff[];
  /** Técnica copiada (passiva de copiar). */
  copied: string | null;
  /** Fôlego reservado pela reação armada. */
  armedCost: number;
  stats: PlayerStats;
}

export interface MatchSetup {
  id: string;
  seed: string;
  mode: ModeId;
  ranked: boolean;
  /** Primeiro a N gols (null = só tempo). */
  firstTo: number | null;
  /** Turnos de cada time por tempo, no lugar do modo (partida oficial com relógio usa um teto alto). */
  turnsPerHalf?: number;
  /** Casas iniciais escolhidas pelo capitão, por time e lugar (visão do time A); sem elas, a formação do modo. */
  spots?: Partial<Record<Team, Record<string, Cell>>>;
  players: PlayerSetup[];
}

export interface BallState {
  holder: string | null;
  pos: Cell;
}

export interface MatchState {
  setup: MatchSetup;
  players: PlayerState[];
  ball: BallState;
  score: Record<Team, number>;
  half: 1 | 2;
  /** Turnos jogados por time no tempo atual. */
  teamTurns: Record<Team, number>;
  /** Turnos jogados na partida. */
  turn: number;
  actor: string;
  nextTeam: Team;
  /** Quem fez o último turno de cada time (o rodízio não repete). */
  lastActor: Record<Team, string | null>;
  focusNext: Record<Team, boolean>;
  /** Turnos de rodízio desde o último foco, e quem teve o último foco (por time). */
  rotSince: Record<Team, number>;
  lastFocus: Record<Team, string | null>;
  kickoffTeam: Team;
  lastPass: { from: string; to: string; turn: number; /** A bola trocou de dono depois do passe: não vale mais assistência. */ broken?: boolean } | null;
  /** Último a tocar na bola de cada time (para assistência). */
  lastTouch: string | null;
  finished: boolean;
  winner: Team | 'draw' | null;
  rng: RngState;
  /** Acréscimos: o tempo acabou com um ataque em andamento; o lance continua até terminar (ou acabar o limite). */
  stoppage?: { team: Team; left: number } | null;
  /** Pênalti marcado durante o jogo, esperando a cobrança. As escolhas ficam no servidor: este estado vai para todos. */
  penalty?: { shooter: string; keeper: string } | null;
}

// ---------- entrada do turno ----------

export type Zone = 0 | 1 | 2 | 3 | 4 | 5; // linha (0 alto, 1 baixo) × 3 + coluna (0 esq, 1 meio, 2 dir)
export type PassStyle = 'rasteiro' | 'alto' | 'espaco';
export type DribbleType = 'corte' | 'finta' | 'caneta' | 'chapeu' | 'arrancada' | 'giro';

export type ActionInput =
  | { kind: 'nada' }
  | { kind: 'passe'; style: PassStyle; target?: string; cell?: Cell }
  | { kind: 'cruzamento'; style: 'rasteiro' | 'alto'; cell: Cell }
  | { kind: 'chute'; zone: Zone }
  | { kind: 'drible'; type: DribbleType; target: string }
  | { kind: 'proteger' }
  | { kind: 'desarme'; target: string }
  | { kind: 'marcar'; target: string }
  | { kind: 'pedir' }
  | { kind: 'repor'; target: string }
  | { kind: 'comandar'; target: string; cell?: Cell }
  | { kind: 'ler'; zone: Zone }
  | { kind: 'tecnica'; tech: string; target?: string; cell?: Cell; zone?: Zone };

export interface TurnInput {
  /** Casa de destino do movimento (null = fica parado). */
  move?: Cell | null;
  sprint?: boolean;
  /** Técnica de apoio usada junto da ação (fase 2). */
  support?: { tech: string; target?: string; cell?: Cell } | null;
  action: ActionInput;
  /** Técnica de reação a armar (fase 2). */
  arm?: string | null;
  /** Usar o Fluxo cheio: Estado de Fluxo ou Despertar. */
  flow?: { use: 'estado' } | { use: 'despertar'; tech: string; target?: string; cell?: Cell } | null;
}

// ---------- eventos (para animação e explicação) ----------

export interface RollView {
  who: string;
  label: string;
  attr: number;
  die: Die;
  mods: Mod[];
  total: number;
  /** Contra quem / contra o quê. */
  vs: { who: string; label: string; die: Die; total: number } | { dc: number } | null;
  success: boolean;
  chance: number;
}

export type MatchEvent =
  | { t: 'move'; id: string; path: Cell[]; withBall: boolean }
  | { t: 'ball'; from: Cell; to: Cell; arc: number; kind: 'passe' | 'chute' | 'cruzamento' | 'afastar' | 'solta' }
  | { t: 'give'; id: string | null; pos: Cell }
  | { t: 'roll'; roll: RollView }
  | { t: 'status'; id: string; status: StatusId; on: boolean }
  | { t: 'text'; text: string; tone: 'info' | 'good' | 'bad' | 'goal' }
  | { t: 'tech'; id: string; tech: string; awakening: boolean }
  | { t: 'goal'; team: Team; scorer: string; assist: string | null }
  | { t: 'penalti'; shooter: string; keeper: string; zone: Zone; guess: Zone; result: 'gol' | 'defesa' | 'fora' }
  | { t: 'halftime' }
  | { t: 'reset' }
  | { t: 'end'; winner: Team | 'draw' };

export interface TurnResult {
  actor: string;
  events: MatchEvent[];
  summary: string;
}
