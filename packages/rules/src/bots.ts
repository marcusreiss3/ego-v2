// Geração de jogadores bot e de partidas de teste.

import { getLineage, getMode, lineagesBy, RARITIES, type Attrs, type AttrKey, type LineageDef, type ModeId, type Rarity, type Role } from '@ego/content';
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

/**
 * Atributos de um bot: começa em 3 e distribui pelos atributos da posição até os tetos da linhagem
 * (ou, sem linhagem, até uma forma genérica com o pico da raridade). Pontos que não cabem ficam sem uso.
 */
export function botAttrs(role: Role, level: number, rarity: Rarity, lineage?: LineageDef): Attrs {
  const a: Attrs = { finalizacao: 3, passe: 3, drible: 3, velocidade: 3, defesa: 3, fisico: 3, reflexo: 3 };
  let pts = attrPointsAt(level) + Math.round((RARITY_EXTRA[rarity] * Math.min(50, level)) / 50);
  const prio = ROLE_PRIORITY[role];
  const peak = RARITY_PEAK[rarity];
  const capOf = (k: AttrKey, i: number) => (lineage ? lineage.caps[k] : Math.max(6, peak - i * 2));
  while (pts > 0) {
    let moved = false;
    for (let i = 0; i < prio.length && pts > 0; i++) {
      const rounds = i < 2 ? 2 : 1;
      for (let r = 0; r < rounds && pts > 0; r++) {
        if (a[prio[i]] >= capOf(prio[i], i)) break;
        a[prio[i]]++;
        pts--;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return a;
}

/** Linhagem de um bot: da raridade pedida e da posição (goleiro sem mítica usa lendária). */
export function pickLineage(rarity: Rarity, keeper: boolean, index: number): LineageDef | undefined {
  const pos = keeper ? 'goleiro' : 'linha';
  let r = RARITIES.indexOf(rarity);
  while (r >= 0) {
    const pool = lineagesBy(RARITIES[r], pos);
    if (pool.length) return pool[index % pool.length];
    r--;
  }
  return undefined;
}

/** Técnicas que um bot leva para a partida, conforme o nível (espaços: 1/5/15/25; Despertar a partir do 20). */
export function botLoadout(l: LineageDef | undefined, level: number): { loadout: string[]; techs: Record<string, number> } {
  if (!l) return { loadout: [], techs: {} };
  const slots = level >= 25 ? 4 : level >= 15 ? 3 : level >= 5 ? 2 : 1;
  const actives = l.techniques.filter((t) => t.kind !== 'despertar').slice(0, slots).map((t) => t.id);
  const awakening = level >= 20 ? l.techniques.find((t) => t.kind === 'despertar')?.id : undefined;
  const loadout = awakening ? [...actives, awakening] : actives;
  const evo = level >= 30 ? 2 : level >= 10 ? 1 : 0;
  return { loadout, techs: Object.fromEntries(loadout.map((id) => [id, evo])) };
}

const NAMES: Record<Team, string[]> = {
  // o 5º nome é do goleiro; o 6º só entra no 6v6 (5 na linha)
  A: ['Isagi', 'Bachira', 'Chigiri', 'Kunigami', 'Gagamaru', 'Hiori'],
  B: ['Rin', 'Nagi', 'Reo', 'Barou', 'Aiku', 'Otoya'],
};

export interface TeamOpts {
  level?: number;
  rarity?: Rarity;
  difficulty?: Difficulty;
  /** Força uma linhagem para todos os jogadores de linha do time. */
  lineage?: string;
  /** Sem linhagem (partida de regras puras). */
  plain?: boolean;
}

export interface QuickOpts extends TeamOpts {
  teams?: Partial<Record<Team, TeamOpts>>;
  seed?: string;
  firstTo?: number | null;
}

function botPlayer(team: Team, slot: string, role: Role, name: string, number: number, keeper: boolean, t: Required<Pick<TeamOpts, 'level' | 'rarity' | 'difficulty'>> & TeamOpts, index: number): PlayerSetup {
  const forced = t.lineage && !keeper ? getLineage(t.lineage) : undefined;
  const l = t.plain ? undefined : forced ?? pickLineage(t.rarity, keeper, index);
  const rarity = l?.rarity ?? t.rarity;
  const { loadout, techs } = botLoadout(l, t.level);
  return {
    id: team + slot,
    team,
    keeper,
    role,
    name,
    number,
    attrs: botAttrs(role, t.level, rarity, l),
    rarity,
    lineages: l ? [l.id] : [],
    loadout,
    techs,
    gear: {},
    human: null,
    difficulty: t.difficulty,
  };
}

/** Partida só de bots (ou base para colocar humanos depois). */
export function quickSetup(mode: ModeId, o: QuickOpts = {}): MatchSetup {
  const m = getMode(mode);
  const players: PlayerSetup[] = [];
  for (const team of ['A', 'B'] as Team[]) {
    const t = { level: o.level ?? 20, rarity: o.rarity ?? 'epica', difficulty: o.difficulty ?? 'normal', lineage: o.lineage, plain: o.plain, ...o.teams?.[team] } as Required<Pick<TeamOpts, 'level' | 'rarity' | 'difficulty'>> & TeamOpts;
    m.formation.forEach((f, i) => players.push(botPlayer(team, f.slot, f.role, NAMES[team][i < 4 ? i : i + 1] ?? `${team}${f.slot}`, f.number, false, t, i)));
    players.push(botPlayer(team, 'G', 'goleiro', NAMES[team][4], 1, true, t, 0));
  }
  return { id: `quick-${mode}`, seed: o.seed ?? `${mode}-${Math.random()}`, mode, ranked: false, firstTo: o.firstTo ?? null, players };
}
