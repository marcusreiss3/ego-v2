// Treino focado (docs/PLANO.md seção 9): 8 tentativas contra a dificuldade do treino.
// Puro: o servidor guarda o estado e chama `drillAttempt` com a opção escolhida.

import { DRILL_ATTEMPTS, DRILL_DEFS, drillDc, drillReward, type Attrs, type DrillId } from '@ego/content';
import { capMods, check, checkChance, DEFAULT_PROFILE, type DiceProfile, type Mod } from './dice';
import { rngFrom, seedFrom, type RngState } from './rng';
import type { RollView } from './types';

export interface DrillState {
  drill: DrillId;
  level: 1 | 2 | 3;
  attempt: number;
  score: number;
  hits: number;
  crits: number;
  finished: boolean;
  attrs: Attrs;
  gear: Partial<Record<keyof Attrs, number>>;
  profile: DiceProfile;
  rng: RngState;
  /** Últimos resultados (para a tela). */
  log: { option: string; success: boolean; crit: boolean; points: number }[];
}

export function createDrill(drill: DrillId, level: 1 | 2 | 3, attrs: Attrs, gear: Partial<Record<keyof Attrs, number>>, profile: DiceProfile = DEFAULT_PROFILE, seed = `${drill}-${Date.now()}`): DrillState {
  return { drill, level, attempt: 0, score: 0, hits: 0, crits: 0, finished: false, attrs: { ...attrs }, gear: { ...gear }, profile: { ...profile }, rng: { s: seedFrom(seed) }, log: [] };
}

function drillMods(st: DrillState): Mod[] {
  const def = DRILL_DEFS[st.drill];
  const g = st.gear[def.attr] ?? 0;
  return g ? [{ source: 'equipamento', value: g, label: 'Equipamento' }] : [];
}

/** Chance de cada opção na tentativa atual. */
export function drillChances(st: DrillState): number[] {
  const def = DRILL_DEFS[st.drill];
  const bonus = st.attrs[def.attr] + capMods(drillMods(st)).total;
  return def.options.map((o) => checkChance(bonus, drillDc(st.level, st.attempt, o), st.profile));
}

/** Uma tentativa. Crítico vale +1 ponto. Devolve a rolagem para mostrar o dado. */
export function drillAttempt(st: DrillState, optionIndex: number): { roll: RollView; points: number } | null {
  if (st.finished) return null;
  const def = DRILL_DEFS[st.drill];
  const opt = def.options[optionIndex];
  if (!opt) return null;
  const rng = rngFrom(st.rng);
  const mods = drillMods(st);
  const bonus = st.attrs[def.attr] + capMods(mods).total;
  const dc = drillDc(st.level, st.attempt, opt);
  const r = check(rng, bonus, dc, st.profile);
  const points = r.success ? opt.points + (r.die.crit ? 1 : 0) : 0;
  st.score += points;
  if (r.success) st.hits++;
  if (r.die.crit) st.crits++;
  st.attempt++;
  st.log.push({ option: opt.label, success: r.success, crit: r.die.crit, points });
  if (st.attempt >= DRILL_ATTEMPTS) st.finished = true;
  const roll: RollView = { who: 'you', label: `${def.name} · ${opt.label}`, attr: st.attrs[def.attr], die: r.die, mods, total: r.total, vs: { dc }, success: r.success, chance: r.chance };
  return { roll, points };
}

export function drillResult(st: DrillState) {
  return drillReward(DRILL_DEFS[st.drill], st.level, st.score);
}
