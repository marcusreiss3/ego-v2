// Blue Lock (etapa 2 da progressão): dados e regras puras da semana inteira. Plano em docs/blue-lock.md.
// O estado fica em packages/db/src/bluelock.ts; o pega-pega e a Prova dos 100, em packages/rules/src/{pega,prova}.ts.

import { noteAgainst, type EventReward, type EventStatLine } from './events';
import { getSchoolBot, SCHOOL_BOTS, type LineupSlot, type SchoolBot } from './school-bots';
import type { DrillId } from './training';
import type { AttrKey, ModeId, Role } from './types';

/** Função escolhida na inscrição: os mesmos lugares do 6v6 ('G' goleiro, '1' ATA, '2' PE, '3' PD, '4' MEI, '5' ZAG). */
export type BlRole = LineupSlot;
export const BL_LINE_ROLES: BlRole[] = ['1', '2', '3', '4', '5'];

export type BlStatus = 'inscricoes' | 'entrada' | 's1' | 'prova' | 'rivais' | 's3' | 'final' | 'encerrado' | 'cancelado';
export const BL_STATUS_LABEL: Record<BlStatus, string> = {
  inscricoes: 'Inscrições abertas',
  entrada: 'Teste de Entrada',
  s1: '1ª Seleção',
  prova: 'Prova dos 100',
  rivais: 'Batalha de Rivais',
  s3: '3ª Seleção e Wild Card',
  final: 'Blue Lock × Sub-20',
  encerrado: 'Encerrado',
  cancelado: 'Cancelado',
};

export type BlPhase = 's1' | 'rivais' | 'cinco' | 's3' | 'final';
export const BL_PHASE_LABEL: Record<BlPhase, string> = { s1: '1ª Seleção', rivais: 'Batalha de Rivais', cinco: 'Cinco do Mundo', s3: '3ª Seleção', final: 'Final · Sub-20' };

export const BL_RULES = {
  /** Quem nunca terminou um Regionais entra a partir deste nível (cerca de uma semana de missões; abre a 2ª linhagem). */
  minLevel: 10,
  /** Vagas de um bloco: 5 times de 5 na linha + goleiro. */
  teamKeys: ['V', 'W', 'X', 'Y', 'Z'],
  blockLine: 25,
  blockKeepers: 5,
  /** Passam da 1ª Seleção, por bloco. */
  s1Line: 12,
  s1Keepers: 4,
  /** Passam da Batalha de Rivais, por sala de 12. */
  rivalsLine: 9,
  rivalsKeepers: 3,
  /** Convocados: 2 por função. */
  squadLine: 10,
  squadKeepers: 2,
  /** Preferências na escolha do trio. */
  prefs: 3,
  /** Votação de quem roubar na Batalha de Rivais. */
  stealMs: 10 * 60_000,
  /** Nota máxima de quem faltou (a IA jogou por ele). */
  absentCap: 40,
  /** Pontos na Prova dos 100 que dão uma vida a mais no Wild Card. */
  lifeAt: 60,
  /** Diferença de nível dos adversários especiais para a média dos inscritos. */
  worldLevel: 12,
  sub20Level: 2,
} as const;

/** Tempo e regra de cada partida. `firstTo`: acaba no N-ésimo gol; `single`: um tempo só; `simHalf`: turnos por tempo na simulação. */
export interface BlFormat {
  halfMs: number;
  intervalMs: number;
  firstTo: number | null;
  single: boolean;
  /** Fração dos turnos normais de cada tempo quando a IA joga tudo. */
  sim: number;
  /** Empate decide nos pênaltis. */
  knockout: boolean;
}
const SHORT: BlFormat = { halfMs: 5 * 60_000, intervalMs: 60_000, firstTo: null, single: false, sim: 0.5, knockout: false };
export const BL_FORMAT: Record<BlPhase, BlFormat> = {
  s1: SHORT,
  s3: SHORT,
  cinco: SHORT,
  rivais: { halfMs: 6 * 60_000, intervalMs: 0, firstTo: 2, single: true, sim: 0.3, knockout: true },
  final: { halfMs: 10 * 60_000, intervalMs: 2 * 60_000, firstTo: null, single: false, sim: 1, knockout: true },
};
/** Gol de ouro da Batalha de Rivais empatada no fim do tempo; depois dele, pênaltis. */
export const BL_GOLDEN_MS = 2 * 60_000;

/** Campo pela quantidade de jogadores de linha: dupla, trio, quarteto e quinteto (o goleiro fica fora da conta). */
export const lineMode = (n: number): ModeId => (n <= 2 ? '3v3' : n === 3 ? '4v4' : n === 4 ? '5v5' : '6v6');

/** O quanto cada função rende em cada papel do campo (0 a 3). */
const FIT: Record<Exclude<BlRole, 'G'>, Record<Exclude<Role, 'goleiro'>, number>> = {
  '1': { atacante: 3, ponta: 2, meia: 1, zagueiro: 0 },
  '2': { atacante: 2, ponta: 3, meia: 2, zagueiro: 0 },
  '3': { atacante: 2, ponta: 3, meia: 2, zagueiro: 0 },
  '4': { atacante: 1, ponta: 2, meia: 3, zagueiro: 1 },
  '5': { atacante: 0, ponta: 1, meia: 2, zagueiro: 3 },
};
const SLOTS_OF: Record<number, { slot: string; role: Exclude<Role, 'goleiro'> }[]> = {
  2: [{ slot: '1', role: 'atacante' }, { slot: '2', role: 'zagueiro' }],
  3: [{ slot: '1', role: 'atacante' }, { slot: '2', role: 'ponta' }, { slot: '3', role: 'zagueiro' }],
  4: [{ slot: '1', role: 'atacante' }, { slot: '2', role: 'ponta' }, { slot: '3', role: 'ponta' }, { slot: '4', role: 'zagueiro' }],
  5: [{ slot: '1', role: 'atacante' }, { slot: '2', role: 'ponta' }, { slot: '3', role: 'ponta' }, { slot: '4', role: 'meia' }, { slot: '5', role: 'zagueiro' }],
};

/** Põe cada jogador de linha no lugar em que o time rende mais, num campo de `size` lugares (2 a 5). */
export function fitLineup<T extends { role: BlRole }>(line: T[], size = line.length): Record<string, T> {
  const slots = SLOTS_OF[Math.max(2, Math.min(5, size))];
  let best: { score: number; pick: number[] } = { score: -1, pick: [] };
  const go = (pick: number[], score: number) => {
    const p = line[pick.length];
    if (!p || pick.length === slots.length) return void (score > best.score && (best = { score, pick }));
    slots.forEach((s, i) => {
      if (pick.includes(i)) return;
      // no 6v6 a ponta certa (esquerda ou direita) desempata
      go([...pick, i], score + (p.role === 'G' ? 0 : FIT[p.role][s.role]) + (p.role === s.slot && slots.length === 5 ? 0.5 : 0));
    });
  };
  go([], 0);
  return Object.fromEntries(best.pick.map((i, k) => [slots[i].slot, line[k]]));
}
/** Lugares de linha de um campo de `size` jogadores. */
export const lineSlots = (size: number): string[] => SLOTS_OF[Math.max(2, Math.min(5, size))].map((s) => s.slot);
/** Lugar do 6v6 equivalente (para achar um bot ou comparar a Nota): '1' ATA, '2' ponta, '4' meia, '5' zagueiro. */
export const slotAs6v6 = (size: number, slot: string): BlRole =>
  slot === 'G' ? 'G' : size >= 5 ? (slot as BlRole) : ({ atacante: '1', ponta: '2', meia: '4', zagueiro: '5' } as const)[SLOTS_OF[Math.max(2, size)].find((s) => s.slot === slot)?.role ?? 'meia'];

/** Papel de um lugar no campo de `n` jogadores de linha (para mostrar "ATA", "PONTA", "ZAG"). */
export const slotRoleTag = (n: number, slot: string): string =>
  slot === 'G' ? 'GOL' : ({ atacante: 'ATA', ponta: 'PONTA', meia: 'MEI', zagueiro: 'ZAG' } as const)[SLOTS_OF[Math.max(2, Math.min(5, n))].find((s) => s.slot === slot)?.role ?? 'meia'];

// ---------- Nota ----------

/**
 * Desempenho esperado por função (lugar equivalente do 6v6) nas partidas curtas: valores de 5%, 15%… 95% em 400
 * partidas de cada tipo, níveis 6 a 18 (packages/rules/scripts/sim-bluelock.ts).
 */
const CURTA: Record<string, number[]> = {
  G: [0, 0, 0, 3.1, 3.1, 3.1, 5.6, 6.2, 6.2, 9.3],
  '1': [0.6, 1.6, 2, 2.6, 3.5, 5.2, 11.6, 13, 14.5, 24],
  '2': [0, 0, 0, 0, 0, 0, 0.6, 1.5, 2.6, 5],
  '3': [0, 0, 0, 0, 0.6, 1.5, 2.1, 3, 5.5, 12.5],
  '4': [0, 0, 0, 0, 0, 0, 0.6, 0.6, 1, 2.6],
  '5': [0, 0, 0, 0, 0.6, 0.6, 0.6, 1.2, 1.2, 3.2],
};
const CURTA_3: Record<string, number[]> = {
  G: [0, 0, 0, 2.5, 3.1, 3.1, 4.3, 6.2, 6.2, 9.3],
  '1': [0.6, 1.2, 2, 2.6, 3.6, 5, 9.6, 13, 15, 25],
  '2': [0, 0, 0, 0, 0.6, 1, 2, 2.6, 4, 10.1],
  '5': [0, 0, 0, 0, 0.6, 0.6, 0.6, 1.2, 2.6, 7.2],
};
const RIVAIS: Record<string, number[]> = {
  G: [0, 0, 0, 0, 2.5, 3.1, 3.1, 3.1, 5.6, 7],
  '1': [0, 0.6, 1, 1.4, 2, 2.7, 3.7, 7.5, 11.6, 15],
  '2': [0, 0, 0, 0, 0, 0.6, 1, 1.8, 2.9, 8],
  '5': [0, 0, 0, 0, 0.4, 0.6, 0.8, 1.6, 2.7, 5.5],
};
/** Nota (0 a 100) de uma partida do Blue Lock, comparada só com a mesma função na mesma fase. `size`: jogadores de linha. */
export function blMatchNote(phase: BlPhase, size: number, slot: string, stats: EventStatLine, result: 'win' | 'draw' | 'loss', peers: number[]): number {
  const base = phase === 'rivais' ? RIVAIS : size >= 5 ? CURTA : CURTA_3;
  const as = slotAs6v6(size, slot);
  return noteAgainst(base[as] ?? base['2'], stats, result, peers);
}
/** Nota do Teste de Entrada: 1º da sala 95, último 5. */
export const pegaNote = (place: number, size: number): number => 95 - ((place - 1) / Math.max(1, size - 1)) * 90;
/** Nota da Prova dos 100: chegar aos 100 vale de 50 (40 tentativas) a 100 (20 ou menos); sem chegar, metade dos pontos. */
export const provaNote = (points: number, attempts: number): number => (points >= PROVA.goal ? Math.min(100, 50 + (PROVA.attempts - attempts) * 2.5) : points / 2);

// ---------- Prova dos 100 ----------

/** Treinos que valem para cada função; com dois, o jogador escolhe. */
export const PROVA_DRILLS: Record<BlRole, DrillId[]> = {
  G: ['reflexo'],
  '1': ['finalizacao'],
  '2': ['circuito', 'arrancada'],
  '3': ['circuito', 'arrancada'],
  '4': ['rondo'],
  '5': ['muralha', 'duelo'],
};
export const PROVA = {
  goal: 100,
  attempts: 40,
  /** Pontos de cada opção = os do treino × isto. */
  mult: 2,
  /** Dificuldade: base e o quanto sobe aos 30 e aos 60 pontos. */
  dc: 11,
  steps: [{ at: 30, dc: 2 }, { at: 60, dc: 2 }],
} as const;
export const provaDc = (points: number): number => PROVA.dc + PROVA.steps.filter((s) => points >= s.at).reduce((n, s) => n + s.dc, 0);

// ---------- pega-pega ----------

export type PegaWeapon = 'chute' | 'passe' | 'drible';
export type PegaStance = 'esquiva' | 'corpo' | 'bote';
export const PEGA = {
  w: 11,
  h: 9,
  /** Jogadores por sala. */
  size: 12,
  /** Tempo real de um turno: ver o que aconteceu (`showMs`) e escolher (o resto). */
  turnMs: 15_000,
  showMs: 3_500,
  /** Cada turno vale 8 s da história: 17 × 8 = 136 s, o tempo médio que um jogador fica com a bola numa partida. */
  turns: 17,
  /** Distância do marcado que conta como "no perigo" (desempate do Teste). */
  risk: 3,
  /** Wild Card: turnos até alguém sair. */
  survivalTurns: 4,
} as const;
export const PEGA_WEAPONS: Record<PegaWeapon, { name: string; attrs: AttrKey[]; range: number; bonus: number; icon: string; desc: string }> = {
  chute: { name: 'Chute', attrs: ['finalizacao'], range: 5, bonus: 1, icon: 'acao-chute', desc: 'Finalização. Alcança longe; ruim contra Esquiva.' },
  passe: { name: 'Passe', attrs: ['passe', 'reflexo'], range: 3, bonus: 0, icon: 'acao-passe', desc: 'Passe ou Reflexo. Média distância; ruim contra Bote.' },
  drible: { name: 'Colado', attrs: ['drible', 'fisico', 'defesa'], range: 1, bonus: 5, icon: 'acao-drible', desc: 'Drible, Físico ou Defesa. Só encostado, com bônus; ruim contra Corpo.' },
};
/** Defesa: usa o melhor dos dois atributos, é forte contra uma arma e fraca contra outra. */
export const PEGA_STANCES: Record<PegaStance, { name: string; attrs: ['velocidade', 'drible'] | ['fisico', 'reflexo'] | ['defesa', 'passe']; good: PegaWeapon; bad: PegaWeapon; icon: string; desc: string }> = {
  esquiva: { name: 'Esquiva', attrs: ['velocidade', 'drible'], good: 'chute', bad: 'drible', icon: 'acao-corrida', desc: 'Velocidade ou Drible. Forte contra Chute, fraca contra Colado.' },
  corpo: { name: 'Corpo', attrs: ['fisico', 'reflexo'], good: 'drible', bad: 'passe', icon: 'acao-proteger', desc: 'Físico ou Reflexo. Forte contra Colado, fraco contra Passe.' },
  bote: { name: 'Bote', attrs: ['defesa', 'passe'], good: 'passe', bad: 'chute', icon: 'acao-desarme', desc: 'Defesa ou Passe. Forte contra Passe, fraco contra Chute.' },
};

// ---------- bots ----------

const b = (school: string, n: number, name: string, slot: LineupSlot, lineage: string, trait: string, number: number, look: SchoolBot['look'], bio: string): SchoolBot => ({ id: `${school}-${n}`, school, name, slot, lineage, trait, number, look, bio });

/** Os Cinco do Mundo (com goleiro): exibição de sábado. */
export const WORLD_BOTS: SchoolBot[] = [
  b('mundo', 1, 'Matthis', '1', 'loki', 'artilheiro', 9, { hair: 0, hairColor: '#e8e2d4', skin: 3, eyes: '#3aa86b' }, 'Acelera uma vez e o jogo acaba.'),
  b('mundo', 2, 'Ibáñez', '2', 'lavinho', 'ginga_de_rua', 11, { hair: 4, hairColor: '#1d1a22', skin: 2, eyes: '#a8642b', extra: 'brinco' }, 'Dança com a bola antes de passar por você.'),
  b('mundo', 3, 'Ashford', '3', 'chigiri', 'velocista_nato', 7, { hair: 5, hairColor: '#d9b25a', skin: 0, eyes: '#2b6cff' }, 'Quebra a linha antes de o zagueiro virar.'),
  b('mundo', 4, 'Reinhardt', '4', 'kaiser', 'passe_de_trivela', 10, { hair: 2, hairColor: '#d9b25a', skin: 0, eyes: '#1f9bb0' }, 'Chega na bola que era sua.'),
  b('mundo', 5, 'Bertolli', '5', 'lorenzo', 'imperador_da_zaga', 5, { hair: 7, hairColor: '#e8e2d4', skin: 1, eyes: '#c43f5a', extra: 'cicatriz' }, 'Ninguém passa duas vezes.'),
  b('mundo', 6, 'Okonkwo', 'G', 'gagamaru', 'reflexo_felino', 1, { hair: 6, hairColor: '#1d1a22', skin: 4, eyes: '#a8642b' }, 'Pega a bola que você já estava comemorando.'),
];
/** Seleção Sub-20 do Japão: adversária da final. */
export const SUB20_BOTS: SchoolBot[] = [
  b('sub20', 1, 'Kurobane', '1', 'barou', 'faro_de_gol', 9, { hair: 0, hairColor: '#1d1a22', skin: 1, eyes: '#c43f5a' }, 'Não divide a área com ninguém.'),
  b('sub20', 2, 'Sendo', '2', 'bachira', 'ginga_de_rua', 11, { hair: 4, hairColor: '#c7663a', skin: 1, eyes: '#a8642b' }, 'Prefere humilhar a fazer o gol.'),
  b('sub20', 3, 'Wakatsuki', '3', 'chigiri', 'arranque_explosivo', 7, { hair: 3, hairColor: '#2c3f8f', skin: 0, eyes: '#2b6cff' }, 'O corredor direito é dele.'),
  b('sub20', 4, 'Itsumi', '4', 'sae', 'visao_espacial', 10, { hair: 2, hairColor: '#7a1f2b', skin: 0, eyes: '#1f9bb0' }, 'O passe sai antes de você entender o lance.'),
  b('sub20', 5, 'Oribe', '5', 'aiku', 'imperador_da_zaga', 4, { hair: 5, hairColor: '#5b4a8a', skin: 2, eyes: '#7b3fc4', extra: 'faixa' }, 'Capitão. Lê o ataque inteiro sozinho.'),
  b('sub20', 6, 'Fukamachi', 'G', 'fukaku', 'olhos_de_gato', 1, { hair: 1, hairColor: '#1d1a22', skin: 1, eyes: '#3aa86b' }, 'Titular da seleção desde o sub-15.'),
];
export const BL_BOTS = [...WORLD_BOTS, ...SUB20_BOTS];

/** Bot por id; `akudo-1~2` é o segundo com o mesmo elenco (muitos blocos precisam de mais bots do que existem). */
export function getBlBot(id: string): SchoolBot | undefined {
  const [base, copy] = id.split('~');
  const bot = getSchoolBot(base) ?? BL_BOTS.find((x) => x.id === base);
  return bot && copy ? { ...bot, name: `${bot.name} ${copy === '2' ? 'II' : copy === '3' ? 'III' : copy}` } : bot;
}
/** Ids de bots para uma função, os melhores primeiro; repete o elenco com `~2`, `~3` se faltar. */
export function blBotIds(role: BlRole, n: number, used: Set<string>): string[] {
  const out: string[] = [];
  const pool = SCHOOL_BOTS.filter((x) => x.slot === role);
  for (let copy = 1; out.length < n; copy++) for (const p of pool) {
    const id = copy === 1 ? p.id : `${p.id}~${copy}`;
    if (out.length < n && !used.has(id)) (out.push(id), used.add(id));
  }
  return out;
}

// ---------- times ----------

export interface BlTeamInfo {
  id: string;
  name: string;
  tag: string;
  color: number;
}
const TEAM_COLORS: Record<string, number> = { V: 0xe11d48, W: 0x22d3ee, X: 0xf59e0b, Y: 0x22c55e, Z: 0x8b5cf6, A: 0x3b6cff, B: 0xe11d48, C: 0xf59e0b, D: 0x22c55e };
/**
 * Time pelo id guardado no banco: `V`, `V2` (bloco 2) na 1ª Seleção; `R1A` (sala 1, time A) na Batalha de Rivais; `C1` no
 * Cinco do Mundo; `D1` na 3ª Seleção; `bluelock`, `mundo` e `sub20`.
 */
export function blTeam(id: string): BlTeamInfo {
  if (id === 'mundo') return { id, name: 'Cinco do Mundo', tag: 'MUN', color: 0xe0b04a };
  if (id === 'sub20') return { id, name: 'Japão Sub-20', tag: 'S20', color: 0x1e3a8a };
  if (id === 'bluelock') return { id, name: 'Blue Lock XI', tag: 'BLL', color: 0x3b6cff };
  const r = /^R(\d+)([A-D])$/.exec(id);
  if (r) return { id, name: `Time ${r[2]}${r[1] === '1' ? '' : ` · sala ${r[1]}`}`, tag: `T${r[2]}`, color: TEAM_COLORS[r[2]] };
  const c = /^([CD])(\d+)$/.exec(id);
  if (c) return { id, name: c[1] === 'C' ? `Quinteto ${c[2]}` : `Dupla ${c[2]}+`, tag: `${c[1]}${c[2]}`, color: TEAM_COLORS['ABCD'[(Number(c[2]) - 1) % 4]] };
  const v = /^([V-Z])(\d*)$/.exec(id);
  if (v) return { id, name: `Time ${v[1]}${v[2] ? ` · bloco ${v[2]}` : ''}`, tag: `${v[1]}${v[2]}`, color: TEAM_COLORS[v[1]] };
  return { id, name: id, tag: id.slice(0, 3).toUpperCase(), color: 0x3b6cff };
}
/** Emblema do time em `assets/icons` (vazio = usa a sigla). */
export const blTeamIcon = (id: string) =>
  /^[V-Z]\d*$/.test(id) ? `time-${id[0].toLowerCase()}` : id === 'sub20' ? 'selecao-sub20' : id === 'mundo' ? 'cinco-do-mundo' : id === 'bluelock' ? 'trofeu-bluelock' : '';
export const blTeamId = (key: string, block: number) => (block > 1 ? `${key}${block}` : key);

// ---------- recompensas ----------

export type BlReach = 's1' | 's2' | 's3' | 'convocado';
export const BL_REACH_LABEL: Record<BlReach, string> = { s1: '1ª Seleção', s2: '2ª Seleção', s3: '3ª Seleção', convocado: 'Convocado' };
export const BL_REWARD: Record<BlReach, EventReward> = {
  s1: { coins: 700, xp: 350 },
  s2: { coins: 1200, xp: 550 },
  s3: { coins: 1800, xp: 800, shards: 15, item: 'rara' },
  convocado: { coins: 2800, xp: 1100, shards: 30, item: 'epica' },
};
/** Resultado da final, só para os convocados. */
export const BL_FINAL_REWARD = { win: { coins: 1500, xp: 500, ascensao: 2 }, loss: { coins: 500, xp: 0, ascensao: 0 } } as const;

export type BlAwardId = 'bl_numero1' | 'bl_sub20' | 'bl_wild' | 'bl_prova' | 'bl_melhor_G' | 'bl_melhor_1' | 'bl_melhor_2' | 'bl_melhor_3' | 'bl_melhor_4' | 'bl_melhor_5';
export const BL_AWARDS: Record<BlAwardId, { name: string; icon: string; desc: string; reward: EventReward }> = {
  bl_numero1: { name: 'Nº 1 do Blue Lock', icon: 'trofeu-bluelock', desc: 'Terminou em 1º no ranking', reward: { coins: 1000, xp: 400, shards: 20, item: 'lendaria' } },
  bl_sub20: { name: 'Venceu o Sub-20', icon: 'trofeu-copa', desc: 'Derrotou a seleção na final', reward: { coins: 0, xp: 0 } },
  bl_wild: { name: 'Wild Card', icon: 'wild-card', desc: 'Voltou pela repescagem', reward: { coins: 600, xp: 250 } },
  bl_prova: { name: 'Rei da Prova dos 100', icon: 'treino', desc: 'Melhor marca na Prova dos 100', reward: { coins: 600, xp: 250 } },
  bl_melhor_G: { name: 'Muro do Blue Lock', icon: 'acao-defesa', desc: 'Melhor goleiro', reward: { coins: 500, xp: 200 } },
  bl_melhor_1: { name: 'Ego do Ataque', icon: 'acao-chute', desc: 'Melhor atacante', reward: { coins: 500, xp: 200 } },
  bl_melhor_2: { name: 'Dono da Esquerda', icon: 'acao-corrida', desc: 'Melhor ponta esquerda', reward: { coins: 500, xp: 200 } },
  bl_melhor_3: { name: 'Dono da Direita', icon: 'acao-corrida', desc: 'Melhor ponta direita', reward: { coins: 500, xp: 200 } },
  bl_melhor_4: { name: 'Cérebro do Blue Lock', icon: 'acao-passe', desc: 'Melhor meia', reward: { coins: 500, xp: 200 } },
  bl_melhor_5: { name: 'Ego da Zaga', icon: 'acao-desarme', desc: 'Melhor zagueiro', reward: { coins: 500, xp: 200 } },
};
