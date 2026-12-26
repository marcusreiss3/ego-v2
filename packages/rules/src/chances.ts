// Estimativas de chance para a tela e para a IA. Não mexem no estado (exceto posição temporária, restaurada).

import { SHOT, type ModeConfig } from '@ego/content';
import { DRIBBLE_INFO, dribbleGuard, keeperOf, passDc, passInterceptors, passMods, shotBase, shotBlockers } from './actions';
import { capMods, checkChance, faceProbs, opposedChance, type Side } from './dice';
import { attackGoalX, getPlayer, zoneCol, zoneGoalRow } from './grid';
import { buildSide } from './modifiers';
import { hasStatus, modeOf } from './state';
import type { Cell, DribbleType, MatchState, PlayerState, Zone } from './types';

const bonusOf = (s: MatchState, side: Side) => side.attr + capMods(side.mods, s.setup.ranked).total;

/** Roda `fn` com o jogador (e a bola, se estiver com ele) numa casa hipotética. */
export function withPos<T>(s: MatchState, p: PlayerState, cell: Cell, fn: () => T): T {
  const pos = { ...p.pos };
  const ball = { ...s.ball.pos };
  p.pos = { ...cell };
  if (s.ball.holder === p.id) s.ball.pos = { ...cell };
  try {
    return fn();
  } finally {
    p.pos = pos;
    s.ball.pos = ball;
  }
}

export function passChance(s: MatchState, p: PlayerState, to: Cell, style: 'rasteiro' | 'alto' | 'espaco', receiver: PlayerState | null = null): number {
  const m = modeOf(s);
  const a = buildSide(s, p, 'passe', { situational: true, extra: passMods(receiver) });
  const bonus = bonusOf(s, a.side);
  const ok = checkChance(bonus, passDc(p.pos, to, style), a.side.profile, a.side.adv);
  if (style === 'alto') return ok;
  const expected = Math.round(10.5 + bonus);
  let keep = 1;
  for (const i of passInterceptors(s, m, p, to)) {
    const d = buildSide(s, i.p, 'defesa', { extra: i.penalty ? [{ source: 'situacao', value: i.penalty, label: '' }] : [] });
    keep *= 1 - checkChance(bonusOf(s, d.side), expected, d.side.profile, d.side.adv);
  }
  return ok * keep;
}

/**
 * Chance de gol. `keeperRead`: probabilidade de o goleiro acertar a zona (null = ignora a leitura, como a tela mostra).
 */
export function shotChance(s: MatchState, p: PlayerState, zone: Zone, header = false, keeperRead: number | null = null): number {
  const m = modeOf(s);
  const defending = p.team === 'A' ? 'B' : 'A';
  const keeper = keeperOf(s, defending);
  const a = buildSide(s, p, shotBase(m, p, zone, header, s), { situational: true, tag: header ? 'cabecada' : 'chute', rctx: { zone } });
  const ab = bonusOf(s, a.side);
  const target = { x: attackGoalX(p.team, m), y: zoneGoalRow(zone, p.team, m) };
  const blockers = shotBlockers(s, p, target).map((b) => {
    const d = buildSide(s, b, 'defesa', {});
    return d.side;
  });
  let kSide: Side | null = null;
  if (keeper && !hasStatus(keeper, 'caido')) kSide = buildSide(s, keeper, keeper.attrs.reflexo + SHOT.keeperBase + m.keeperBonus, { extra: header ? [{ source: 'situacao', value: SHOT.headerKeeperBonus, label: '' }] : [] }).side;
  // distribuição do modificador de zona do goleiro
  const zoneDist: [number, number][] = [];
  if (keeperRead === null) zoneDist.push([0, 1]);
  else {
    const opp = zoneCol(zone) !== 1 ? (1 - keeperRead) * (2 / 5) : 0;
    zoneDist.push([SHOT.keeperRightZone, keeperRead], [SHOT.keeperOppositeZone, opp], [0, 1 - keeperRead - opp]);
  }
  const probs = faceProbs(a.side.adv);
  let p_ = 0;
  for (let n = 1; n <= 20; n++) {
    const crit = n >= a.side.profile.critMin;
    const fumble = n === 1 && !a.side.profile.noFumble;
    if (fumble) continue;
    const face = a.side.profile.noFumble && n === 1 ? 2 : n;
    const total = face + ab;
    let pass = 1;
    for (const b of blockers) pass *= 1 - checkChance(bonusOf(s, b), total, b.profile, b.adv);
    if (kSide) {
      let miss = 0;
      for (const [mod, w] of zoneDist) {
        const z = crit && mod > 0 ? 0 : mod;
        miss += w * (1 - checkChance(bonusOf(s, kSide) + z, total, kSide.profile, kSide.adv));
      }
      pass *= miss;
    }
    p_ += probs[n - 1] * pass;
  }
  return p_;
}

export function dribbleChance(s: MatchState, p: PlayerState, targetId: string, type: DribbleType): number {
  const o = getPlayer(s, targetId);
  const info = DRIBBLE_INFO[type];
  const a = buildSide(s, p, p.attrs[info.attr] + info.base, { situational: true });
  const d = buildSide(s, o, dribbleGuard(o), { extra: [{ source: 'equipamento', value: o.gear.defesa ?? 0, label: 'Equipamento' }] });
  return opposedChance(a.side, d.side, s.setup.ranked);
}

export function tackleChance(s: MatchState, p: PlayerState, targetId: string): number {
  const o = getPlayer(s, targetId);
  const a = buildSide(s, p, 'defesa', { situational: true });
  const d = buildSide(s, o, hasStatus(o, 'protegendo') ? o.attrs.fisico + 3 : 'drible', {});
  return opposedChance(a.side, d.side, s.setup.ranked);
}

export function bestShotZone(s: MatchState, p: PlayerState, keeperRead = 0.33, header = false): { zone: Zone; chance: number } {
  let best = { zone: 1 as Zone, chance: -1 };
  for (const z of (header ? [0, 1, 2] : [0, 1, 2, 3, 4, 5]) as Zone[]) {
    const c = shotChance(s, p, z, header, keeperRead);
    if (c > best.chance) best = { zone: z, chance: c };
  }
  return best;
}

export type { ModeConfig };
