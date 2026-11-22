// Geração de jogadores bot e de partidas de teste.

import { getMode, type Attrs, type AttrKey, type ModeId, type Rarity, type Role } from '@ego/content';
import type { Difficulty, MatchSetup, PlayerSetup, Team } from './types';

const ROLE_PRIORITY: Record<Role, AttrKey[]> = {
  atacante: ['finalizacao', 'drible', 'velocidade', 'passe', 'fisico', 'defesa'],
  ponta: ['velocidade', 'drible', 'passe', 'finalizacao', 'fisico', 'defesa'],
  meia: ['passe', 'drible', 'velocidade', 'defesa', 'finalizacao', 'fisico'],
  zagueiro: ['defesa', 'fisico', 'passe', 'velocidade', 'drible', 'finalizacao'],
  goleiro: ['reflexo', 'fisico', 'defesa', 'passe', 'velocidade', 'drible'],
};

/** Pontos de atributo até o nível (1 por nível + 1 a cada 5), docs/PLANO.md seção 5. */
export function attrPointsAt(level: number): number {
  const lv = Math.max(1, Math.min(50, level));
  return lv - 1 + Math.floor(lv / 5);
}

export const RARITY_EXTRA: Record<Rarity, number> = { comum: 0, rara: 3, epica: 6, lendaria: 9, mitica: 12 };
export const RARITY_PEAK: Record<Rarity, number> = { comum: 10, rara: 12, epica: 13, lendaria: 15, mitica: 17 };

/** Atributos de um bot: começa em 3 e distribui pelos atributos da posição, respeitando o pico da raridade. */
export function botAttrs(role: Role, level: number, rarity: Rarity): Attrs {
  const a: Attrs = { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 };
  let pts = attrPointsAt(level) + Math.round((RARITY_EXTRA[rarity] * Math.min(50, level)) / 50);
  const prio = ROLE_PRIORITY[role];
  const peak = RARITY_PEAK[rarity];
  const caps = prio.map((_, i) => Math.max(6, peak - i * 2));
  while (pts > 0) {
    let moved = false;
    for (let i = 0; i < prio.length && pts > 0; i++) {
      // peso: os primeiros recebem mais pontos por rodada
      const rounds = i < 2 ? 2 : 1;
      for (let r = 0; r < rounds && pts > 0; r++) {
        if (a[prio[i]] >= caps[i]) break;
        a[prio[i]]++;
        pts--;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return a;
}

const NAMES: Record<Team, string[]> = {
  A: ['Isagi', 'Bachira', 'Chigiri', 'Kunigami', 'Gagamaru'],
  B: ['Rin', 'Nagi', 'Reo', 'Barou', 'Aiku'],
};

export interface QuickOpts {
  level?: number;
  rarity?: Rarity;
  difficulty?: Difficulty;
  /** Sobrescreve por time. */
  teams?: Partial<Record<Team, { level?: number; rarity?: Rarity; difficulty?: Difficulty }>>;
  seed?: string;
  firstTo?: number | null;
}

/** Partida só de bots (ou base para colocar humanos depois). */
export function quickSetup(mode: ModeId, o: QuickOpts = {}): MatchSetup {
  const m = getMode(mode);
  const players: PlayerSetup[] = [];
  for (const team of ['A', 'B'] as Team[]) {
    const t = { level: o.level ?? 20, rarity: o.rarity ?? 'epica', difficulty: o.difficulty ?? 'normal', ...o.teams?.[team] } as { level: number; rarity: Rarity; difficulty: Difficulty };
    m.formation.forEach((f, i) => {
      players.push({
        id: team + f.slot,
        team,
        keeper: false,
        role: f.role,
        name: NAMES[team][i] ?? `${team}${f.slot}`,
        number: f.number,
        attrs: botAttrs(f.role, t.level, t.rarity),
        rarity: t.rarity,
        lineages: [],
        loadout: [],
        gear: {},
        human: null,
        difficulty: t.difficulty,
      });
    });
    players.push({
      id: team + 'G',
      team,
      keeper: true,
      role: 'goleiro',
      name: NAMES[team][4],
      number: 1,
      attrs: botAttrs('goleiro', t.level, t.rarity),
      rarity: t.rarity,
      lineages: [],
      loadout: [],
      gear: {},
      human: null,
      difficulty: t.difficulty,
    });
  }
  return { id: `quick-${mode}`, seed: o.seed ?? `${mode}-${Math.random()}`, mode, ranked: false, firstTo: o.firstTo ?? null, players };
}
