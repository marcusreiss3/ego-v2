// Eventos competitivos (progressão linear): Jogos Regionais → Blue Lock (o Sub-20 é a final) → Neo Egoist League.
// Aqui ficam só dados e regras puras; inscrições, tabela e partidas estão no banco (packages/db/src/events.ts).

import type { ItemRarity } from './items';
import type { ModeId } from './types';

export type EventKind = 'regionais';
export type EventStatus = 'inscricoes' | 'grupos' | 'mata' | 'encerrado' | 'cancelado';
export type EventStage = 'A' | 'B' | 'semi' | 'final';

/** As etapas da progressão, na ordem da obra. Só os Regionais têm mecânica pronta; o resto é convite/pré-inscrição. */
export const EVENT_PATH = [
  { id: 'regionais', name: 'Jogos Regionais', icon: 'trofeu-regional' },
  { id: 'bluelock', name: 'Blue Lock', icon: 'trofeu-bluelock' },
  { id: 'nel', name: 'Neo Egoist League', icon: 'trofeu-liga-neo' },
] as const;
export type PathStage = (typeof EVENT_PATH)[number]['id'];

export interface RegionalTeam {
  id: string;
  name: string;
  /** Sigla de 3 letras (placar, tabela). */
  tag: string;
  /** Cor da escola (barra do container, camisa na Activity). */
  color: number;
  /** Lema curto, só sabor. */
  motto: string;
}

export const REGIONAL_TEAMS: RegionalTeam[] = [
  { id: 'akudo', name: 'Akudo', tag: 'AKU', color: 0xe11d48, motto: 'Ataque sem freio' },
  { id: 'aomori', name: 'Aomori', tag: 'AOM', color: 0x2563eb, motto: 'Frio no gol, quente no peito' },
  { id: 'ichigan', name: 'Ichigan', tag: 'ICH', color: 0xd9bfa3, motto: 'Um time, um gol' },
  { id: 'hakuho', name: 'Hakuho', tag: 'HAK', color: 0xf8fafc, motto: 'Disciplina vence talento' },
  { id: 'daruma', name: 'Daruma', tag: 'DAR', color: 0xdc2626, motto: 'Cai sete, levanta oito' },
  { id: 'kanau', name: 'Kanau', tag: 'KAN', color: 0xe0b04a, motto: 'Sonho que vira placar' },
  { id: 'ikarigaoka', name: 'Ikarigaoka', tag: 'IKA', color: 0x2e9e5b, motto: 'A colina não recua' },
  { id: 'matsukaze', name: 'Matsukaze', tag: 'MAT', color: 0x8fae3b, motto: 'Vento entre os pinheiros' },
];

export const getRegionalTeam = (id: string) => REGIONAL_TEAMS.find((t) => t.id === id);

export const EVENT_RULES = {
  /** Modo das partidas oficiais: 5 na linha + goleiro, campo 19×13. */
  mode: '6v6' as ModeId,
  /** Jogadores por equipe: os 6 lugares do 6v6. Vaga que sobra, um bot da escola completa. */
  teamMax: 6,
  /** Vagas de linha por equipe (goleiro não entra nelas). */
  lineMax: 5,
  /** Vaga exclusiva de goleiro: jogador de linha não ocupa. */
  keeperMax: 1,
  /** Cada tempo dura 10 minutos de relógio, com 2 minutos de intervalo (20 min + 2). */
  halfMs: 10 * 60_000,
  intervalMs: 2 * 60_000,
  /** A sala da partida abre antes do apito (aquecimento, escalação, chegada). */
  roomOpensMs: 10 * 60_000,
  /** Sem ninguém na sala até X depois do horário, a partida é simulada (fichas jogadas pela IA). */
  noShowGraceMs: 3 * 60_000,
  /** Turnos humanos perdidos seguidos até a IA assumir (o jogador volta com um clique). */
  afkTurns: 2,
  /** Partida "jogando" sem resultado depois disso (servidor caiu): é simulada. */
  staleMatchMs: 45 * 60_000,
  /** Convite da próxima etapa: sai até 24h depois do fim (padrão: 10 min). */
  nextStageDelayMs: 10 * 60_000,
  /**
   * Padrões do /eventoadm criar: uma semana. Com a janela e sem tempos próprios, a 1ª rodada é no dia seguinte ao
   * anúncio, na hora da janela (anúncio na segunda → grupos de terça a quinta, semis na sexta, final no sábado), e as
   * inscrições fecham `drawBeforeMin` antes dela (sorteio e escalações).
   */
  defaults: {
    /** Só quando a staff pede minutos de inscrição (sem isso vale o calendário do dia seguinte). */
    registrationMin: 24 * 60,
    drawBeforeMin: 3 * 60,
    /** Com janela: preparo mínimo antes da 1ª rodada (ela cai na próxima abertura da janela depois disso). */
    firstMatchMin: 12 * 60,
    roundGapMin: 24 * 60,
    maxDiff: 0,
    /** Janela dos jogos (fuso do servidor): a sala abre às 15h e a partida começa até as 20h. */
    startHour: 15,
    endHour: 20,
  },
  /** Dias sem jogo, véspera, Natal e virada do ano (fuso do servidor): a rodada que cairia neles vai para o próximo dia livre. */
  pauses: ['2026-12-24', '2026-12-25', '2026-12-30', '2026-12-31', '2027-01-01'] as readonly string[],
  /** Abertura semanal adiada (segunda → dia em que sai): em 28/12 ainda tem a final do Regionais anterior. */
  delayedOpenings: { '2026-12-28': '2026-12-29' } as Readonly<Record<string, string>>,
  /** Com janela: aviso de última chamada antes do limite. */
  lastCallMs: 60 * 60_000,
} as const;

/**
 * Partida com janela: pode começar antes do limite quando a maioria dos escalados de cada escola aceitou (e está
 * na sala). Escola só de bots não precisa aceitar. `owners` = humanos escalados de cada lado.
 */
export function acceptStatus(owners: string[], ready: (id: string) => boolean): { accepted: number; need: number; ok: boolean } {
  const accepted = owners.filter(ready).length;
  const need = owners.length ? Math.floor(owners.length / 2) + 1 : 0;
  return { accepted, need, ok: accepted >= need };
}

/** Critérios de desempate na fase de grupos, na ordem. */
export const TIEBREAKERS = ['Pontos', 'Vitórias', 'Saldo de gols', 'Gols marcados', 'Confronto direto', 'Menos gols sofridos', 'Sorteio'] as const;

/** Rodadas da fase de grupos (4 equipes, todos contra todos): pares por índice do grupo. */
export const GROUP_ROUNDS: [number, number][][] = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [3, 1],
  ],
  [
    [3, 0],
    [1, 2],
  ],
];

export const STAGE_LABEL: Record<EventStage, string> = { A: 'Grupo A', B: 'Grupo B', semi: 'Semifinal', final: 'Final' };

// ---------- recompensas ----------

export interface EventReward {
  coins: number;
  xp: number;
  shards?: number;
  /** Item sorteado de um espaço aleatório. */
  item?: ItemRarity;
}

export type Placement = 'campeao' | 'vice' | 'semi' | 'grupos';
export const PLACEMENT_LABEL: Record<Placement, string> = { campeao: 'Campeão', vice: 'Vice-campeão', semi: 'Semifinalista', grupos: 'Fase de grupos' };

/** Por colocação da equipe (todo inscrito recebe a da sua equipe; ninguém fica de fora da próxima etapa). */
export const PLACEMENT_REWARD: Record<Placement, EventReward> = {
  campeao: { coins: 2500, xp: 900, shards: 30, item: 'epica' },
  vice: { coins: 1600, xp: 650, shards: 15, item: 'rara' },
  semi: { coins: 1100, xp: 450 },
  grupos: { coins: 600, xp: 300 },
};

/** Por partida oficial jogada (quem esteve em campo), além da maestria normal. */
export const OFFICIAL_MATCH_COINS = { win: 150, draw: 90, loss: 60 } as const;

export type AwardId = 'campeao' | 'artilheiro' | 'garcom' | 'mvp' | 'muralha' | 'destaque_final';

export const AWARDS: Record<AwardId, { name: string; icon: string; desc: string; reward: EventReward }> = {
  campeao: { name: 'Campeão Regional', icon: 'trofeu-regional', desc: 'Levantou a taça dos Regionais', reward: { coins: 0, xp: 0 } },
  artilheiro: { name: 'Artilheiro', icon: 'acao-chute', desc: 'Mais gols no campeonato', reward: { coins: 800, xp: 300, item: 'epica' } },
  garcom: { name: 'Garçom', icon: 'acao-passe', desc: 'Mais assistências', reward: { coins: 600, xp: 250 } },
  mvp: { name: 'MVP', icon: 'despertar', desc: 'Melhor média do campeonato: nota por posição, gols, assistências e gols sofridos', reward: { coins: 1000, xp: 400, shards: 20, item: 'lendaria' } },
  muralha: { name: 'Muralha', icon: 'acao-defesa', desc: 'Melhor desempenho defensivo', reward: { coins: 600, xp: 250 } },
  destaque_final: { name: 'Destaque da Final', icon: 'trofeu-copa', desc: 'Melhor em campo na final', reward: { coins: 500, xp: 200 } },
};

export interface EventStatLine {
  goals: number;
  assists: number;
  shots: number;
  passesOk: number;
  dribblesOk: number;
  tacklesOk: number;
  interceptions: number;
  saves: number;
}

/** Desempenho bruto: gol vale mais, defesa conta. Só compara quem joga na mesma posição (entre posições, `matchNote`). */
export function performanceScore(s: EventStatLine): number {
  return s.goals * 10 + s.assists * 6 + s.shots + s.passesOk * 0.6 + s.dribblesOk * 1.5 + s.tacklesOk * 2 + s.interceptions * 2 + s.saves * 2.5;
}

/**
 * Desempenho bruto esperado por lugar do 6v6: valores de 5%, 15%… 95% em ~7.900 partidas simuladas com os bots das
 * escolas (níveis 5 a 20). Sem isto o atacante era o MVP em ~75% dos jogos e zagueiro e meia quase nunca.
 */
const NOTE_BASE: Record<string, number[]> = {
  G: [0, 2.5, 3.1, 5.6, 6.2, 6.2, 8.7, 9.3, 12.4, 15.5],
  '1': [1.8, 3.2, 4.6, 6.4, 11.6, 14, 16, 19, 26, 36.5],
  '2': [0, 0, 0, 0.6, 0.6, 1.5, 2.5, 3.2, 5.2, 9.6],
  '3': [0, 0, 0.6, 1.5, 2.1, 3.1, 4.1, 5.8, 8.7, 15],
  '4': [0, 0, 0, 0.6, 0.6, 1, 1.2, 2.6, 3.2, 7.2],
  '5': [0, 0, 0.6, 0.6, 1.2, 1.2, 1.8, 2.6, 3.8, 7.8],
};

/** Fração (0 a 1) dos jogos simulados daquela posição que ficam abaixo deste desempenho. */
function baseRank(q: readonly number[], score: number): number {
  const below = q.filter((v) => v < score).length;
  const same = q.filter((v) => v === score).length;
  if (same) return (below + same / 2) / 10;
  if (!below) return 0;
  // passou do maior valor da tabela: aproxima de 1 sem empatar
  if (below === 10) return 1 - 0.05 / (1 + (score - q[9]) / q[9]);
  return (below - 0.5 + (score - q[below - 1]) / (q[below] - q[below - 1])) / 10;
}

/**
 * Nota da partida, 0 a 100: o desempenho comparado só com quem joga na mesma posição, mais o resultado (vitória 8,
 * empate 3). `peers` = desempenho de todos daquela posição no campeonato; com poucos jogos, a tabela simulada pesa mais.
 */
export function matchNote(slot: string, stats: EventStatLine, result: 'win' | 'draw' | 'loss', peers: number[] = []): number {
  return noteAgainst(NOTE_BASE[slot] ?? NOTE_BASE['4'], stats, result, peers);
}

/** A mesma conta da `matchNote` com outra tabela de desempenho esperado (`base`: valores de 5%, 15%… 95%). */
export function noteAgainst(base: readonly number[], stats: EventStatLine, result: 'win' | 'draw' | 'loss', peers: number[] = []): number {
  const score = performanceScore(stats);
  const below = peers.filter((v) => v < score).length + peers.filter((v) => v === score).length / 2;
  const rank = (baseRank(base, score) * 10 + below) / (10 + peers.length);
  return rank * 92 + (result === 'win' ? 8 : result === 'draw' ? 3 : 0);
}

/** O que decide o jogo soma por fora da nota por posição, sem limite (medido em packages/rules/scripts/sim-mvp.ts). */
export const MVP_POINTS = { goal: 6, assist: 5, cleanSheet: 8, conceded: { G: 4, '5': 2 } as Record<string, number> } as const;

/** Campeonatos criados antes disto terminam com o MVP e o Destaque da Final pela regra antiga (só a `matchNote`). */
export const MVP_POINTS_FROM = Date.parse('2026-12-27T00:00:00-03:00');

/**
 * Pontos de melhor em campo: a nota por posição mais gols e assistências; goleiro e zagueiro perdem por gol sofrido e
 * ganham se o time não sofrer nenhum. Pode passar de 100.
 */
export function mvpScore(note: number, slot: string, stats: EventStatLine, conceded: number): number {
  const lose = MVP_POINTS.conceded[slot] ?? 0;
  return note + stats.goals * MVP_POINTS.goal + stats.assists * MVP_POINTS.assist - conceded * lose + (lose && !conceded ? MVP_POINTS.cleanSheet : 0);
}

/** Nota do campeonato: média das partidas, puxada para 50 em quem jogou pouco (um jogo bom não vence cinco bons). */
export const eventNote = (notes: number[]): number => (notes.reduce((n, v) => n + v, 0) + 100) / (notes.length + 2);

/** Nota defensiva (Muralha). */
export function defenseScore(s: EventStatLine): number {
  return s.tacklesOk * 2 + s.interceptions * 2 + s.saves * 2.5;
}

/** Nomes das posições da escalação oficial (lugares do 6v6). */
export const LINEUP_LABEL: Record<string, string> = { G: 'Goleiro', '1': 'Atacante', '2': 'Ponta esquerda', '3': 'Ponta direita', '4': 'Meia', '5': 'Zagueiro' };
export const LINEUP_TAG: Record<string, string> = { G: 'GOL', '1': 'ATA', '2': 'PE', '3': 'PD', '4': 'MEI', '5': 'ZAG' };
export const LINEUP_ORDER = ['G', '5', '4', '2', '3', '1'] as const;
