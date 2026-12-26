// Interpretador das peças de efeito (docs/PLANO.md 7.3): passivas, auras, buffs de técnica, regras ignoradas.

import {
  TRAIT_BONUS_CAP,
  getLineage,
  getTechnique,
  getTrait,
  type Cond,
  type Effect,
  type RollTag,
  type RuleId,
  type SpecialId,
  type StatusName,
  type TechDef,
} from '@ego/content';
import type { Adv, Mod } from './dice';
import { attackDir, cheb, goalDistance, inArea, isFree, opponents, teammates } from './grid';
import { addStatus, hasStatus, modeOf } from './state';
import type { Buff, Cell, MatchState, PlayerState, StatusId, Zone } from './types';

export interface RollCtx {
  tag: RollTag;
  zone?: Zone;
  /** Para onde vai o passe/cruzamento (condição passe_para_area). */
  to?: Cell;
}

const zoneColOf = (z: Zone) => z % 3;

// ---------- passivas ----------

interface Sourced { e: Effect; lineage: string }

/**
 * Efeitos passivos de todas as linhagens do jogador e dos traços. Os bônus de rolagem dos traços ficam de fora
 * daqui (somam numa fonte própria em `traitBonus`), para não brigar com o "vale o maior" das linhagens.
 */
export function passiveEffects(p: PlayerState): Sourced[] {
  const out: Sourced[] = lineageEffects(p);
  for (const id of p.traits ?? []) {
    const t = getTrait(id);
    if (!t) continue;
    for (const e of t.effects) if (e.k !== 'bonus') out.push({ e, lineage: `traco:${id}` });
  }
  return out;
}

/** Soma dos bônus de traço numa rolagem (teto TRAIT_BONUS_CAP). */
export function traitBonus(s: MatchState, p: PlayerState, ctx: RollCtx): number {
  let v = 0;
  for (const id of p.traits ?? []) {
    const t = getTrait(id);
    if (!t) continue;
    for (const e of t.effects) if (e.k === 'bonus' && tagMatch(e.roll, ctx.tag) && condHolds(s, p, e.cond, ctx)) v += e.value;
  }
  return Math.min(TRAIT_BONUS_CAP, v);
}

function lineageEffects(p: PlayerState): Sourced[] {
  const out: Sourced[] = [];
  for (const id of p.lineages) {
    const l = getLineage(id);
    if (!l) continue;
    // goleiro com linhagem de linha (ou o contrário): só passivas de passe/físico valem
    const offPosition = (l.position === 'goleiro') !== p.keeper;
    for (const pas of l.passives)
      for (const e of pas.effects) {
        if (offPosition && !(e.k === 'bonus' && (e.roll === 'passe' || e.roll === 'protecao' || e.roll === 'aereo'))) continue;
        out.push({ e, lineage: id });
      }
  }
  return out;
}

export function hasSpecial(p: PlayerState, id: SpecialId): number | null {
  for (const { e } of passiveEffects(p)) if (e.k === 'especial' && e.id === id) return e.valor ?? 1;
  return null;
}

export function condHolds(s: MatchState, p: PlayerState, cond: Cond | undefined, ctx?: Partial<RollCtx>): boolean {
  if (!cond) return true;
  const m = modeOf(s);
  const foeTeam = p.team === 'A' ? 'B' : 'A';
  switch (cond) {
    case 'sem_bola':
      return s.ball.holder !== p.id;
    case 'com_bola':
      return s.ball.holder === p.id;
    case 'sem_aliado_2':
      return !teammates(s, p).some((t) => !t.keeper && cheb(t.pos, p.pos) <= 2);
    case 'na_area_adv':
      return inArea(p.pos, foeTeam, m);
    case 'zona_meio':
      return ctx?.zone !== undefined && zoneColOf(ctx.zone) === 1;
    case 'zona_canto':
      return ctx?.zone !== undefined && zoneColOf(ctx.zone) !== 1;
    case 'chute_longe':
      return goalDistance(p.pos, p.team, m) >= 5;
    case 'passe_para_area':
      return !!ctx?.to && inArea(ctx.to, p.team, m);
    case 'moveu_3':
      return (p.flags.moved ?? 0) >= 3 && p.flags.movedTurn === s.turn;
    case 'entrou_area_livre':
      return p.flags.areaLivre === s.turn;
    case 'recebeu_passe':
      return s.lastPass?.to === p.id && s.turn - s.lastPass.turn <= 2;
    case 'drible_seguido':
      return (p.flags.ritmo ?? 0) > 0;
  }
}

const tagMatch = (want: RollTag | 'qualquer', tag: RollTag) => want === 'qualquer' || want === tag;

/** Junta bônus de mesmo tipo vindos de linhagens diferentes: vale o maior. */
function dedupeBonus(list: { lineage: string; value: number; roll: string }[]): number {
  const byLineage = new Map<string, number>();
  for (const b of list) byLineage.set(b.lineage, Math.max(byLineage.get(b.lineage) ?? -99, b.value));
  return byLineage.size ? Math.max(...byLineage.values()) : 0;
}

export interface RollEffects {
  mods: Mod[];
  adv: Adv;
  foeAdv: boolean;
  reroll: boolean;
  consume: () => void;
}

/** Modificadores de passivas, auras e buffs para uma rolagem. */
export function rollEffects(s: MatchState, p: PlayerState, ctx: RollCtx): RollEffects {
  const mods: Mod[] = [];
  let adv: Adv = 0;
  let foeAdv = false;
  const pas = passiveEffects(p).filter(({ e }) => condHolds(s, p, e.cond, ctx));

  const bonuses = pas.flatMap(({ e, lineage }) => (e.k === 'bonus' && tagMatch(e.roll, ctx.tag) ? [{ lineage, value: e.value, roll: e.roll }] : []));
  const pv = dedupeBonus(bonuses);
  if (pv) mods.push({ source: 'habilidade', value: pv, label: 'Passiva' });
  const tv = traitBonus(s, p, ctx);
  if (tv) mods.push({ source: 'habilidade', value: tv, label: 'Traço' });
  if (pas.some(({ e }) => e.k === 'vantagem' && tagMatch(e.roll, ctx.tag))) adv = 1;
  if (pas.some(({ e }) => e.k === 'desvantagemAlvo' && tagMatch(e.roll, ctx.tag))) foeAdv = true;

  // ritmo: drible seguido acumula
  const ritmo = hasSpecial(p, 'ritmo');
  if (ritmo && ctx.tag === 'drible' && (p.flags.ritmo ?? 0) > 0) mods.push({ source: 'habilidade', value: Math.min(ritmo, p.flags.ritmo), label: 'Ritmo' });

  // auras de aliados
  let aura = 0;
  for (const t of teammates(s, p)) {
    if (hasStatus(t, 'caido')) continue;
    for (const { e } of passiveEffects(t))
      if (e.k === 'aura' && tagMatch(e.roll, ctx.tag) && cheb(t.pos, p.pos) <= e.raio) aura = Math.max(aura, e.value);
  }
  if (aura) mods.push({ source: 'habilidade', value: aura, label: 'Liderança' });

  // buffs de técnica
  const used: Buff[] = [];
  for (const b of p.buffs) {
    if (!tagMatch(b.roll, ctx.tag)) continue;
    if (b.value) mods.push({ source: 'habilidade', value: b.value, label: b.label });
    if (b.adv === 1 && adv >= 0) adv = 1;
    if (b.adv === -1) adv = adv === 1 ? 0 : -1;
    if (b.foeAdv) foeAdv = true;
    used.push(b);
  }

  return {
    mods,
    adv,
    foeAdv,
    reroll: !!rerollSource(p, ctx.tag),
    consume: () => {
      for (const b of used) {
        b.uses -= 1;
      }
      p.buffs = p.buffs.filter((b) => b.uses > 0);
    },
  };
}

/** Primeira fonte de rerrolagem de falha crítica (linhagem ou traço) que ainda tem uso nesta partida. */
function rerollSource(p: PlayerState, tag: RollTag): { key: string; left: number } | null {
  for (const { e, lineage } of passiveEffects(p)) {
    if (e.k !== 'rerrolar' || !tagMatch(e.roll, tag)) continue;
    const key = `rerrolar:${lineage}`;
    const left = p.oncePerMatch[key] ?? e.usos;
    if (left > 0) return { key, left };
  }
  return null;
}

export function consumeReroll(p: PlayerState, tag: RollTag): void {
  const src = rerollSource(p, tag);
  if (src) p.oncePerMatch[src.key] = src.left - 1;
}

/** O jogador ignora essa regra agora? (passiva com condição ou buff ativo) */
export function ignores(s: MatchState, p: PlayerState, rule: RuleId, ctx?: Partial<RollCtx>): boolean {
  if (passiveEffects(p).some(({ e }) => e.k === 'ignorar' && e.regra === rule && condHolds(s, p, e.cond, ctx))) return true;
  return p.buffs.some((b) => b.ignores?.includes(rule) && (!ctx?.tag || b.roll === 'qualquer' || b.roll === ctx.tag));
}

/** Soma dos alcances extras de um tipo (passivas + buffs não contam). */
export function rangeBonus(s: MatchState, p: PlayerState, tipo: 'movimento' | 'movimento_reta' | 'passe' | 'reacao' | 'goleiro_area'): number {
  let v = 0;
  for (const { e } of passiveEffects(p)) if (e.k === 'alcance' && e.tipo === tipo && condHolds(s, p, e.cond)) v = Math.max(v, e.valor);
  return v;
}

// ---------- aplicar estado respeitando imunidades ----------

export function applyStatus(s: MatchState, target: PlayerState, status: StatusId | StatusName, turns = 0, uses = 0, by?: string): boolean {
  if (status === 'caido' && ignores(s, target, 'caido')) return false;
  const st = status as StatusId;
  addStatus(target, st, st === 'caido' ? Math.max(1, turns) : turns, uses, by);
  return true;
}

// ---------- técnicas ----------

/** Técnica com evoluções e variante aplicadas, conforme o nível que o jogador comprou. */
export function effectiveTech(p: PlayerState, id: string): TechDef | null {
  const def = getTechnique(id);
  if (!def) return null;
  const lvl = p.techs?.[id] ?? 0;
  let effects = [...def.effects];
  let cost = def.cost, cooldown = def.cooldown;
  (def.evolutions ?? []).slice(0, lvl).forEach((ev) => {
    if (!ev) return;
    effects = effects.concat(ev.effects ?? []);
    if (ev.cost !== undefined) cost = ev.cost;
    if (ev.cooldown !== undefined) cooldown = ev.cooldown;
  });
  const v = p.variants?.[id];
  if (v && def.variants) {
    const ve = def.variants[v];
    effects = effects.concat(ve.effects ?? []);
    if (ve.cost !== undefined) cost = ve.cost;
    if (ve.cooldown !== undefined) cooldown = ve.cooldown;
  }
  return { ...def, effects, cost, cooldown };
}

export interface EffectParams {
  target?: PlayerState | null;
  cell?: Cell | null;
  /** Rolagem principal da técnica (para bônus/vantagem virarem buff dessa rolagem). */
  tag?: RollTag;
  label: string;
}

/** Executa efeitos "imediatos" (apoio, Despertar, consequências). Bônus/vantagem viram buff para a próxima rolagem. */
export function applyEffects(s: MatchState, p: PlayerState, effects: Effect[], params: EffectParams, log: (text: string) => void, moveFn: (who: PlayerState, to: Cell) => void): void {
  const m = modeOf(s);
  for (const e of effects) {
    if (!condHolds(s, p, e.cond)) continue;
    switch (e.k) {
      case 'bonus':
      case 'vantagem':
      case 'desvantagemAlvo':
      case 'ignorar': {
        const roll = e.k === 'ignorar' ? (params.tag ?? 'qualquer') : e.roll;
        const buff: Buff = {
          roll,
          value: e.k === 'bonus' ? e.value : 0,
          adv: e.k === 'vantagem' ? 1 : 0,
          foeAdv: e.k === 'desvantagemAlvo',
          ignores: e.k === 'ignorar' ? [e.regra] : undefined,
          uses: 1,
          turns: 2,
          label: params.label,
        };
        p.buffs.push(buff);
        break;
      }
      case 'estado': {
        const who = e.alvo === 'self' ? [p]
          : e.alvo === 'alvo' || e.alvo === 'aliado' ? (params.target ? [params.target] : [])
          : e.alvo === 'aliados_2' ? teammates(s, p).filter((t) => cheb(t.pos, p.pos) <= 2)
          : opponents(s, p).filter((o) => cheb(o.pos, p.pos) <= 2);
        for (const w of who) applyStatus(s, w, e.estado, e.turnos ?? (e.estado === 'caido' ? 1 : 0), e.usos ?? (e.estado === 'em_fluxo' ? 2 : 0), p.id);
        break;
      }
      case 'mover': {
        const who = e.alvo === 'self' ? p : params.target;
        if (!who) break;
        const dir = attackDir(who.team);
        let cur = who.pos;
        for (let i = 0; i < e.casas; i++) {
          // aliado com casa escolhida: vai para ela se estiver no alcance
          if (e.alvo === 'aliado' && params.cell && cheb(params.cell, who.pos) <= e.casas && isFree(s, params.cell, m)) {
            cur = params.cell;
            break;
          }
          const n = { x: cur.x + dir, y: cur.y };
          if (!isFree(s, n, m)) break;
          cur = n;
        }
        if (cur !== who.pos) moveFn(who, cur);
        break;
      }
      case 'recurso':
        if (e.recurso === 'folego') p.folego = Math.max(0, Math.min(p.folegoMax ?? 100, p.folego + e.valor));
        else p.fluxo = Math.max(0, Math.min(100, p.fluxo + e.valor));
        break;
      case 'marcarCasa':
        if (params.cell) {
          p.flags.markX = params.cell.x;
          p.flags.markY = params.cell.y;
          p.flags.markTurn = s.turn;
          log(`${p.name} enxerga o espaço`);
        }
        break;
      case 'aoSucesso':
      case 'aoFalhar':
      case 'alcance':
      case 'rerrolar':
      case 'aura':
      case 'especial':
        break; // tratados em outros pontos
    }
  }
}

/** Passivas "depois da rolagem" (ex.: desarme certo deixa o alvo Desequilibrado). */
export function passiveAfterRoll(s: MatchState, p: PlayerState, tag: RollTag, success: boolean, target: PlayerState | null, log: (t: string) => void, moveFn: (who: PlayerState, to: Cell) => void): void {
  for (const { e } of passiveEffects(p)) {
    if ((e.k === 'aoSucesso' && success) || (e.k === 'aoFalhar' && !success)) {
      if (e.roll && e.roll !== tag) continue;
      if (!condHolds(s, p, e.cond)) continue;
      applyEffects(s, p, e.efeitos, { target, label: 'Passiva' }, log, moveFn);
    }
  }
}

/** Marca de casa (Leitura de Espaço): terminou na casa marcada e recebeu passe em até 2 turnos. */
export function markedCellBonus(s: MatchState, p: PlayerState): boolean {
  if (p.flags.markTurn === undefined) return false;
  if (s.turn - p.flags.markTurn > 4) return false;
  return p.pos.x === p.flags.markX && p.pos.y === p.flags.markY && s.lastPass?.to === p.id;
}
