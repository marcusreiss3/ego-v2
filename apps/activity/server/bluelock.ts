// Blue Lock na Activity: cartão da aba Eventos, pega-pega (Teste de Entrada e Wild Card) e Prova dos 100.
// As partidas de time usam a sala oficial de sempre (server/index.ts); aqui fica o que é só do Blue Lock.

import type { WebSocket } from "ws";
import { BL_PHASE_LABEL, BL_REACH_LABEL, BL_RULES, BL_STATUS_LABEL, DRILL_DEFS, LINEUP_LABEL, PEGA, PROVA, PROVA_DRILLS, blTeam, isBotRef, provaDc, type DrillId } from "@ego/content";
import type { BlEdition, BlMatch, Repo } from "@ego/db";
import { createPega, pegaAlive, pegaPlayer, pegaRanking, pegaTurn, provaChances, provaPoints, type PegaEntry, type PegaEvent, type PegaInput, type PegaState, type ProvaState, type RollView } from "@ego/rules";

export interface PegaRoom {
  id: string;
  editionId: number;
  /** Wild Card: a partida no banco; no Teste é null. */
  matchId: number | null;
  phase: "espera" | "jogo" | "fim";
  /** Quem está na sala (id → conexões). */
  who: Map<string, Set<WebSocket>>;
  names: Map<string, string>;
  accepted: Set<string>;
  startsAt: number;
  state: PegaState | null;
  inputs: Record<string, PegaInput>;
  /** Jogadas mandadas por cada um (poucas = faltou). */
  sent: Map<string, number>;
  events: PegaEvent[];
  turnEndsAt: number;
  openAt: number;
  timer: NodeJS.Timeout | null;
}

/** Só para testes: turno mais curto. */
const TURN_MS = Number(process.env.PEGA_TURN_MS) || PEGA.turnMs;
/** Parte do turno em que a tela mostra o que aconteceu (o resto é para escolher). */
const ANIM_MS = Math.min(2000, TURN_MS / 4);
/** Espera por mais gente no Teste, contada da entrada do primeiro. */
const WAIT_MS = Number(process.env.PEGA_WAIT_MS) || 30_000;

export function blueLockRooms(repo: Repo, send: (ws: WebSocket, msg: unknown) => void) {
  const rooms = new Map<string, PegaRoom>();
  const B = repo.bluelock;
  let seq = 0;

  const view = (r: PegaRoom, uid: string) => {
    const m = r.matchId ? B.match(r.matchId) : null;
    const humans = m ? B.humansIn(m) : [...r.who.keys()];
    return {
      type: "pega",
      mode: r.matchId ? "sobrevive" : "tempo",
      phase: r.phase,
      you: uid,
      now: Date.now(),
      startsAt: r.startsAt,
      size: PEGA.size,
      waiting: r.phase === "espera" ? humans.map((id) => ({ id, name: r.names.get(id) ?? repo.getCharacter(id)?.name ?? "Jogador", here: r.who.has(id), ready: r.accepted.has(id) })) : [],
      need: m ? need(humans.length) : null,
      state: r.state && { turn: r.state.turn, maxTurns: r.state.maxTurns, tagged: r.state.tagged, finished: r.state.finished, players: r.state.players },
      events: r.events,
      ready: Object.keys(r.inputs),
      openAt: r.openAt,
      turnEndsAt: r.turnEndsAt,
      ranking: r.phase === "fim" && r.state ? pegaRanking(r.state).map((p) => p.id) : null,
    };
  };
  const cast = (r: PegaRoom) => {
    for (const [uid, set] of r.who) {
      const v = view(r, uid);
      for (const ws of set) send(ws, v);
    }
  };
  const need = (n: number) => Math.floor(n / 2) + 1;
  const drop = (r: PegaRoom) => {
    if (r.timer) clearTimeout(r.timer);
    rooms.delete(r.id);
  };

  function newRoom(id: string, ed: BlEdition, matchId: number | null, startsAt: number): PegaRoom {
    const r: PegaRoom = { id, editionId: ed.id, matchId, phase: "espera", who: new Map(), names: new Map(), accepted: new Set(), startsAt, state: null, inputs: {}, sent: new Map(), events: [], turnEndsAt: 0, openAt: 0, timer: null };
    rooms.set(id, r);
    return r;
  }

  function begin(r: PegaRoom) {
    const ed = B.get(r.editionId);
    if (!ed) return drop(r);
    let refs: string[];
    if (r.matchId) {
      if (!B.claim(r.matchId)) {
        r.phase = "fim";
        cast(r);
        return drop(r);
      }
      refs = B.match(r.matchId)!.rosters.players!;
    } else {
      refs = [...r.who.keys()].slice(0, PEGA.size);
      refs.push(...B.pegaBots(PEGA.size - refs.length));
    }
    const entries = refs.map((id) => B.pegaEntry(ed, id)).filter((x): x is PegaEntry => !!x);
    r.state = createPega(r.matchId ? "sobrevive" : "tempo", entries, `${r.id}-${Date.now()}`);
    r.phase = "jogo";
    console.log(`[${r.id}] pega-pega: ${r.who.size} pessoa(s) na sala`);
    next(r, [], 1500);
  }

  /** Abre o turno seguinte: um tempo para ver o que aconteceu e o resto para escolher. */
  function next(r: PegaRoom, events: PegaEvent[], show = ANIM_MS) {
    r.events = events;
    r.inputs = {};
    r.openAt = Date.now() + show;
    r.turnEndsAt = r.openAt + (TURN_MS - ANIM_MS);
    cast(r);
    r.timer = setTimeout(() => play(r), r.turnEndsAt - Date.now());
  }

  function play(r: PegaRoom) {
    if (r.timer) clearTimeout(r.timer);
    r.timer = null;
    const s = r.state!;
    const ev = pegaTurn(s, r.inputs);
    if (!s.finished) return next(r, ev);
    r.phase = "fim";
    r.events = ev;
    r.inputs = {};
    const order = pegaRanking(s);
    if (r.matchId) B.finishWild(r.matchId, order.map((p) => p.id), false);
    // presente = mandou jogada em pelo menos um quarto dos turnos
    else B.recordPega(r.editionId, order.flatMap((p, i) => (isBotRef(p.id) ? [] : [{ discordId: p.id, place: i + 1, size: order.length, live: (r.sent.get(p.id) ?? 0) >= PEGA.turns / 4 }])));
    console.log(`[${r.id}] fim do pega-pega`);
    cast(r);
    rooms.delete(r.id);
  }

  /** Relógio das salas: começo do Teste e do Wild Card, limpeza de sala vazia. */
  setInterval(() => {
    const now = Date.now();
    for (const r of [...rooms.values()]) {
      if (r.phase !== "espera") continue;
      if (!r.who.size) {
        drop(r);
        continue;
      }
      if (!r.matchId) {
        if (now >= r.startsAt || r.who.size >= PEGA.size) begin(r);
      } else {
        const m = B.match(r.matchId);
        const here = [...r.accepted].filter((id) => r.who.has(id)).length;
        if (!m || m.status !== "agendada" || now >= r.startsAt || here >= need(B.humansIn(m).length)) begin(r);
      }
    }
  }, 500);

  return {
    /** Entra no Teste (matchId null) ou no Wild Card. Devolve a sala ou o motivo da recusa. */
    join(uid: string, name: string, ws: WebSocket, matchId: number | null): PegaRoom | string {
      const ed = B.active();
      if (!ed) return "Não há Blue Lock em andamento.";
      let r: PegaRoom | undefined = [...rooms.values()].find((x) => x.state && x.matchId === matchId && pegaPlayer(x.state, uid));
      if (!r && matchId) {
        const m = B.match(matchId);
        if (!m || m.phase !== "wild") return "Sala não encontrada.";
        if (m.status !== "agendada") return rooms.get(`wild:${m.id}`) ?? "O Wild Card já terminou.";
        if (Date.now() < m.opensAt) return "O Wild Card ainda não abriu.";
        r = rooms.get(`wild:${m.id}`) ?? newRoom(`wild:${m.id}`, ed, m.id, m.deadline);
      } else if (!r) {
        const problem = B.pegaProblem(ed, uid);
        if (problem) return problem;
        r = [...rooms.values()].find((x) => !x.matchId && x.phase === "espera" && x.who.size < PEGA.size) ?? newRoom(`teste:${++seq}-${Date.now()}`, ed, null, Date.now() + WAIT_MS);
      }
      r.names.set(uid, name);
      (r.who.get(uid) ?? r.who.set(uid, new Set()).get(uid)!).add(ws);
      cast(r);
      return r;
    },
    leave(r: PegaRoom, uid: string, ws: WebSocket) {
      const set = r.who.get(uid);
      set?.delete(ws);
      if (set && !set.size) r.who.delete(uid);
      if (r.phase === "espera") cast(r);
    },
    accept(r: PegaRoom, uid: string, on: boolean) {
      if (!r.matchId || r.phase !== "espera" || !B.humansIn(B.match(r.matchId)!).includes(uid)) return;
      on ? r.accepted.add(uid) : r.accepted.delete(uid);
      cast(r);
    },
    move(r: PegaRoom, uid: string, raw: PegaInput) {
      const s = r.state;
      const p = s && pegaPlayer(s, uid);
      if (!s || !p || r.phase !== "jogo" || p.outAt != null || Date.now() < r.openAt - 150) return;
      if (!r.inputs[uid]) r.sent.set(uid, (r.sent.get(uid) ?? 0) + 1);
      const to = raw.to && Number.isInteger(raw.to.x) && Number.isInteger(raw.to.y) ? { x: raw.to.x, y: raw.to.y } : null;
      // o motor confere o alcance; escolha que não existe vira a da IA
      r.inputs[uid] = { to, stance: raw.stance, weapon: raw.weapon, target: typeof raw.target === "string" ? raw.target : null };
      // todo mundo que está na sala escolheu: não espera o relógio
      if (pegaAlive(s).every((q) => !r.who.has(q.id) || r.inputs[q.id])) play(r);
      else cast(r);
    },
  };
}

// ---------- Prova dos 100 ----------

export function provaView(p: ProvaState, live = true) {
  return { drill: p.drill, name: DRILL_DEFS[p.drill].name, points: p.points, goal: PROVA.goal, attempt: p.attempt, attempts: PROVA.attempts, steps: PROVA.steps, dc: provaDc(p.points), hits: p.hits, crits: p.crits, finished: p.finished, log: p.log, options: DRILL_DEFS[p.drill].options.map((o, i) => ({ label: o.label, points: provaPoints(p)[i], chance: p.finished ? 0 : provaChances(p)[i] })), live };
}
export type ProvaMsg = { type: "prova"; view: ReturnType<typeof provaView>; roll: RollView | null };

// ---------- aba Eventos ----------

export const blTeamInfo = (id: string) => {
  const t = blTeam(id);
  const icon = /^[V-Z]\d*$/.test(id) ? `time-${id[0].toLowerCase()}` : id === "sub20" ? "selecao-sub20" : id === "mundo" ? "cinco-do-mundo" : id === "bluelock" ? "trofeu-bluelock" : "";
  return { id, name: t.name, tag: t.tag, color: `#${t.color.toString(16).padStart(6, "0")}`, icon };
};
export const blMatchLabel = (m: BlMatch) =>
  m.phase === "wild" ? (m.round === 1 ? `Wild Card · eliminatória ${m.room}` : "Wild Card · final") : `${BL_PHASE_LABEL[m.phase]}${m.phase === "final" || m.phase === "cinco" ? "" : ` · rodada ${m.round}`}`;

/** Tudo que o cartão do Blue Lock mostra para esta pessoa. */
export function blueLockInfo(repo: Repo, uid: string, live: (m: BlMatch) => boolean) {
  const B = repo.bluelock;
  const ed = B.active() ?? B.latest();
  if (!ed || ed.status === "cancelado" || (ed.endedAt && Date.now() - ed.endedAt > 48 * 3_600_000)) return null;
  const now = Date.now();
  const T = ed.data.times;
  const me = B.player(ed.id, uid);
  // ensaio da staff só aparece para quem está nele
  if (ed.data.test && !me) return null;
  const ps = B.players(ed.id);
  const ms = B.matches(ed.id);
  const card = (m: BlMatch) => ({
    id: m.id,
    wild: m.phase === "wild",
    label: blMatchLabel(m),
    home: blTeamInfo(m.home),
    away: blTeamInfo(m.away),
    at: m.deadline,
    opensAt: m.opensAt,
    deadline: m.deadline,
    window: true,
    status: m.status,
    open: (m.status === "agendada" && now >= m.opensAt) || (m.status === "jogando" && live(m)),
    score: m.status === "encerrada" && m.phase !== "wild" ? [m.scoreHome, m.scoreAway] : null,
  });
  const nameOf = (ref: string) => B.nameOf(ref, ps);
  const member = (ref: string, role: string) => ({ ref, name: nameOf(ref), role, bot: isBotRef(ref), you: ref === uid });
  const phase = BL_STATUS_LABEL[ed.status];
  let mine = null;
  if (me) {
    const rank = B.ranking(ed.id, ps, ms).find((r) => r.player.discordId === uid)!;
    const team = me.data.team ? ed.data.teams?.[me.data.team] : null;
    const vote = B.openVote(ed, uid);
    const next = B.nextOf(ed.id, uid, ms);
    mine = {
      role: LINEUP_LABEL[me.role],
      rank: rank.rank,
      total: ps.length,
      nota: Math.round(rank.nota),
      games: rank.games,
      out: !!me.data.out,
      reach: me.data.reach ? BL_REACH_LABEL[me.data.reach] : null,
      team: me.data.team && team ? { ...blTeamInfo(me.data.team), members: [...team.line.map((m) => member(m.ref, m.role)), member(team.keeper, "G")] } : null,
      next: next ? card(next) : null,
      results: ms.filter((m) => m.status === "encerrada" && m.phase !== "wild" && B.humansIn(m).includes(uid)).map(card),
      teste: ed.status === "entrada" ? { open: B.pegaProblem(ed, uid) === null, played: me.data.pega?.map((p) => ({ place: p.place, size: p.size })) ?? [], closes: T.entrada.close } : null,
      prova:
        ed.status === "prova"
          ? { open: now >= T.prova.open && now < T.prova.close, opens: T.prova.open, closes: T.prova.close, drills: PROVA_DRILLS[me.role].map((d: DrillId) => ({ id: d, name: DRILL_DEFS[d].name, icon: DRILL_DEFS[d].icon })), points: me.data.prova?.points ?? null, attempt: me.data.prova?.attempt ?? 0, finished: !!me.data.prova?.finished, life: BL_RULES.lifeAt }
          : null,
      prefs: ed.status === "prova" && !me.data.out && me.role !== "G" ? { closes: T.prova.publish, max: BL_RULES.prefs, chosen: me.data.prefs ?? [], options: ps.filter((p) => !p.data.out && p.role !== "G" && p.discordId !== uid).map((p) => ({ id: p.discordId, name: p.name, role: LINEUP_LABEL[p.role] })) } : null,
      pair: B.canPickPair(ed, uid) ? { closes: T.s3.open, chosen: me.data.s3pick ?? null, options: Object.entries(ed.data.teams ?? {}).map(([id, t]) => ({ id, names: t.line.map((m) => nameOf(m.ref)).join(" + ") })) } : null,
      vote: vote ? { matchId: vote.matchId, until: vote.until, mine: vote.votes[uid] ?? null, options: ed.data.teams![vote.loser].line.map((m) => member(m.ref, m.role)), keepers: [nameOf(ed.data.teams![vote.winner].keeper), nameOf(ed.data.teams![vote.loser].keeper)] } : null,
      squad: ed.data.squad?.ids.includes(uid) ?? false,
    };
  }
  const watch = ms.filter((m) => m.phase !== "wild" && (m.status === "jogando" ? live(m) : m.status === "agendada" && now >= m.opensAt) && !B.humansIn(m).includes(uid)).slice(0, 6).map(card);
  return { id: ed.id, test: !!ed.data.test, status: ed.status, phase, opensAt: T.entrada.open, players: ps.length, win: ed.data.win ?? null, me: mine, watch };
}
export type BlInfo = NonNullable<ReturnType<typeof blueLockInfo>>;
