// Prova dos 100 (Blue Lock, 2ª Seleção): fazer 100 pontos no treino da própria função em até 40 tentativas. O treino
// fica mais difícil aos 30 e aos 60 pontos. Puro: o servidor guarda o estado e chama `provaAttempt`.

import { DRILL_DEFS, PROVA, provaDc, type Attrs, type DrillId } from '@ego/content';
import { capMods, check, checkChance, DEFAULT_PROFILE, type DiceProfile, type Mod } from './dice';
import { rngFrom, seedFrom, type RngState } from './rng';
import type { RollView } from './types';

export interface ProvaState {
  drill: DrillId;
  attempt: number;
  points: number;
  hits: number;
  crits: number;
  finished: boolean;
  attrs: Attrs;
  gear: Partial<Record<keyof Attrs, number>>;
  profile: DiceProfile;
  rng: RngState;
  log: { option: string; success: boolean; crit: boolean; points: number }[];
}

export function createProva(drill: DrillId, attrs: Attrs, gear: Partial<Record<keyof Attrs, number>>, profile: DiceProfile = DEFAULT_PROFILE, seed = `prova-${drill}`): ProvaState {
  return { drill, attempt: 0, points: 0, hits: 0, crits: 0, finished: false, attrs: { ...attrs }, gear: { ...gear }, profile: { ...profile }, rng: { s: seedFrom(seed) }, log: [] };
}

const mods = (st: ProvaState): Mod[] => {
  const g = st.gear[DRILL_DEFS[st.drill].attr] ?? 0;
  return g ? [{ source: 'equipamento', value: g, label: 'Equipamento' }] : [];
};
const bonusOf = (st: ProvaState) => st.attrs[DRILL_DEFS[st.drill].attr] + capMods(mods(st)).total;

export const provaChances = (st: ProvaState): number[] => DRILL_DEFS[st.drill].options.map((o) => checkChance(bonusOf(st), provaDc(st.points) + o.dc, st.profile));
/** Pontos de cada opção (crítico soma mais um acerto simples). */
export const provaPoints = (st: ProvaState): number[] => DRILL_DEFS[st.drill].options.map((o) => o.points * PROVA.mult);

export function provaAttempt(st: ProvaState, option: number): { roll: RollView; points: number } | null {
  const def = DRILL_DEFS[st.drill];
  const opt = def.options[option];
  if (st.finished || !opt) return null;
  const dc = provaDc(st.points) + opt.dc;
  const r = check(rngFrom(st.rng), bonusOf(st), dc, st.profile);
  const points = r.success ? (opt.points + (r.die.crit ? 1 : 0)) * PROVA.mult : 0;
  st.points = Math.min(PROVA.goal, st.points + points);
  if (r.success) st.hits++;
  if (r.die.crit) st.crits++;
  st.attempt++;
  st.log = [...st.log.slice(-7), { option: opt.label, success: r.success, crit: r.die.crit, points }];
  if (st.points >= PROVA.goal || st.attempt >= PROVA.attempts) st.finished = true;
  return { roll: { who: 'you', label: `Prova dos 100 · ${opt.label}`, attr: st.attrs[def.attr], die: r.die, mods: mods(st), total: r.total, vs: { dc }, success: r.success, chance: r.chance }, points };
}

/** Joga sozinha até o fim, sempre na opção que rende mais em média (quem faltou). */
export function provaAuto(st: ProvaState): ProvaState {
  while (!st.finished) {
    const pts = provaPoints(st);
    const ev = provaChances(st).map((c, i) => c * pts[i]);
    provaAttempt(st, ev.indexOf(Math.max(...ev)));
  }
  return st;
}

/** Desempenho para comparar todo mundo: chegar aos 100 com menos tentativas; sem chegar, os pontos. */
export const provaScore = (r: { points: number; attempts: number }): number => (r.points >= PROVA.goal ? 100 + (PROVA.attempts - r.attempts) * 2 : r.points);
