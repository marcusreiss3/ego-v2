// Escalação com fichas (partidas oficiais de evento): cada lugar do campo pode levar a ficha de um jogador
// inscrito. Quem não está conectado continua em campo com a própria ficha, jogado pela IA; lugar sem ninguém
// fica com um bot comum. Também simula partidas inteiras (sem humanos) e decide pênaltis no mata-mata.

import { DICE_BY_RARITY, getLineage, getMode, schoolBotLabel, schoolBotPortrait, type ModeId, type Role, type SchoolBot } from '@ego/content';
import { botTurn } from './ai';
import { botAttrs, botLoadout, quickSetup } from './bots';
import { rngFrom, seedFrom } from './rng';
import { createMatch, gearBuffs, maxFolegoOf } from './state';
import { applyTurn } from './turn';
import type { Attrs, Cell, GearFx, MatchSetup, MatchState, PlayerSetup, PlayerState, Rarity, Team } from './types';

/** O que a ficha leva para o campo. */
export interface RosterData {
  name: string;
  attrs: Attrs;
  lineages: string[];
  loadout: string[];
  techs: Record<string, number>;
  variants: Record<string, 'A' | 'B'>;
  gear: Partial<Record<keyof Attrs, number>>;
  gearFx: GearFx;
  traits: string[];
  flow: string | null;
  /** Raridade da linhagem principal (perfil do dado). */
  rarity: Rarity | null;
  /** Retrato na Activity (foto da ficha ou bot de escola). */
  portrait?: string | null;
  /** Visuais equipados (só aparência). */
  cosmetics?: { aura?: string | null; trilha?: string | null; entrada?: string | null; comemoracao?: string | null };
}

const SLOT_ROLE: Record<string, Role> = { G: 'goleiro', '1': 'atacante', '2': 'ponta', '3': 'ponta', '4': 'meia', '5': 'zagueiro' };

/**
 * Bot de escola pronto para o campo: atributos da posição PREFERIDA dele até os tetos da linhagem (no nível dado),
 * técnicas do nível, traço próprio, nome "Hiroki - ATA (BOT)" e retrato. Escalado fora da posição, rende menos.
 */
export function schoolBotRoster(b: SchoolBot, level: number): RosterData {
  const l = getLineage(b.lineage);
  const rarity = l?.rarity ?? 'comum';
  const { loadout, techs } = botLoadout(l, level);
  return {
    name: schoolBotLabel(b),
    attrs: botAttrs(SLOT_ROLE[b.slot], level, rarity, l),
    lineages: l ? [l.id] : [],
    loadout,
    techs,
    variants: {},
    gear: {},
    gearFx: {},
    traits: [b.trait],
    flow: null,
    rarity,
    portrait: schoolBotPortrait(b),
  };
}

/** Põe a ficha num lugar da montagem (antes de criar a partida). */
export function applyRosterSetup(p: PlayerSetup, r: RosterData): void {
  p.name = r.name;
  p.attrs = { ...r.attrs };
  p.lineages = [...r.lineages];
  p.loadout = [...r.loadout];
  p.techs = { ...r.techs };
  p.variants = { ...r.variants };
  p.gear = { ...r.gear };
  p.gearFx = { ...r.gearFx, uniques: [...(r.gearFx.uniques ?? [])] };
  p.traits = [...r.traits];
  p.flow = r.flow;
  p.portrait = r.portrait ?? null;
  p.cosmetics = { aura: r.cosmetics?.aura ?? null, trilha: r.cosmetics?.trilha ?? null, entrada: r.cosmetics?.entrada ?? null, comemoracao: r.cosmetics?.comemoracao ?? null };
  if (r.rarity) p.rarity = r.rarity;
}

/** Põe a ficha num jogador já em campo (alguém entra no lugar de um bot no meio da partida). */
export function applyRosterLive(p: PlayerState, r: RosterData): void {
  applyRosterSetup(p, r);
  p.buffs = gearBuffs(p);
  if (p.gearFx?.uniques?.includes('fluxo_inicial')) p.fluxo = Math.max(p.fluxo, 25);
  const wasFull = p.folego >= p.folegoMax;
  p.folegoMax = maxFolegoOf(p);
  p.folego = wasFull ? p.folegoMax : Math.min(p.folego, p.folegoMax);
  p.profile = { ...DICE_BY_RARITY[p.rarity] };
}

/** Devolve o lugar ao bot da montagem: nada da ficha de quem saiu fica nele (nem os visuais). */
export function restoreSetupLive(p: PlayerState, o: PlayerSetup): void {
  p.name = o.name;
  p.attrs = { ...o.attrs };
  p.lineages = [...o.lineages];
  p.loadout = [...o.loadout];
  p.techs = { ...(o.techs ?? {}) };
  p.variants = { ...(o.variants ?? {}) };
  p.traits = [...(o.traits ?? [])];
  p.flow = o.flow ?? null;
  p.portrait = o.portrait ?? null;
  p.cosmetics = o.cosmetics ? { ...o.cosmetics } : undefined;
  p.folegoMax = maxFolegoOf(p);
  p.folego = Math.min(p.folego, p.folegoMax);
  p.rarity = o.rarity;
  p.profile = { ...DICE_BY_RARITY[o.rarity] };
}

export interface RosterSide {
  /** Ficha por lugar ('G', '1'…'5'); lugar ausente ou null = bot comum. */
  slots: Record<string, RosterData | null | undefined>;
  /** Nível dos bots comuns deste time. */
  level: number;
  /** Posições iniciais escolhidas pelo capitão (ausente = formação do modo). */
  spots?: Record<string, Cell>;
}

/** Montagem de uma partida oficial: mandante no Azul (A), visitante no Vermelho (B). */
export function rosterSetup(mode: ModeId, o: { seed: string; home: RosterSide; away: RosterSide; turnsPerHalf?: number }): MatchSetup {
  const setup = quickSetup(mode, {
    seed: o.seed,
    teams: { A: { level: o.home.level, rarity: 'epica', difficulty: 'normal' }, B: { level: o.away.level, rarity: 'epica', difficulty: 'normal' } },
  });
  for (const p of setup.players) {
    const side = p.team === 'A' ? o.home : o.away;
    const r = side.slots[p.id.slice(1)];
    if (r) applyRosterSetup(p, r);
  }
  setup.spots = { A: o.home.spots, B: o.away.spots };
  if (o.turnsPerHalf) setup.turnsPerHalf = o.turnsPerHalf;
  return setup;
}

/** Lugares de uma escalação no modo: goleiro + os de linha, na ordem da formação. */
export function rosterSlots(mode: ModeId): { slot: string; role: string; number: number }[] {
  const m = getMode(mode);
  return [{ slot: 'G', role: 'goleiro', number: 1 }, ...m.formation.map((f) => ({ slot: f.slot, role: f.role, number: f.number }))];
}

/** Joga a partida inteira só com a IA (cada um com a sua ficha). */
export function simulateMatch(setup: MatchSetup, maxTurns = 2000): MatchState {
  const s = createMatch(setup);
  for (let i = 0; i < maxTurns && !s.finished; i++) applyTurn(s, botTurn(s));
  return s;
}

/**
 * Disputa de pênaltis (mata-mata empatado): 5 cobranças de cada lado, depois alternadas até alguém errar.
 * Cobrador com mais Chute converte mais; goleiro com mais Reflexo defende mais.
 */
export function shootout(s: MatchState, seed: string): Record<Team, number> {
  const rng = rngFrom({ s: seedFrom(seed) });
  const kickers = (t: Team) => s.players.filter((p) => p.team === t && !p.keeper).sort((a, b) => b.attrs.finalizacao - a.attrs.finalizacao);
  const keeper = (t: Team) => s.players.find((p) => p.team === t && p.keeper);
  const chance = (shooter: PlayerState, gk: PlayerState | undefined) => Math.max(0.55, Math.min(0.9, 0.75 + (shooter.attrs.finalizacao - (gk?.attrs.reflexo ?? 10)) * 0.012));
  const score: Record<Team, number> = { A: 0, B: 0 };
  const kick = (t: Team, i: number) => {
    const list = kickers(t);
    const shooter = list[i % list.length];
    if (rng() < chance(shooter, keeper(t === 'A' ? 'B' : 'A'))) score[t]++;
  };
  for (let i = 0; i < 5; i++) {
    kick('A', i);
    kick('B', i);
  }
  for (let i = 5; score.A === score.B && i < 40; i++) {
    kick('A', i);
    kick('B', i);
  }
  // sorte pura se ninguém errar em 40 rodadas
  if (score.A === score.B) score[rng() < 0.5 ? 'A' : 'B']++;
  return score;
}

/** Regra de tempo de uma partida do Blue Lock (ver BL_FORMAT). */
export interface PlayFormat {
  firstTo: number | null;
  single: boolean;
  sim: number;
  knockout: boolean;
}

/** Aplica o formato numa partida recém-criada: gol que encerra e tempo único. */
export function applyFormat(s: MatchState, f: PlayFormat): MatchState {
  s.setup.firstTo = f.firstTo;
  if (f.single) s.half = 2;
  return s;
}

/** Empate no fim do tempo único: a partida volta e o próximo gol encerra. */
export function startGolden(s: MatchState): void {
  s.finished = false;
  s.winner = null;
  s.teamTurns = { A: 0, B: 0 };
  s.setup.firstTo = Math.max(s.score.A, s.score.B) + 1;
}

/** Partida do Blue Lock só com a IA. `halftime` roda no intervalo (troca dos 6 na final). */
export function simulateFormat(setup: MatchSetup, f: PlayFormat, halftime?: (s: MatchState) => void): MatchState {
  const per = Math.max(3, Math.round((setup.turnsPerHalf ?? getMode(setup.mode).turnsPerHalf) * f.sim * (f.single ? 2 : 1)));
  const s = applyFormat(createMatch({ ...setup, turnsPerHalf: per }), f);
  let half = s.half;
  const run = () => {
    for (let i = 0; i < 2000 && !s.finished; i++) {
      applyTurn(s, botTurn(s));
      if (s.half !== half) (half = s.half), halftime?.(s);
    }
  };
  run();
  if (f.single && f.knockout && s.score.A === s.score.B) {
    s.setup.turnsPerHalf = Math.max(2, Math.round(per / 3));
    startGolden(s);
    run();
  }
  return s;
}

/** Troca o time inteiro no intervalo (final do Blue Lock): fichas novas, fôlego cheio e estatísticas zeradas. Devolve quem saiu. */
export function swapSide(s: MatchState, team: Team, slots: Record<string, RosterData | null | undefined>): PlayerState[] {
  const gone: PlayerState[] = [];
  for (const p of s.players.filter((x) => x.team === team)) {
    const r = slots[p.id.slice(1)];
    if (!r) continue;
    gone.push({ ...p, stats: { ...p.stats } });
    applyRosterLive(p, r);
    p.folego = p.folegoMax;
    p.fluxo = 0;
    p.cooldowns = {};
    p.awakenedHalf = 0;
    p.human = null;
    for (const k of Object.keys(p.stats) as (keyof typeof p.stats)[]) (p.stats[k] as number) = 0;
  }
  return gone;
}
