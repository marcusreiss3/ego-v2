// Chances para a tela e para a IA, com as mesmas passivas, traços, equipamento e estados da rolagem de verdade.
// Não mexem no estado (exceto posição temporária, restaurada).

import { SHOT, type ModeConfig } from '@ego/content';
import { DRIBBLE_INFO, dribbleGuard, keeperOf, passDc, passInterceptors, passMods, shotBase, shotBlockers } from './actions';
import { capMods, checkChance, faceProbs, opposedChance, type Adv, type Mod, type Side } from './dice';
import { hasSpecial, ignores, markedCellBonus, rangeBonus } from './effects';
import { attackGoalX, getPlayer, zoneCol, zoneGoalRow } from './grid';
import { buildSide, type BuiltSide } from './modifiers';
import { cannotReact, hasStatus, modeOf } from './state';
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

/** Passiva que rerrola uma falha crítica: o 1 natural vira uma segunda tentativa. */
const withReroll = (side: Side, chance: number): number => (side.reroll && !side.profile.noFumble ? Math.min(1, chance * (1 + faceProbs(side.adv)[0])) : chance);

/** Disputa com as passivas dos dois lados, como o motor rola (reação armada fica de fora: quem age não a conhece). */
function duelChance(s: MatchState, a: BuiltSide, d: BuiltSide): number {
  const worse = (adv: Adv): Adv => (adv === 1 ? 0 : -1);
  if (a.foeAdv) d.side.adv = worse(d.side.adv);
  if (d.foeAdv) a.side.adv = worse(a.side.adv);
  return withReroll(a.side, opposedChance(a.side, d.side, s.setup.ranked));
}

/** Chance de o passe chegar (no alto: de a bola ir para onde foi mandada, antes da disputa). `extra`: bônus de quem passa. */
export function passChance(s: MatchState, p: PlayerState, to: Cell, style: 'rasteiro' | 'alto' | 'espaco', receiver: PlayerState | null = null, extra: Mod[] = []): number {
  const m = modeOf(s);
  const tag = 'passe';
  const quick: Mod[] = hasStatus(p, 'reposicao') ? [{ source: 'habilidade', value: SHOT.keeperCritReposicao, label: 'Reposição rápida' }] : [];
  const a = buildSide(s, p, 'passe', { situational: true, extra: [...extra, ...quick, ...passMods(receiver)], tag, rctx: { to } });
  const bonus = bonusOf(s, a.side);
  const dc = passDc(p.pos, to, style, rangeBonus(s, p, 'passe'));
  const cutters = style === 'alto' || ignores(s, p, 'interceptacao', { tag })
    ? []
    : passInterceptors(s, m, p, to).map((i) => buildSide(s, i.p, 'defesa', { extra: i.penalty ? [{ source: 'situacao', value: i.penalty, label: '' }] : [], tag: 'interceptacao', rctx: { to } }).side);
  /** Ninguém corta um passe com este total. */
  const clean = (total: number) => cutters.reduce((k, d) => k * (1 - checkChance(bonusOf(s, d), total, d.profile, d.adv)), 1);
  if ((receiver && hasSpecial(receiver, 'primeira') !== null) || ignores(s, p, 'dc_passe', { tag })) return clean(Math.max(dc, 10 + bonus));
  // média entre as faces do dado que acertam, com o peso de cada uma
  let ok = 0, through = 0;
  faceProbs(a.side.adv).forEach((w, k) => {
    const n = k + 1;
    const face = a.side.profile.noFumble && n === 1 ? 2 : n;
    if (n < a.side.profile.critMin && ((n === 1 && !a.side.profile.noFumble) || face + bonus < dc)) return;
    ok += w;
    through += w * clean(face + bonus);
  });
  return withReroll(a.side, checkChance(bonus, dc, a.side.profile, a.side.adv)) * (ok ? through / ok : clean(20 + bonus));
}

/**
 * Chance de gol. `keeperRead`: probabilidade de o goleiro acertar a zona (null = ignora a leitura, como a tela mostra).
 */
export function shotChance(s: MatchState, p: PlayerState, zone: Zone, header = false, keeperRead: number | null = null): number {
  const m = modeOf(s);
  const tag = header ? 'cabecada' : 'chute';
  const keeper = keeperOf(s, p.team === 'A' ? 'B' : 'A');
  const a = buildSide(s, p, shotBase(m, p, zone, header, s), { situational: true, tag, rctx: { zone }, adv: markedCellBonus(s, p) ? 1 : 0 });
  const ab = bonusOf(s, a.side);
  const target = { x: attackGoalX(p.team, m), y: zoneGoalRow(zone, p.team, m) };
  const blockers = shotBlockers(s, p, target).map((b) => buildSide(s, b, 'defesa', { tag: 'bloqueio' }).side);
  let kSide: Side | null = null;
  // goleiro caído ou batido não reage: é o gol vazio
  if (keeper && !cannotReact(keeper)) {
    kSide = buildSide(s, keeper, keeper.attrs.reflexo + SHOT.keeperBase + m.keeperBonus, { extra: header ? [{ source: 'situacao', value: SHOT.headerKeeperBonus, label: '' }] : [], tag: 'defesa_gk', rctx: { zone } }).side;
    if (a.foeAdv) kSide.adv = kSide.adv === 1 ? 0 : -1;
  }
  // distribuição do modificador de zona do goleiro
  const zoneDist: [number, number][] = [];
  if (!keeper || keeperRead === null || ignores(s, p, 'zona_goleiro', { tag, zone })) zoneDist.push([0, 1]);
  else {
    const opp = zoneCol(zone) !== 1 ? (1 - keeperRead) * (2 / 5) : 0;
    zoneDist.push([SHOT.keeperRightZone, keeperRead], [hasSpecial(keeper, 'zona_oposta') ?? SHOT.keeperOppositeZone, opp], [0, 1 - keeperRead - opp]);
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
  return withReroll(a.side, p_);
}

export function dribbleChance(s: MatchState, p: PlayerState, targetId: string, type: DribbleType): number {
  const o = getPlayer(s, targetId);
  const info = DRIBBLE_INFO[type];
  return duelChance(s, buildSide(s, p, p.attrs[info.attr] + info.base, { situational: true, tag: 'drible' }), buildSide(s, o, dribbleGuard(o), { tag: 'desarme' }));
}

export function tackleChance(s: MatchState, p: PlayerState, targetId: string): number {
  const o = getPlayer(s, targetId);
  return duelChance(s, buildSide(s, p, 'defesa', { situational: true, tag: 'desarme' }), buildSide(s, o, hasStatus(o, 'protegendo') ? o.attrs.fisico + 3 : 'drible', { tag: 'protecao' }));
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
