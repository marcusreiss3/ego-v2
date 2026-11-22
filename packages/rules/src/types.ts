import type { Attrs, Cell, ModeId, Rarity, Role, Team } from '@ego/content';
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
  | 'comandado';

export interface Status {
  id: StatusId;
  /** Turnos do time (caído) ou do próprio jogador restantes; 0 = até ser consumido. */
  turns: number;
  /** Usos restantes (em_fluxo); 0 = ilimitado dentro da duração. */
  uses: number;
  /** Quem aplicou (marcado). */
  by?: string;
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
  /** Bônus de rolagem vindo de equipamento por atributo (já limitado pelo item). */
  gear: Partial<Record<keyof Attrs, number>>;
  /** Usuário do Discord que controla; null = bot. */
  human: string | null;
  /** Dificuldade quando é bot. */
  difficulty: Difficulty;
}

export type Difficulty = 'facil' | 'normal' | 'dificil' | 'infernal';

export interface PlayerState extends PlayerSetup {
  pos: Cell;
  folego: number;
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
  /** Marcadores livres de técnicas (fase 2). */
  flags: Record<string, number>;
  stats: PlayerStats;
}

export interface MatchSetup {
  id: string;
  seed: string;
  mode: ModeId;
  ranked: boolean;
  /** Primeiro a N gols (null = só tempo). */
  firstTo: number | null;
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
  nextIdx: Record<Team, number>;
  focusNext: Record<Team, boolean>;
  kickoffTeam: Team;
  lastPass: { from: string; to: string; turn: number } | null;
  /** Último a tocar na bola de cada time (para assistência). */
  lastTouch: string | null;
  finished: boolean;
  winner: Team | 'draw' | null;
  rng: RngState;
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
  | { t: 'halftime' }
  | { t: 'reset' }
  | { t: 'end'; winner: Team | 'draw' };

export interface TurnResult {
  actor: string;
  events: MatchEvent[];
  summary: string;
}
