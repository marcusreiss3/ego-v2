// Rolagens (docs/PLANO.md seção 3.1).
//
// Modelo: quem age rola o d20 de verdade. Quem defende faz uma checagem contra o total de quem agiu
// (empate favorece quem defende). Cada checagem tem a chance limitada entre 5% e 95%; o dado mostrado
// é sorteado de forma coerente com o resultado. Crítico natural de quem age = sucesso automático;
// falha crítica (1 natural) = falha automática.

import { MOD_CAPS, ROLL } from '@ego/content';
import type { Rng } from './rng';

export type Adv = -1 | 0 | 1;

export interface DiceProfile {
  /** Menor face natural que conta como crítico (20 = só o 20). */
  critMin: number;
  /** 1 natural vira 2 (não existe falha crítica). */
  noFumble: boolean;
}

export const DEFAULT_PROFILE: DiceProfile = { critMin: 20, noFumble: false };

export type ModSource = 'situacao' | 'habilidade' | 'traco' | 'equipamento';

export interface Mod {
  source: ModSource;
  value: number;
  label: string;
}

export interface CappedMods {
  total: number;
  /** Modificadores como entraram na conta (já cortados pelos tetos). */
  parts: Mod[];
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Aplica os tetos por fonte e o teto total (seção 3.4). */
export function capMods(mods: Mod[], ranked = false): CappedMods {
  const caps = {
    situacao: MOD_CAPS.situacao,
    habilidade: MOD_CAPS.habilidade,
    traco: MOD_CAPS.traco,
    equipamento: ranked ? MOD_CAPS.equipamentoRanqueada : MOD_CAPS.equipamento,
  };
  const parts: Mod[] = [];
  let total = 0;
  for (const source of ['situacao', 'habilidade', 'traco', 'equipamento'] as ModSource[]) {
    const list = mods.filter((m) => m.source === source && m.value !== 0);
    const raw = list.reduce((s, m) => s + m.value, 0);
    const capped = clamp(raw, caps[source].min, caps[source].max);
    if (!list.length) continue;
    if (capped === raw) parts.push(...list);
    else {
      parts.push(...list);
      parts.push({ source, value: capped - raw, label: 'teto' });
    }
    total += capped;
  }
  const finalTotal = clamp(total, MOD_CAPS.total.min, MOD_CAPS.total.max);
  if (finalTotal !== total) parts.push({ source: 'situacao', value: finalTotal - total, label: 'teto total' });
  return { total: finalTotal, parts };
}

/** Probabilidade de cada face natural (1..20) com vantagem/desvantagem. */
export function faceProbs(adv: Adv): number[] {
  const p: number[] = [];
  for (let k = 1; k <= 20; k++) {
    if (adv === 0) p.push(1 / 20);
    else if (adv === 1) p.push((k * k - (k - 1) * (k - 1)) / 400);
    else p.push(((21 - k) * (21 - k) - (20 - k) * (20 - k)) / 400);
  }
  return p;
}

export interface Die {
  /** Face natural sorteada (antes do piso da mítica). */
  natural: number;
  /** Face usada na conta. */
  face: number;
  crit: boolean;
  fumble: boolean;
  adv: Adv;
}

function makeDie(natural: number, profile: DiceProfile, adv: Adv): Die {
  const face = profile.noFumble && natural === 1 ? 2 : natural;
  return {
    natural,
    face,
    crit: natural >= profile.critMin,
    fumble: natural === 1 && !profile.noFumble,
    adv,
  };
}

/** Rola um d20 (com vantagem: 2 dados, fica o maior). */
export function rollDie(rng: Rng, profile: DiceProfile = DEFAULT_PROFILE, adv: Adv = 0): Die {
  const a = 1 + Math.floor(rng() * 20);
  if (adv === 0) return makeDie(a, profile, adv);
  const b = 1 + Math.floor(rng() * 20);
  return makeDie(adv === 1 ? Math.max(a, b) : Math.min(a, b), profile, adv);
}

const PROBS: Record<string, number[]> = { '-1': faceProbs(-1), '0': faceProbs(0), '1': faceProbs(1) };
const chanceCache = new Map<string, number>();

/** Chance (sem limite) de d20 + bonus >= dc, com crítico/falha automáticos. Resultado em cache (função pura). */
export function rawCheckChance(bonus: number, dc: number, profile: DiceProfile = DEFAULT_PROFILE, adv: Adv = 0): number {
  const k = `${bonus}|${dc}|${profile.critMin}|${profile.noFumble ? 1 : 0}|${adv}`;
  const hit = chanceCache.get(k);
  if (hit !== undefined) return hit;
  const probs = PROBS[String(adv)];
  let p = 0;
  for (let n = 1; n <= 20; n++) {
    const d = makeDie(n, profile, adv);
    if (d.crit) p += probs[n - 1];
    else if (d.fumble) continue;
    else if (d.face + bonus >= dc) p += probs[n - 1];
  }
  if (chanceCache.size > 50000) chanceCache.clear();
  chanceCache.set(k, p);
  return p;
}

export function clampChance(p: number): number {
  return clamp(p, ROLL.minChance, ROLL.maxChance);
}

/** Chance limitada (5%–95%) de passar numa checagem. */
export function checkChance(bonus: number, dc: number, profile: DiceProfile = DEFAULT_PROFILE, adv: Adv = 0): number {
  return clampChance(rawCheckChance(bonus, dc, profile, adv));
}

export interface CheckResult {
  success: boolean;
  die: Die;
  total: number;
  chance: number;
  dc: number;
}

/**
 * Checagem contra uma dificuldade. A chance é limitada a 5%–95%; o dado mostrado é sorteado entre as faces
 * coerentes com o resultado (com o peso real de cada face).
 */
export function check(rng: Rng, bonus: number, dc: number, profile: DiceProfile = DEFAULT_PROFILE, adv: Adv = 0, reroll?: () => boolean): CheckResult {
  const first = checkOnce(rng, bonus, dc, profile, adv);
  if (!first.success && first.die.fumble && reroll?.()) return checkOnce(rng, bonus, dc, profile, adv);
  return first;
}

function checkOnce(rng: Rng, bonus: number, dc: number, profile: DiceProfile, adv: Adv): CheckResult {
  const chance = checkChance(bonus, dc, profile, adv);
  const success = rng() < chance;
  const probs = faceProbs(adv);
  const ok = (n: number) => {
    const d = makeDie(n, profile, adv);
    const passes = d.crit || (!d.fumble && d.face + bonus >= dc);
    return passes === success;
  };
  const cands: number[] = [];
  let sum = 0;
  for (let n = 1; n <= 20; n++) if (ok(n)) { cands.push(n); sum += probs[n - 1]; }
  let natural: number;
  if (!cands.length) natural = success ? 20 : 1; // resultado vindo do limite de 5%/95%
  else {
    let u = rng() * sum;
    natural = cands[cands.length - 1];
    for (const n of cands) {
      u -= probs[n - 1];
      if (u <= 0) { natural = n; break; }
    }
  }
  const die = makeDie(natural, profile, adv);
  return { success, die, total: die.face + bonus, chance, dc };
}

/** Lado de uma disputa: atributo + modificadores + vantagem + perfil de dado. */
export interface Side {
  attr: number;
  mods: Mod[];
  adv: Adv;
  profile: DiceProfile;
  /** Pode rerrolar uma falha crítica (passiva). */
  reroll?: boolean;
  onReroll?: () => void;
}

export function sideBonus(s: Side, ranked = false): number {
  return s.attr + capMods(s.mods, ranked).total;
}

export interface OpposedResult {
  success: boolean;
  atk: { die: Die; total: number };
  def: { die: Die; total: number } | null;
  /** Chance que foi mostrada para quem agiu. */
  chance: number;
}

/** Chance de quem age vencer uma disputa. */
export function opposedChance(atk: Side, def: Side, ranked = false): number {
  const ab = sideBonus(atk, ranked);
  const db = sideBonus(def, ranked);
  const probs = faceProbs(atk.adv);
  let p = 0;
  for (let n = 1; n <= 20; n++) {
    const d = makeDie(n, atk.profile, atk.adv);
    if (d.crit) p += probs[n - 1];
    else if (d.fumble) continue;
    else p += probs[n - 1] * (1 - checkChance(db, d.face + ab, def.profile, def.adv));
  }
  return p;
}

/** Disputa: quem age rola; quem defende checa contra o total (empate = defesa). */
export function opposed(rng: Rng, atk: Side, def: Side, ranked = false): OpposedResult {
  const chance = opposedChance(atk, def, ranked);
  const ab = sideBonus(atk, ranked);
  const db = sideBonus(def, ranked);
  let die = rollDie(rng, atk.profile, atk.adv);
  if (die.fumble && atk.reroll) {
    atk.onReroll?.();
    die = rollDie(rng, atk.profile, atk.adv);
  }
  const total = die.face + ab;
  if (die.crit) return { success: true, atk: { die, total }, def: null, chance };
  if (die.fumble) return { success: false, atk: { die, total }, def: null, chance };
  const c = check(rng, db, total, def.profile, def.adv);
  return { success: !c.success, atk: { die, total }, def: { die: c.die, total: c.total }, chance };
}
