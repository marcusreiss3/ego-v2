import { DICE_BY_RARITY, getMode, MOVE_BY_SPEED, STAMINA, staminaMax, traitStamina, type ModeConfig, type RollTag } from '@ego/content';
import { cheb, getPlayer, midY, ownGoalX, otherTeam } from './grid';
import { rngFrom, seedFrom, type Rng } from './rng';
import type { Buff, Cell, MatchSetup, MatchState, PlayerSetup, PlayerState, PlayerStats, Status, StatusId, Team } from './types';

export const modeOf = (s: MatchState): ModeConfig => getMode(s.setup.mode);
export const rngOf = (s: MatchState): Rng => rngFrom(s.rng);

export function emptyStats(): PlayerStats {
  return { goals: 0, assists: 0, shots: 0, passes: 0, passesOk: 0, dribbles: 0, dribblesOk: 0, tackles: 0, tacklesOk: 0, interceptions: 0, saves: 0, turns: 0 };
}

export function createMatch(setup: MatchSetup): MatchState {
  const m = getMode(setup.mode);
  const players: PlayerState[] = setup.players.map((p) => ({
    ...p,
    pos: { x: 0, y: 0 },
    folego: maxFolegoOf(p),
    folegoMax: maxFolegoOf(p),
    fluxo: p.gearFx?.uniques?.includes('fluxo_inicial') ? 25 : 0,
    statuses: [],
    profile: { ...DICE_BY_RARITY[p.rarity] },
    cooldowns: {},
    armed: null,
    awakenedHalf: 0,
    keeperGuess: null,
    oncePerMatch: {},
    flags: {},
    buffs: gearBuffs(p),
    copied: null,
    armedCost: 0,
    stats: emptyStats(),
  }));
  const s: MatchState = {
    setup,
    players,
    ball: { holder: null, pos: { x: Math.floor(m.width / 2), y: midY(m) } },
    score: { A: 0, B: 0 },
    half: 1,
    teamTurns: { A: 0, B: 0 },
    turn: 0,
    actor: '',
    nextTeam: 'A',
    lastActor: { A: null, B: null },
    focusNext: { A: true, B: true },
    rotSince: { A: 0, B: 0 },
    lastFocus: { A: null, B: null },
    kickoffTeam: 'A',
    lastPass: null,
    lastTouch: null,
    finished: false,
    winner: null,
    rng: { s: seedFrom(setup.seed) },
  };
  kickoff(s, 'A');
  return s;
}

/** Efeitos únicos de itens lendários que viram "primeira rolagem com vantagem". */
const UNIQUE_BUFF: Record<string, { roll: RollTag; label: string }> = {
  primeiro_chute: { roll: 'chute', label: 'Pé Calibrado' },
  primeiro_drible: { roll: 'drible', label: 'Primeiro Toque' },
  primeiro_passe: { roll: 'passe', label: 'Visão Aberta' },
  primeiro_desarme: { roll: 'desarme', label: 'Bote Certo' },
  primeira_defesa: { roll: 'defesa_gk', label: 'Mão Firme' },
};

export function gearBuffs(p: PlayerSetup): Buff[] {
  return (p.gearFx?.uniques ?? []).flatMap((u) => {
    const b = UNIQUE_BUFF[u];
    return b ? [{ roll: b.roll, value: 0, adv: 1 as const, uses: 1, turns: 9999, label: b.label }] : [];
  });
}

const mirror = (c: Cell, m: ModeConfig): Cell => ({ x: m.width - 1 - c.x, y: c.y });

/** Recoloca todos na formação de saída com a posse de `team`. */
export function kickoff(s: MatchState, team: Team): void {
  const m = modeOf(s);
  for (const p of s.players) {
    p.statuses = p.statuses.filter((st) => st.id === 'em_fluxo');
    if (p.keeper) {
      p.pos = { x: ownGoalX(p.team, m), y: midY(m) };
      continue;
    }
    const slot = p.id.slice(1);
    const f = m.formation.find((x) => x.slot === slot) ?? m.formation[0];
    const base = p.team === team && f.kickoff ? f.kickoff : s.setup.spots?.[p.team]?.[slot] ?? f.pos;
    p.pos = p.team === 'A' ? { ...base } : mirror(base, m);
  }
  const starter = s.players.find((p) => p.team === team && !p.keeper && p.id.endsWith('1')) ?? s.players.find((p) => p.team === team && !p.keeper)!;
  s.ball = { holder: starter.id, pos: { ...starter.pos } };
  s.kickoffTeam = team;
  s.nextTeam = team;
  s.focusNext = { A: true, B: true };
  s.lastPass = null;
  s.lastTouch = starter.id;
  advanceActor(s);
}

// ---------- estados ----------

export const hasStatus = (p: PlayerState, id: StatusId) => p.statuses.some((s) => s.id === id);
export const getStatus = (p: PlayerState, id: StatusId) => p.statuses.find((s) => s.id === id);

export function addStatus(p: PlayerState, id: StatusId, turns = 0, uses = 0, by?: string): void {
  p.statuses = p.statuses.filter((s) => s.id !== id);
  p.statuses.push({ id, turns, uses, by } as Status);
}

export function removeStatus(p: PlayerState, id: StatusId): void {
  p.statuses = p.statuses.filter((s) => s.id !== id);
}

/** Não pode reagir (interceptar, bloquear, disputar). */
export function cannotReact(p: PlayerState): boolean {
  return hasStatus(p, 'caido') || hasStatus(p, 'fora_posicao') || hasStatus(p, 'batido');
}

/** Fôlego máximo do jogador: 80 + 2 × Físico + traços. */
export function maxFolegoOf(p: Pick<PlayerSetup, 'attrs' | 'traits'>): number {
  return staminaMax(p.attrs.fisico, traitStamina(p.traits).max);
}

/** Cansado: abaixo de 30% do máximo (−2 nas rolagens). */
export function isTired(p: PlayerState): boolean {
  return p.folego < (p.folegoMax ?? STAMINA.max) * STAMINA.tiredRatio;
}

/** Exausto: abaixo de 10% do máximo (−4 nas rolagens, −1 casa, sem corrida). */
export function isExhausted(p: PlayerState): boolean {
  return p.folego < (p.folegoMax ?? STAMINA.max) * STAMINA.exhaustedRatio;
}

/** Marcado só vale enquanto o marcador estiver colado e de pé. */
export function markedBy(s: MatchState, p: PlayerState): PlayerState | null {
  const st = getStatus(p, 'marcado');
  if (!st?.by) return null;
  const m = s.players.find((x) => x.id === st.by);
  if (!m || hasStatus(m, 'caido') || cheb(m.pos, p.pos) > 1) return null;
  return m;
}

// ---------- movimento ----------

export function baseMoveRange(p: PlayerState): number {
  const v = p.attrs.velocidade;
  for (const [min, cells] of MOVE_BY_SPEED) if (v >= min) return cells;
  return 2;
}

// ---------- ordem dos turnos ----------

/** Um turno de foco a cada N turnos do time (com a bola, o portador tem foco mais vezes). */
export const FOCUS_EVERY = 3;
export const FOCUS_EVERY_WITH_BALL = 2;

/** Teto do Batido: turnos do time do batido (cobre quem bateu e perde a vez, cai ou sai do lance). */
export const BEATEN_MAX_TEAM_TURNS = 3;

/**
 * Batido: driblado ou acabou de perder a bola para `by`. Fica parado (não anda, não desarma, não reage)
 * até o próximo turno de `by` terminar, ou no máximo BEATEN_MAX_TEAM_TURNS turnos do próprio time.
 */
export function beat(s: MatchState, p: PlayerState, by?: string): void {
  addStatus(p, 'batido', BEATEN_MAX_TEAM_TURNS, 0, by);
  getStatus(p, 'batido')!.since = s.turn;
}

/** Fim do turno de `actor`: tira o Batido de quem já pode voltar ao lance. */
export function expireBeaten(s: MatchState, actor: PlayerState): void {
  for (const x of s.players) {
    const b = getStatus(x, 'batido');
    if (!b || (b.since ?? -1) >= s.turn) continue;
    if (b.by && b.by === actor.id) removeStatus(x, 'batido');
    else if (x.team === actor.team && --b.turns <= 0) removeStatus(x, 'batido');
  }
}

/** Jogadores que entram no rodízio do time (goleiro só se for humano). */
function rotation(s: MatchState, team: Team): PlayerState[] {
  return s.players.filter((p) => p.team === team && (!p.keeper || p.human));
}

/**
 * Próximo a agir: goleiro (bot) com a bola age na hora; senão os times alternam e, dentro do time,
 * alternam turno de foco (portador / quem está mais perto da bola) e turno de rodízio. O rodízio chama quem jogou
 * menos turnos (o foco conta) e não repete quem acabou de jogar.
 */
export function advanceActor(s: MatchState): void {
  if (s.actor) s.lastActor[getPlayer(s, s.actor).team] = s.actor;
  const holder = s.ball.holder ? getPlayer(s, s.ball.holder) : null;
  if (holder?.keeper && !holder.human) {
    s.actor = holder.id;
    s.nextTeam = otherTeam(holder.team);
    return;
  }
  for (let guard = 0; guard < 6; guard++) {
    const team = s.nextTeam;
    s.nextTeam = otherTeam(team);
    const list = rotation(s, team);
    const ready = list.filter((p) => !hasStatus(p, 'caido'));
    // caído perde exatamente um turno do próprio time
    for (const p of list) {
      const c = getStatus(p, 'caido');
      if (c) {
        c.turns -= 1;
        if (c.turns <= 0) removeStatus(p, 'caido');
      }
    }
    if (!ready.length) continue;
    // turno de foco a cada FOCUS_EVERY turnos do time (e sempre na saída de bola)
    const every = holder && holder.team === team ? FOCUS_EVERY_WITH_BALL : FOCUS_EVERY;
    // acréscimos: o lance continua com quem está com a bola, em todo turno do time atacando
    const lance = !!s.stoppage && s.stoppage.team === team && holder?.team === team;
    if (lance || s.focusNext[team] || s.rotSince[team] >= every - 1) {
      s.focusNext[team] = false;
      let focus: PlayerState | undefined;
      if (holder && holder.team === team) focus = ready.find((p) => p.id === holder.id);
      else {
        // defesa: o mais perto da bola, alternando com o segundo mais perto para não repetir sempre o mesmo
        // quem está Batido não anda: o foco vai para quem pode fazer a cobertura
        const free = ready.filter((p) => !p.keeper && !hasStatus(p, 'batido'));
        const near = (free.length ? free : ready.filter((p) => !p.keeper)).sort((a, b) => cheb(a.pos, s.ball.pos) - cheb(b.pos, s.ball.pos));
        focus = near[0]?.id === s.lastFocus[team] && near[1] && cheb(near[1].pos, s.ball.pos) <= cheb(near[0].pos, s.ball.pos) + 1 ? near[1] : near[0];
      }
      if (focus) {
        s.rotSince[team] = 0;
        s.lastFocus[team] = focus.id;
        s.actor = focus.id;
        return;
      }
    }
    s.rotSince[team]++;
    const m = modeOf(s);
    const slots = [...m.formation.map((f) => team + f.slot), team + 'G'];
    const others = ready.filter((p) => p.id !== s.lastActor[team]);
    s.actor = (others.length ? others : ready).sort((a, b) => a.stats.turns - b.stats.turns || slots.indexOf(a.id) - slots.indexOf(b.id))[0].id;
    return;
  }
  // todo mundo caído dos dois lados: passa para o primeiro de pé
  s.actor = s.players.find((p) => !p.keeper)!.id;
}

/**
 * Quem age depois do atual, se nada mudar em campo (para a fila na tela). A ordem real pode mudar com o lance:
 * a bola trocar de time muda quem tem o foco.
 */
export function upcomingActors(s: MatchState, n = 4): { id: string; focus: boolean }[] {
  const c: MatchState = { ...s, players: s.players.map((p) => ({ ...p, stats: { ...p.stats }, statuses: p.statuses.map((st) => ({ ...st })) })), lastActor: { ...s.lastActor }, focusNext: { ...s.focusNext }, rotSince: { ...s.rotSince }, lastFocus: { ...s.lastFocus } };
  const out: { id: string; focus: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    getPlayer(c, c.actor).stats.turns++;
    advanceActor(c);
    const p = getPlayer(c, c.actor);
    // foco: o turno do foco zera o rodízio do time (o rodízio soma 1)
    out.push({ id: c.actor, focus: c.rotSince[p.team] === 0 });
  }
  return out;
}
