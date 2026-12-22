// Saguão (perfil resumido, partida de treino, treinos focados), tela do treino e recompensas de fim de partida
// (docs/PLANO.md seções 2, 9 e 12.3). O servidor decide tudo; aqui só mostra e manda o pedido.

import {
  AREA_HOW,
  AREA_LABEL,
  AREAS,
  CAMPO_INFO,
  DIFFICULTIES,
  DIFFICULTY_AREA,
  DIFFICULTY_LABEL,
  DIFFICULTY_REWARDS,
  DRILL_ATTEMPTS,
  DRILL_DEFS,
  DRILL_LEVEL_AREA,
  DRILLS,
  FOCUS_MATCHES_PER_DAY,
  MATERIAL_LABEL,
  SLOTS,
  UNIQUE_INFO,
  itemName,
  itemStats,
  statLabel,
  type Area,
  type BotDifficulty,
  type Drop,
  type DrillId,
  type GearSlot,
  type Item,
  type MaterialId,
  type ModeId,
  getMode,
  EVENT_RULES,
  SPOT_PRESETS,
  inSpotArea,
  moveSpot,
  sameSpots,
  type Spots,
} from "@ego/content";
import type { RollView } from "@ego/rules";
import type { BlInfo } from "../server/bluelock";
import { bindBlueLock, blueLockHtml } from "./bluelock";
import { playRoll } from "./dice";
import { ACTION_ICON, MATERIAL_ICON, RARITY_COLOR, RARITY_LABEL, dropIcon, icon, itemIcon, rarityIcon, slotIcon } from "./icons";

const $ = (id: string) => document.getElementById(id)!;
type Send = (msg: Record<string, unknown>) => void;

export interface Profile {
  name: string;
  level: number;
  xp: number;
  xpNeed: number;
  position: "linha" | "goleiro";
  lineage: { id: string; name: string; rarity: string } | null;
  /** Maestria da linhagem principal (XP das partidas e treinos). */
  mastery?: { level: number; into: number; need: number } | null;
  coins: number;
  area: keyof typeof AREA_LABEL;
  team: string | null;
  streak: number;
  matchesToday: number;
  equipped: Item[];
  materials: Partial<Record<MaterialId, number>>;
  unlocked: { difficulties: Record<BotDifficulty, boolean>; drillLevels: boolean[] };
  tutorial?: { done: boolean; paid: boolean; reward: { xp: number; coins: number; shards: number } };
}

export interface LobbyMsg {
  type: "lobby";
  phase: "lobby" | "match";
  cfg: { mode: ModeId; kind: "bots" | "jogadores"; difficulty: BotDifficulty; campo?: Area };
  profile: Profile;
  players: string[];
  /** Lugares escolhidos no campo do saguão ("A2", "BG"…). */
  seats?: { seat: string; name: string; you: boolean }[];
  /** Modo e tipo da sala (iguais para todos no saguão). */
  pick?: { mode: ModeId; kind: "bots" | "jogadores" };
  inMatch: boolean;
  event?: EventInfo | null;
  bluelock?: BlInfo | null;
  now?: number;
}

// ---------- eventos ----------

export interface TeamInfo { id: string; name: string; tag: string; color: string; icon?: string }
export interface MatchCard { id: number; label: string; home: TeamInfo; away: TeamInfo; at: number; opensAt: number; deadline: number; window: boolean; status: "agendada" | "jogando" | "encerrada"; open: boolean; score: [number, number] | null }
export interface EventInfo {
  id: number;
  status: "inscricoes" | "grupos" | "mata" | "encerrado" | "cancelado";
  closesAt: number;
  champion: TeamInfo | null;
  team: (TeamInfo & {
    captain: boolean;
    captainName: string | null;
    members: { id: string; name: string; position: "linha" | "goleiro"; level: number }[];
    bots: { id: string; name: string; tag: string; keeper: boolean; lineage: string; portrait: string; bio: string }[];
    lineup: { slot: string; label: string; tag: string; id: string | null; name: string | null; bot: boolean }[];
    editable: boolean;
    /** Casa inicial de cada lugar de linha. */
    spots: Spots;
    next: MatchCard | null;
    results: MatchCard[];
  }) | null;
  watch: MatchCard[];
}
export interface EvRoomMsg {
  type: "evroom";
  match: { id: number; label: string; home: TeamInfo; away: TeamInfo };
  kickoffAt: number;
  /** Rodada com janela: aceites de cada lado (null = horário exato). */
  accept: ({ you: boolean } & Record<"A" | "B", { accepted: number; need: number; ok: boolean }>) | null;
  lineups: Record<"A" | "B", { slot: string; tag: string; id: string | null; name: string | null; bot: boolean; portrait: string | null; here: boolean; ready: boolean }[]>;
  you: "A" | "B" | null;
  /** Formato em uma linha ("5 na linha + goleiro · 2 × 10 min…"). */
  rules: string;
  spectators: string[];
  /** Final do Blue Lock: quem entra no 2º tempo. */
  bench?: { name: string; you: boolean; here: boolean; ready: boolean }[];
  gone: string | null;
  now: number;
}

/** Diferença entre o relógio do servidor e o daqui (as contagens usam o horário do servidor). */
let skew = 0;
export const setSkew = (serverNow: number | undefined) => { if (serverNow) skew = serverNow - Date.now(); };

export const serverNow = () => Date.now() + skew;

export function countdown(at: number): string {
  const ms = at - (Date.now() + skew);
  if (ms <= 0) return "agora";
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 24) return `em ${Math.floor(h / 24)}d ${h % 24}h`;
  return h ? `em ${h}h ${String(m).padStart(2, "0")}min` : `em ${m}:${String(s % 60).padStart(2, "0")}`;
}
// contagens regressivas vivas (qualquer elemento com data-at)
setInterval(() => document.querySelectorAll<HTMLElement>("[data-at]").forEach((el) => (el.textContent = countdown(Number(el.dataset.at)))), 1000);

/** Brasão da escola (ícone próprio) com a sigla; sem o ícone, só a sigla na cor da escola. */
export const crest = (t: TeamInfo, big = false) => `<span class="crest${big ? " big" : ""}" style="--team:${t.color}">${icon(t.icon || `escola-${t.id}`, "crest-img")}${esc(t.tag)}</span>`;
/** Horário da partida: com janela, "abre em…" e depois "começa até…"; sem janela, o apito. */
export const when = (m: MatchCard) => {
  const open = m.opensAt <= Date.now() + skew;
  const [label, at] = !m.window ? ["apito", m.at] : open ? ["limite para começar", m.deadline] : ["sala abre", m.opensAt];
  return `${label} <b data-at="${at}">${countdown(at as number)}</b>`;
};

// ---------- posições iniciais (campo do capitão) ----------

type EvTeam = NonNullable<EventInfo["team"]>;
/** Lugar tocado, aviso da última jogada e arrasto em andamento (ficam entre mensagens). */
const board = { sel: null as string | null, note: "", drag: null as HTMLElement | null };

/** O próprio campo, com uma casa por quadrado; o time ataca para a direita, como no jogo de quem é mandante. */
function spotsHtml(t: EvTeam): string {
  const m = getMode(EVENT_RULES.mode);
  const cols = Math.floor(m.width / 2) + 1;
  const who = (slot: string) => t.lineup.find((l) => l.slot === slot);
  const chip = (slot: string, x: number, y: number) => {
    const l = who(slot);
    const free = t.editable && slot !== "G";
    return `<div class="sp-chip${slot === "G" ? " gk" : ""}${free ? " free" : ""}${free && board.sel === slot ? " on" : ""}" ${free ? `data-spot="${slot}"` : ""} style="--x:${x};--y:${y}" title="${esc(`${l?.label ?? slot}: ${l?.name ?? "bot"}`)}"><b>${l?.tag ?? slot}</b><small>${esc((l?.name ?? "bot").split(" ")[0])}</small></div>`;
  };
  const hint = board.note || (t.editable ? "Arraste um jogador (ou toque nele e depois na casa). Solte em cima de outro para trocar os dois." : `Escolhidas pelo capitão ${esc(t.captainName ?? "")}.`);
  const presets = t.editable ? `<div class="sp-presets">${SPOT_PRESETS.map((p) => `<button class="seg${sameSpots(p.spots, t.spots) ? " on" : ""}" data-preset="${p.id}" title="${esc(p.desc)}">${esc(p.name)}</button>`).join("")}</div>` : "";
  return `<div class="sp">
    <div class="sp-head"><b>Onde cada um começa</b><small>ataque ▶</small></div>
    ${presets}
    <div class="sp-field" style="--cols:${cols};--rows:${m.height};--area-x:${m.areaDepth};--area-y:${m.areaRows[0]};--area-h:${m.areaRows[1] - m.areaRows[0] + 1}"><i class="sp-area"></i><i class="sp-mid"></i><i class="sp-circle"></i><i class="sp-drop"></i>${chip("G", 0, Math.floor(m.height / 2))}${Object.entries(t.spots).map(([s, c]) => chip(s, c.x, c.y)).join("")}</div>
    <small class="note sp-hint">${hint}</small>
    <small class="note">Vale a cada saída de bola. Quem dá a saída é sempre o ATA, no meio-campo.</small></div>`;
}

function bindSpots(root: HTMLElement, t: EvTeam, render: () => void, send: Send) {
  const field = root.querySelector<HTMLElement>(".sp-field");
  if (!field || !t.editable) return;
  const m = getMode(EVENT_RULES.mode);
  const cols = Math.floor(m.width / 2) + 1;
  // o campo fica parado na tela ao redesenhar (senão o próximo toque cai na casa errada)
  const redraw = () => {
    const top = root.querySelector(".sp-field")?.getBoundingClientRect().top ?? 0;
    render();
    const now = root.querySelector(".sp-field");
    for (let el = now?.parentElement ?? null; now && el; el = el.parentElement) {
      const diff = now.getBoundingClientRect().top - top;
      if (Math.abs(diff) < 1) break;
      if (el.scrollHeight > el.clientHeight) el.scrollTop += diff;
    }
  };
  const drop = field.querySelector<HTMLElement>(".sp-drop")!;
  const cellAt = (e: PointerEvent) => {
    const r = field.getBoundingClientRect();
    return { x: Math.floor(((e.clientX - r.left) / r.width) * cols), y: Math.floor(((e.clientY - r.top) / r.height) * m.height) };
  };
  const move = (slot: string, to: { x: number; y: number }) => {
    const r = moveSpot(t.spots, slot, to, EVENT_RULES.mode);
    board.sel = null;
    board.note = r.ok ? "" : esc(r.error);
    if (r.ok) {
      // aparece na hora; o servidor confirma (ou devolve o que está salvo)
      t.spots = r.spots;
      send({ type: "ev_spot", slot, x: to.x, y: to.y });
    }
    redraw();
  };
  root.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((b) => (b.onclick = () => {
    t.spots = SPOT_PRESETS.find((p) => p.id === b.dataset.preset)!.spots;
    Object.assign(board, { sel: null, note: "" });
    send({ type: "ev_spot", preset: b.dataset.preset });
    redraw();
  }));
  // toque na casa: leva o escolhido. Não usa `click`: no celular ele chega depois do redesenho e cairia em outra casa
  let tap: PointerEvent | null = null;
  field.onpointerdown = (e) => { tap = (e.target as HTMLElement).closest("[data-spot]") ? null : e; };
  field.onpointercancel = () => { tap = null; };
  field.onpointerup = (e) => {
    if (tap && board.sel && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 10) move(board.sel, cellAt(e));
    tap = null;
  };
  field.querySelectorAll<HTMLElement>("[data-spot]").forEach((chip) => {
    const slot = chip.dataset.spot!;
    chip.onpointerdown = (down) => {
      if (down.button !== 0 || board.drag?.isConnected) return;
      down.preventDefault();
      chip.setPointerCapture(down.pointerId);
      board.drag = chip;
      let moved = false;
      chip.onpointermove = (e) => {
        const dx = e.clientX - down.clientX, dy = e.clientY - down.clientY;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        chip.classList.add("drag");
        chip.style.transform = `translate(${dx}px, ${dy}px)`;
        const c = cellAt(e);
        drop.classList.toggle("show", inSpotArea(c, EVENT_RULES.mode));
        drop.classList.toggle("bad", !moveSpot(t.spots, slot, c, EVENT_RULES.mode).ok);
        drop.style.setProperty("--x", String(c.x));
        drop.style.setProperty("--y", String(c.y));
      };
      const end = (e: PointerEvent, cancel: boolean) => {
        chip.onpointermove = chip.onpointerup = chip.onpointercancel = null;
        board.drag = null;
        const other = board.sel && board.sel !== slot ? board.sel : null;
        if (cancel) redraw();
        else if (moved) move(slot, cellAt(e));
        else if (other) move(other, t.spots[slot]);
        else {
          Object.assign(board, { sel: board.sel === slot ? null : slot, note: "" });
          redraw();
        }
      };
      chip.onpointerup = (e) => end(e, false);
      chip.onpointercancel = (e) => end(e, true);
    };
  });
}

function eventHtml(ev: EventInfo): string {
  const head = `<h3>${icon("trofeu-regional")}Jogos Regionais <small>${ev.status === "inscricoes" ? "inscrições abertas" : ev.status === "grupos" ? "fase de grupos" : ev.status === "mata" ? "mata-mata" : ev.status === "encerrado" ? "encerrado" : "cancelado"}</small></h3>`;
  const watch = ev.watch.filter((m) => !ev.team || (m.home.id !== ev.team.id && m.away.id !== ev.team.id));
  const watchHtml = watch.length
    ? `<div class="ev-watch"><div class="note">${icon("apito", "ico sm")}Ao vivo e salas abertas</div>${watch
        .map((m) => `<div class="ev-row">${crest(m.home)}<span>${esc(m.home.name)} × ${esc(m.away.name)}</span>${crest(m.away)}<small>${m.status === "jogando" ? "ao vivo" : when(m)}</small><button class="seg" data-evjoin="${m.id}">Assistir</button></div>`)
        .join("")}</div>`
    : "";
  const champ = ev.champion ? `<div class="ev-champ">${crest(ev.champion, true)}<b>${esc(ev.champion.name)}</b> é campeã dos Regionais!</div>` : "";
  const t = ev.team;
  if (!t) {
    const body =
      ev.status === "inscricoes"
        ? `<div class="note">Inscreva-se pelo Discord: escolha sua escola no anúncio do evento ou use <b>/evento</b>. Fecham <b data-at="${ev.closesAt}">${countdown(ev.closesAt)}</b>.</div>`
        : `<div class="note">Você não se inscreveu nestes Regionais — dá para assistir às partidas ao vivo. Todo mundo entra na próxima etapa.</div>`;
    return `<div class="sec ev">${head}${champ}${body}${watchHtml}</div>`;
  }
  const n = t.next;
  const canEnter = !!n && (n.open || n.status === "jogando" || n.opensAt <= Date.now() + skew);
  const nextHtml = n
    ? `<div class="ev-next">
        <div class="ev-vs">${crest(n.home, true)}<b>${esc(n.home.name)}</b><span class="x">×</span><b>${esc(n.away.name)}</b>${crest(n.away, true)}</div>
        <div class="ev-when">${esc(n.label)} · ${n.status === "jogando" ? `<b class="live">ao vivo</b>` : when(n)}</div>
        <button class="play" data-evjoin="${n.id}" ${canEnter ? "" : "disabled"}>${icon(ACTION_ICON.confirmar)}${canEnter ? "Entrar na partida" : n.window ? "Sala ainda fechada" : "Sala abre 10 min antes"}</button>
      </div>`
    : ev.status === "inscricoes"
      ? `<div class="note">Inscrições fecham <b data-at="${ev.closesAt}">${countdown(ev.closesAt)}</b>. Depois disso saem os grupos e os horários.</div>`
      : `<div class="note">Sem partida marcada agora${ev.status === "encerrado" ? " — campanha encerrada" : ": aguarde a próxima fase"}.</div>`;
  const botOf = (id: string | null) => (id ? t.bots.find((b) => b.id === id) : undefined);
  const face = (id: string | null) => {
    const b = botOf(id);
    return b ? `<img class="ev-face" src="${b.portrait}" alt="">` : `<span class="ev-face human">${icon("chefe", "ico xs")}</span>`;
  };
  const roster = `<div class="ev-bots">${t.bots
    .map((b) => `<div class="ev-bot" title="${esc(b.bio)}"><img class="ev-face" src="${b.portrait}" alt=""><div><b>${esc(b.name)}</b><small>${b.tag} · ${esc(b.lineage)}</small></div></div>`)
    .join("")}</div>`;
  const lineup = ev.status === "inscricoes"
    ? `<div class="ev-members">${t.members.map((m, i) => `<span class="badge${i === 0 ? " on" : ""}">${i === 0 ? icon("chefe", "ico sm") : ""}${esc(m.name)}${m.position === "goleiro" ? " · GOL" : ""}</span>`).join("")}<small class="note">${Math.max(0, 6 - t.members.length)} vaga(s) viram bots da escola (5 de linha + 1 só de goleiro)</small></div>${roster}`
    : `<div class="ev-lineup">${t.lineup
        .map((s) => {
          const label = s.bot ? `${esc(botOf(s.id)?.name ?? s.name ?? "Bot")} <i class="muted">bot</i>` : esc(s.name ?? "?");
          if (!t.editable) return `<div class="ev-slot">${face(s.id)}<b>${s.tag}</b><span>${label}</span></div>`;
          const keeper = s.slot === "G";
          const people = t.members.filter((m) => keeper === (m.position === "goleiro"));
          const bots = t.bots.filter((b) => b.keeper === keeper);
          const opt = (v: string, text: string, title = "") => `<option value="${v}" ${v === s.id ? "selected" : ""}${title ? ` title="${esc(title)}"` : ""}>${esc(text)}</option>`;
          return `<label class="ev-slot">${face(s.id)}<b>${s.tag}</b><select data-slot="${s.slot}">
            <option value="">Automático (bot da posição)</option>
            ${people.length ? `<optgroup label="Inscritos">${people.map((m) => opt(m.id, m.name, `Nível ${m.level}`)).join("")}</optgroup>` : ""}
            <optgroup label="Bots da escola">${bots.map((b) => opt(b.id, `${b.name} · ${b.tag}${b.tag === s.tag ? "" : " (fora da posição)"}`, `${b.lineage} · ${b.bio}`)).join("")}</optgroup>
          </select></label>`;
        })
        .join("")}</div>${t.editable ? `<small class="note">${icon("chefe", "ico sm")}Você é o capitão: escolha quem joga em cada posição (inscritos ou bots da escola). Vale até o apito; ausentes jogam com a IA. Bot fora da posição dele rende menos.</small>` : `<small class="note">Escalação do capitão ${esc(t.captainName ?? "")}.</small>`}`;
  const results = t.results.length ? `<div class="ev-results">${t.results.map((m) => `<span class="badge">${esc(m.home.tag)} ${m.score![0]}×${m.score![1]} ${esc(m.away.tag)}</span>`).join("")}</div>` : "";
  return `<div class="sec ev" style="--team:${t.color}">${head}${champ}
    <div class="ev-team">${crest(t, true)}<div><b>${esc(t.name)}</b><small>${t.captain ? `${icon("chefe", "ico xs")}Você é o capitão` : `Capitão: ${esc(t.captainName ?? "—")}`}</small></div></div>
    ${nextHtml}${lineup}${ev.status === "grupos" || ev.status === "mata" ? spotsHtml(t) : ""}${results}${watchHtml}</div>`;
}

/** Vestiário da partida oficial (antes do apito). */
export function renderEvRoom(msg: EvRoomMsg, send: Send) {
  setSkew(msg.now);
  const root = $("lobby");
  const row = (team: "A" | "B") =>
    msg.lineups[team]
      .map((s) => `<div class="ev-slot ${s.id ? (s.here ? "here" : "away") : "bot"}">${s.portrait ? `<img class="ev-face" src="${s.portrait}" alt="">` : ""}<b>${s.tag}</b><span>${s.name ? esc(s.name) : "bot"}</span><small>${s.id ? (s.ready ? "aceitou" : s.here ? "chegou" : "IA joga com a ficha") : s.bot ? (msg.match.home.icon?.startsWith("escola") ? "bot da escola" : "bot") : ""}</small></div>`)
      .join("");
  const bench = msg.bench ?? [];
  const you = bench.some((b) => b.you) && !msg.lineups.A.some((x) => x.id && x.name === bench.find((b) => b.you)!.name) ? "Você entra no <b>2º tempo</b>" : msg.you ? `Você joga pela <b>${esc(msg.you === "A" ? msg.match.home.name : msg.match.away.name)}</b>` : "Você está assistindo";
  const a = msg.accept;
  const side = (k: "A" | "B") => (a![k].need ? `${a![k].accepted}/${a![k].need} aceites` : "só bots, pronta");
  const accept = a
    ? `<div class="note">${esc(msg.match.home.name)}: <b>${side("A")}</b> · ${esc(msg.match.away.name)}: <b>${side("B")}</b></div>${msg.you ? `<button class="${a.you ? "seg" : "play"}" data-evaccept>${a.you ? "Cancelar aceite" : `${icon(ACTION_ICON.confirmar)}Aceitar e jogar agora`}</button>` : ""}`
    : "";
  root.innerHTML = `
    <div class="lobby-card panel evroom">
      <div class="note">${icon("trofeu-regional", "ico sm")}${esc(msg.match.label)}</div>
      <div class="ev-vs big">${crest(msg.match.home, true)}<b>${esc(msg.match.home.name)}</b><span class="x">×</span><b>${esc(msg.match.away.name)}</b>${crest(msg.match.away, true)}</div>
      ${msg.gone ? `<div class="ev-gone">${esc(msg.gone)}</div>` : `<div class="ev-count">${icon("apito")}${msg.accept ? "Apito automático" : "Apito"} <b data-at="${msg.kickoffAt}">${countdown(msg.kickoffAt)}</b><small>${msg.accept ? "começa antes quando a maioria de cada time aceitar" : "começa antes se as duas escalações chegarem"}</small></div>${accept}`}
      <div class="ev-cols"><div style="--team:${msg.match.home.color}">${row("A")}</div><div style="--team:${msg.match.away.color}">${row("B")}</div></div>
      ${bench.length ? `<div class="ev-results"><span class="note">2º tempo:</span>${bench.map((b) => `<span class="badge${b.ready ? " on" : ""}">${esc(b.name)}</span>`).join("")}</div>` : ""}
      <div class="note">${you} · ${esc(msg.rules)}${msg.spectators.length ? ` · assistindo: ${msg.spectators.map(esc).join(", ")}` : ""}</div>
      <button class="seg" data-evleave>Voltar ao saguão</button>
    </div>`;
  root.classList.add("show");
  document.body.classList.add("in-lobby");
  const ok = root.querySelector<HTMLButtonElement>("[data-evaccept]");
  if (ok) ok.onclick = () => send({ type: "ev_accept", on: !a!.you });
  root.querySelector<HTMLButtonElement>("[data-evleave]")!.onclick = () => send({ type: "lobby" });
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");

// escolha do saguão (fica entre mensagens)
const pick = { mode: "5v5" as ModeId, kind: "bots" as "bots" | "jogadores", difficulty: "normal" as BotDifficulty, campo: "regional" as Area, drillLevel: 1 as 1 | 2 | 3, init: false };

/** Avisa quando o modo ou o campo escolhido muda (o palco mostra a arena atrás do saguão). */
let avisaCampo: (modo: ModeId, campo: Area) => void = () => {};
export const onCampo = (f: typeof avisaCampo) => { avisaCampo = f; };
let lastLobby: LobbyMsg | null = null;

export function itemTitle(it: Item): string {
  const lines = [itemName(it), `Qualidade ${it.quality}%`, ...itemStats(it).map(statLabel)];
  if (it.unique) lines.push(`${UNIQUE_INFO[it.unique].name}: ${UNIQUE_INFO[it.unique].desc}`);
  return lines.join("\n");
}

function gearTile(slot: GearSlot, it: Item | undefined): string {
  if (!it) return `<div class="gear empty" title="${SLOTS[slot].name}: vazio">${icon(slotIcon(slot))}</div>`;
  return `<div class="gear" style="--rar:${RARITY_COLOR[it.rarity]}" title="${esc(itemTitle(it))}">${icon(itemIcon(it))}${it.plus ? `<b>+${it.plus}</b>` : ""}</div>`;
}

export function profileHtml(p: Profile): string {
  const lin = p.lineage;
  const pct = Math.round((p.xp / p.xpNeed) * 100);
  const slots = (Object.keys(SLOTS) as GearSlot[]).filter((s) => !SLOTS[s].keeperOnly || p.position === "goleiro");
  const mats = (Object.entries(p.materials) as [MaterialId, number][]).filter(([, q]) => q > 0);
  const focusLeft = Math.max(0, FOCUS_MATCHES_PER_DAY - p.matchesToday);
  return `
    <div class="prof-head">
      ${lin ? icon(rarityIcon(lin.rarity), "ico big") : ""}
      <div class="prof-name"><b>${esc(p.name)}</b><small>${lin ? `${esc(lin.name)} · ${RARITY_LABEL[lin.rarity]}` : ""} · ${p.position === "goleiro" ? "Goleiro" : "Linha"} · ${esc(p.team ?? "Sem time")}</small></div>
      <div class="prof-coins">${icon("moeda-jogo")}<b>${num(p.coins)}</b></div>
    </div>
    <div class="xpline">${icon("xp")}<span>Nível ${p.level}</span><div class="bar xp"><div style="width:${pct}%"></div></div><small>${p.xp}/${p.xpNeed}</small></div>
    ${p.mastery && lin ? `<div class="xpline" title="Partidas e treinos dão XP de maestria para a linhagem principal">${icon(rarityIcon(lin.rarity))}<span>Maestria ${esc(lin.name)} ${p.mastery.level}</span><div class="bar xp"><div style="width:${p.mastery.need ? Math.round((p.mastery.into / p.mastery.need) * 100) : 100}%"></div></div><small>${p.mastery.need ? `${p.mastery.into}/${p.mastery.need}` : "máx."}</small></div>` : ""}
    <div class="badges">
      <span class="badge${focusLeft ? " on" : ""}" title="As ${FOCUS_MATCHES_PER_DAY} primeiras partidas do dia têm drop em dobro">${icon("bau")}Foco: ${focusLeft}/${FOCUS_MATCHES_PER_DAY}</span>
      ${p.streak > 0 ? `<span class="badge on" title="Vitórias seguidas contra bots multiplicam as moedas (até 3×)">${icon("trofeu-regional")}${p.streak} vitória${p.streak > 1 ? "s" : ""} seguida${p.streak > 1 ? "s" : ""}</span>` : ""}
    </div>
    <div class="gearrow">${slots.map((s) => gearTile(s, p.equipped.find((i) => i.slot === s))).join("")}</div>
    ${mats.length ? `<div class="mats">${mats.map(([m, q]) => `<span title="${MATERIAL_LABEL[m]}">${icon(MATERIAL_ICON[m])}${q}</span>`).join("")}</div>` : ""}`;
}

/** Convite do tutorial: cartão grande para quem não fez, link discreto para rever. */
function tutorialHtml(t: NonNullable<Profile["tutorial"]>, locked: boolean): string {
  if (t.done) return `<button class="seg" data-aula ${locked ? "disabled" : ""}>${icon("guia", "ico sm")}Rever o tutorial</button>`;
  const r = t.reward;
  const prize = t.paid ? "" : [r.xp ? `${icon("xp", "ico sm")}${num(r.xp)} XP` : "", r.coins ? `${icon("moeda-jogo", "ico sm")}${num(r.coins)} moedas` : "", r.shards ? `${icon("moeda-premium", "ico sm")}${num(r.shards)} Ego Shards` : ""].filter(Boolean).join(" ");
  return `<div class="tut-card"><div><b>Primeira vez? Aprenda jogando</b><small>Lições curtas no campo, sem tempo e sem como perder.</small>${prize ? `<span class="tut-prize">${prize}</span>` : ""}</div><button class="play" data-aula ${locked ? "disabled" : ""}>Começar tutorial</button></div>`;
}

const ROLE_TAG: Record<string, string> = { atacante: "ATA", ponta: "PON", meia: "MEI", zagueiro: "ZAG", goleiro: "GOL" };

/** Campo do saguão: cada lugar da formação vira um botão. Clicar ocupa; clicar no seu de novo volta ao automático. */
function seatsHtml(msg: LobbyMsg): string {
  const m = getMode(pick.mode);
  const keeper = msg.profile.position === "goleiro";
  const taken = new Map((msg.seats ?? []).map((x) => [x.seat, x]));
  const mine = (msg.seats ?? []).find((x) => x.you)?.seat ?? null;
  // margem nas bordas para o goleiro e as pontas não saírem do campo
  const at = (x: number, y: number) => `left:${6 + ((x + 0.5) / m.width) * 88}%;top:${8 + ((y + 0.5) / m.height) * 84}%`;
  const spots: { id: string; x: number; y: number; num: number; role: string }[] = [];
  for (const team of ["A", "B"] as const) {
    const flip = (x: number) => (team === "A" ? x : m.width - 1 - x);
    for (const f of m.formation) spots.push({ id: team + f.slot, x: flip(f.pos.x), y: f.pos.y, num: f.number, role: f.role });
    spots.push({ id: team + "G", x: flip(0), y: Math.floor(m.height / 2), num: 1, role: "goleiro" });
  }
  const btns = spots
    .map((sp) => {
      const team = sp.id[0];
      const isG = sp.id.endsWith("G");
      const t = taken.get(sp.id);
      const botSide = pick.kind === "bots" && team === "B";
      const you = sp.id === mine;
      const wrongPos = keeper !== isG;
      const off = botSide || (!!t && !you) || wrongPos;
      const label = botSide ? "bot" : t ? esc(t.name) : "livre";
      const title = botSide ? "Contra bots, o Vermelho é da IA" : wrongPos ? (keeper ? "Goleiro só joga no gol" : "Só goleiro fica no gol") : t && !you ? `${t.name} escolheu este lugar` : you ? "Seu lugar · clique para voltar ao automático" : `Jogar de ${sp.role}`;
      return `<button class="seat t-${team}${you ? " you" : ""}${t && !you ? " taken" : ""}${botSide ? " botside" : ""}" style="${at(sp.x, sp.y)}" data-seat="${sp.id}" ${off ? "disabled" : ""} title="${esc(title)}"><b>${sp.num}</b><small>${ROLE_TAG[sp.role] ?? ""}</small><i>${you ? "você" : label}</i></button>`;
    })
    .join("");
  const ms = mine ? spots.find((x) => x.id === mine) : null;
  const hint = ms ? `Você escolheu <b>${mine![0] === "A" ? "Azul" : "Vermelho"} · ${ms.role[0].toUpperCase() + ms.role.slice(1)}, camisa ${ms.num}</b>. Clique de novo para voltar ao automático.` : mine ? "Seu lugar escolhido não existe neste modo: você entra no primeiro lugar livre." : "Clique num lugar livre para escolher seu time e posição. Sem escolha, você entra no primeiro lugar livre.";
  return `<div class="pitch" style="aspect-ratio:${m.width}/${m.height}"><span class="pitch-mid"></span>${btns}</div><div class="note">${icon("chefe", "ico sm")}${hint}</div>`;
}

export function renderLobby(msg: LobbyMsg, send: Send) {
  lastLobby = msg;
  setSkew(msg.now);
  // no meio de um arrasto nada é redesenhado: soltar redesenha com a mensagem mais nova
  if (board.drag?.isConnected) return;
  // atualização periódica não fecha o menu da escalação no meio da escolha
  const focused = document.activeElement;
  if (focused instanceof HTMLSelectElement && $("lobby").contains(focused)) return;
  if (!pick.init) {
    Object.assign(pick, { mode: msg.cfg.mode, kind: msg.cfg.kind, difficulty: msg.cfg.difficulty, campo: msg.cfg.campo ?? msg.profile.area, init: true });
    if (!msg.profile.unlocked.difficulties[pick.difficulty]) pick.difficulty = "normal";
  }
  // modo e tipo seguem a sala: quem trocar troca para todos
  if (msg.pick) Object.assign(pick, { mode: msg.pick.mode, kind: msg.pick.kind });
  const p = msg.profile;
  const root = $("lobby");
  const busy = msg.phase === "match";
  const modeBtn = (m: ModeId) => `<button class="seg${pick.mode === m ? " on" : ""}" data-mode="${m}" ${m === "6v6" ? `title="5 na linha + goleiro · campo oficial dos eventos (17×13)"` : ""}>${m === "6v6" ? "5+G" : m}</button>`;
  const kindBtn = (k: "bots" | "jogadores", label: string) => `<button class="seg${pick.kind === k ? " on" : ""}" data-kind="${k}">${label}</button>`;
  const campoBtn = (a: Area) => `<button class="campo c-${a}${pick.campo === a ? " on" : ""}" data-campo="${a}" title="${CAMPO_INFO[a].desc}" style="background-image:linear-gradient(180deg,rgba(6,9,20,.05) 35%,rgba(6,9,20,.92)),url(/arenas/mini-${a}.webp)"><img src="/arenas/emblema-${a}.webp" alt=""><b>${CAMPO_INFO[a].nome}</b><small>${CAMPO_INFO[a].desc}</small></button>`;
  const diffBtn = (d: BotDifficulty) => {
    const open = p.unlocked.difficulties[d];
    const r = DIFFICULTY_REWARDS[d];
    const sub = open ? `${icon("moeda-jogo", "ico sm")}${r.coins} · até ${r.rolls + 1} drops` : `${AREA_LABEL[DIFFICULTY_AREA[d]]}`;
    return `<button class="diff d-${d}${pick.difficulty === d ? " on" : ""}" data-diff="${d}" ${open ? "" : `disabled title="${AREA_HOW[DIFFICULTY_AREA[d]]}"`}>${open ? "" : icon("area-trancada", "ico lock")}${DIFFICULTY_LABEL[d]}<small>${sub}</small></button>`;
  };
  const drills = DRILLS.filter((id) => !DRILL_DEFS[id].keeperOnly || p.position === "goleiro");
  const lvlBtn = (l: 1 | 2 | 3) => {
    const open = p.unlocked.drillLevels[l - 1];
    return `<button class="seg${pick.drillLevel === l ? " on" : ""}" data-lvl="${l}" ${open ? "" : `disabled title="Área ${AREA_LABEL[DRILL_LEVEL_AREA[l]]}: ${AREA_HOW[DRILL_LEVEL_AREA[l]]}"`}>${open ? "" : icon("area-trancada", "ico sm")}Nível ${l}</button>`;
  };
  root.innerHTML = `
    <div class="lobby-card panel">
      ${p.tutorial && !p.tutorial.done ? tutorialHtml(p.tutorial, busy && msg.inMatch) : ""}
      <div class="prof">${profileHtml(p)}</div>
      ${msg.bluelock ? blueLockHtml(msg.bluelock) : ""}
      ${msg.event ? eventHtml(msg.event) : ""}
      <div class="sec">
        <h3>${icon("apito")}Partida</h3>
        <div class="campos">${AREAS.map(campoBtn).join("")}</div>
        <div class="segs">${kindBtn("bots", "Contra bots")}${kindBtn("jogadores", "Entre jogadores")}</div>
        <div class="segs">${modeBtn("3v3")}${modeBtn("4v4")}${modeBtn("5v5")}${modeBtn("6v6")}</div>
        ${pick.kind === "bots" ? `<div class="diffs">${DIFFICULTIES.map(diffBtn).join("")}</div>` : `<div class="note">Sem equipamento, só moedas e XP</div>`}
        ${seatsHtml(msg)}
        <button class="play" id="lobbyPlay" ${busy ? "disabled" : ""}>${icon(ACTION_ICON.confirmar)}${busy ? (msg.inMatch ? "Partida em andamento" : "Partida em andamento (assistindo)") : "Jogar"}</button>
        <button class="seg pens-btn" id="lobbyPens" ${busy ? "disabled" : ""} title="Você bate e defende; sem recompensa">${icon("bola", "ico sm")}Só pênaltis <small>${pick.kind === "bots" ? "contra o goleiro bot" : "um time contra o outro"} · sem recompensa</small></button>
      </div>
      <div class="sec">
        <h3>${icon("treino")}Treinos focados <small>8 tentativas · material de equipamento</small></h3>
        <div class="segs">${lvlBtn(1)}${lvlBtn(2)}${lvlBtn(3)}</div>
        <div class="drills">${drills
          .map((id) => {
            const d = DRILL_DEFS[id];
            return `<button class="drill-card" data-drill="${id}" ${busy && msg.inMatch ? "disabled" : ""}>${icon(d.icon, "ico big")}<b>${d.name}</b><small>${d.desc}</small><span class="mat">${icon(MATERIAL_ICON[d.material], "ico sm")}${MATERIAL_LABEL[d.material]}</span></button>`;
          })
          .join("")}</div>
      </div>
      ${p.tutorial?.done ? tutorialHtml(p.tutorial, busy && msg.inMatch) : ""}
      <div class="foot">${icon("check-in", "ico sm")}Na sala: ${msg.players.map(esc).join(", ")}<br><small>O melhor item de cada espaço é equipado sozinho. Mochila, aprimorar, reforjar e desmontar ficam no bot e no site.</small></div>
    </div>`;
  root.classList.toggle("show", !(busy && msg.inMatch));
  document.body.classList.toggle("in-lobby", root.classList.contains("show"));

  root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => (b.onclick = () => { pick.mode = b.dataset.mode as ModeId; send({ type: "room_cfg", mode: pick.mode }); }));
  root.querySelectorAll<HTMLButtonElement>("[data-campo]").forEach((b) => (b.onclick = () => { pick.campo = b.dataset.campo as Area; renderLobby(msg, send); }));
  avisaCampo(pick.mode, pick.campo);
  root.querySelectorAll<HTMLButtonElement>("[data-kind]").forEach((b) => (b.onclick = () => { pick.kind = b.dataset.kind as "bots"; send({ type: "room_cfg", kind: pick.kind }); }));
  root.querySelectorAll<HTMLButtonElement>("[data-diff]").forEach((b) => (b.onclick = () => { pick.difficulty = b.dataset.diff as BotDifficulty; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-lvl]").forEach((b) => (b.onclick = () => { pick.drillLevel = Number(b.dataset.lvl) as 1; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-drill]").forEach((b) => (b.onclick = () => send({ type: "drill_start", drill: b.dataset.drill, level: pick.drillLevel })));
  root.querySelectorAll<HTMLButtonElement>("[data-aula]").forEach((b) => (b.onclick = () => { b.disabled = true; send({ type: "aula_start" }); }));
  root.querySelectorAll<HTMLButtonElement>("[data-seat]").forEach((b) => (b.onclick = () => {
    const mine = (msg.seats ?? []).find((x) => x.you)?.seat;
    send({ type: "seat", seat: b.dataset.seat === mine ? null : b.dataset.seat });
  }));
  const cfg = () => ({ mode: pick.mode, kind: pick.kind, difficulty: pick.difficulty, campo: pick.campo });
  $("lobbyPlay").onclick = () => send({ type: "start", cfg: cfg() });
  $("lobbyPens").onclick = () => send({ type: "start", cfg: { ...cfg(), pens: true } });
  root.querySelectorAll<HTMLButtonElement>("[data-evjoin]").forEach((b) => (b.onclick = () => { b.disabled = true; send({ type: "ev_join", matchId: Number(b.dataset.evjoin) }); }));
  if (msg.bluelock) bindBlueLock(root, msg.bluelock, send);
  if (msg.event?.team) bindSpots(root, msg.event.team, () => renderLobby(lastLobby ?? msg, send), send);
  root.querySelectorAll<HTMLSelectElement>("[data-slot]").forEach((s) => (s.onchange = () => send({ type: "ev_lineup", slot: s.dataset.slot, id: s.value || null })));
}

export function hideLobby() {
  $("lobby").classList.remove("show");
  document.body.classList.remove("in-lobby");
}

// ---------- treino focado ----------

export interface DrillView {
  drill: DrillId;
  level: 1 | 2 | 3;
  attempt: number;
  score: number;
  hits: number;
  crits: number;
  finished: boolean;
  log: { option: string; success: boolean; crit: boolean; points: number }[];
  chances: number[];
}
export interface DrillResult { xp: number; raw?: number; lineage?: string; missions?: string[]; cycle?: boolean; coins: number; drops: Drop[]; level: number; levelsUp: number; xpInto: number; xpNeed: number }
export interface DrillMsg { type: "drill"; view: DrillView; roll: RollView | null; result: DrillResult | null }

let drillBusy = false;

export async function renderDrill(msg: DrillMsg, send: Send, names: Record<string, string>) {
  const root = $("drill");
  hideLobby();
  root.classList.add("show");
  document.body.classList.add("in-lobby");
  const v = msg.view;
  const def = DRILL_DEFS[v.drill];
  const draw = (locked: boolean) => {
    const dots = Array.from({ length: DRILL_ATTEMPTS }, (_, i) => {
      const l = v.log[i];
      return `<span class="dot ${l ? (l.success ? (l.crit ? "crit" : "ok") : "bad") : ""}" title="${l ? `${l.option}: ${l.success ? `+${l.points}` : "errou"}` : ""}"></span>`;
    }).join("");
    const opts = v.finished
      ? ""
      : `<div class="drill-opts">${def.options
          .map((o, i) => `<button data-opt="${i}" ${locked ? "disabled" : ""}><b>${o.label}</b><small>${Math.round((v.chances[i] ?? 0) * 100)}% · ${o.points} pt${o.points > 1 ? "s" : ""}</small></button>`)
          .join("")}</div>`;
    const res = msg.result && v.finished ? rewardHtml(msg.result.drops, msg.result.coins, msg.result.xp, msg.result) : "";
    root.innerHTML = `
      <div class="panel drill-box">
        <h3>${icon(def.icon, "ico big")}${def.name} <small>nível ${v.level}</small></h3>
        <div class="drill-meta">Tentativa ${Math.min(v.attempt + 1, DRILL_ATTEMPTS)}/${DRILL_ATTEMPTS} · <b>${v.score}</b> pontos · ${v.hits} acertos${v.crits ? ` · ${v.crits} crítico(s)` : ""}</div>
        <div class="dots">${dots}</div>
        ${opts}
        ${res}
        <div class="drill-foot">${v.finished ? `<button data-again>${icon("treino", "ico sm")}De novo</button>` : ""}<button data-exit>${v.finished ? "Saguão" : "Sair do treino"}</button></div>
      </div>`;
    root.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => (b.onclick = () => {
      if (drillBusy) return;
      drillBusy = true;
      draw(true);
      send({ type: "drill", option: Number(b.dataset.opt) });
    }));
    root.querySelector<HTMLButtonElement>("[data-exit]")!.onclick = () => { root.classList.remove("show"); send({ type: "drill_exit" }); };
    if (res) flipCards(root);
    const again = root.querySelector<HTMLButtonElement>("[data-again]");
    if (again) again.onclick = () => { send({ type: "drill_exit" }); send({ type: "drill_start", drill: v.drill, level: v.level }); };
  };
  if (msg.roll) {
    draw(true);
    await playRoll(msg.roll, names);
  }
  drillBusy = false;
  draw(false);
}

export function hideDrill() {
  $("drill").classList.remove("show");
}

// ---------- recompensas ----------

export function dropName(d: Drop): string {
  if (d.kind === "item") return itemName(d.item);
  if (d.kind === "coins") return `${num(d.qty)} moedas`;
  return `${d.qty}× ${MATERIAL_LABEL[d.material]}`;
}

function dropRarity(d: Drop): string {
  return d.kind === "item" ? d.item.rarity : d.rarity;
}

export function dropCard(d: Drop, flipDelay: number | null, extra = ""): string {
  const r = dropRarity(d);
  const title = d.kind === "item" ? esc(itemTitle(d.item)) : dropName(d);
  return `<div class="card r-${r}${extra}" ${flipDelay !== null ? `data-flip="${flipDelay}"` : ""} title="${title}">
    <div class="in">
      <div class="f">${icon("carta-virada", "ico card-back")}</div>
      <div class="b" style="--rar:${RARITY_COLOR[r]}">${icon(dropIcon(d), "ico drop")}<span>${d.kind === "item" ? `${SLOTS[d.item.slot].name}${d.item.plus ? ` +${d.item.plus}` : ""}` : dropName(d)}</span><small>${icon(rarityIcon(r), "ico xs")}${RARITY_LABEL[r]}</small></div>
    </div>
  </div>`;
}

function rewardHtml(drops: Drop[], coins: number, xp: number, prog: { level: number; levelsUp: number; xpInto: number; xpNeed: number; raw?: number; lineage?: string; missions?: string[]; cycle?: boolean }, extra = ""): string {
  const pct = prog.xpNeed ? Math.round((prog.xpInto / prog.xpNeed) * 100) : 100;
  // XP de partidas e treinos é de maestria da linhagem (o nível de personagem vem do RP e das missões)
  const who = prog.lineage ? `maestria ${esc(prog.lineage)}` : "maestria";
  const cut = prog.raw !== undefined && prog.raw > xp ? ` <small class="muted" title="Proteção contra farm: 10 atividades integrais por dia, depois 50%; treinos do 4º em diante a 25%; teto de 1.500 por dia">(${prog.raw} antes do limite diário)</small>` : "";
  const missions = prog.missions?.length ? `<div class="coinline">${icon("missao")}<span>Missão concluída: <b>${prog.missions.map(esc).join(", ")}</b></span></div>` : "";
  const cycle = prog.cycle ? `<div class="coinline">${icon("escada")}<span>Sessão do treinamento especializado registrada</span></div>` : "";
  return `
    <div class="rewards">
      <div class="xpline">${icon("xp")}<span>+${xp} XP de ${who} · nível ${prog.level}${prog.levelsUp ? ` <b class="up">subiu ${prog.levelsUp}!</b>` : ""}${cut}</span><div class="bar xp"><div class="fill" style="--to:${pct}%"></div></div></div>
      ${missions}${cycle}
      <div class="coinline">${icon("moeda-jogo")}<b>+${num(coins)}</b>${extra}</div>
      ${drops.length ? `<div class="cards">${drops.map((d, i) => dropCard(d, 350 + i * 380)).join("")}</div>` : ""}
    </div>`;
}

export interface MatchProgress {
  raw?: number;
  lineage?: string;
  missions?: string[];
  xp: number;
  level: number;
  levelsUp: number;
  xpInto: number;
  xpNeed: number;
  coins: number;
  drops: Drop[];
  focus: boolean;
  streak: number;
  streakMult: number;
  cards: number;
  picked: { index: number; cards: Drop[] } | null;
}

/** Tela de recompensas no fim da partida: XP, moedas, drops virando, e escolha 1 de 3. */
export function renderRewards(el: HTMLElement, prog: MatchProgress | null | undefined, send: Send) {
  if (!prog) {
    el.innerHTML = `<div class="note">Assistindo: sem recompensa nesta partida.</div>`;
    return;
  }
  const extras = [
    prog.streakMult > 1 ? `<span class="badge on">${icon("trofeu-regional", "ico sm")}${prog.streak} seguidas · ${prog.streakMult}× moedas</span>` : "",
    prog.focus ? `<span class="badge on">${icon("bau", "ico sm")}Foco: drop em dobro</span>` : "",
  ].join("");
  el.innerHTML = rewardHtml(prog.drops, prog.coins, prog.xp, prog, extras) + `<div id="pickArea"></div>`;
  renderPick(prog, send);
  flipCards(el);
}

export function renderPick(prog: MatchProgress, send: Send) {
  const area = document.getElementById("pickArea");
  if (!area) return;
  if (prog.picked) {
    area.innerHTML = `<div class="pick-title">${icon("carta-virada", "ico sm")}Sua carta</div><div class="cards">${prog.picked.cards.map((d, i) => dropCard(d, 150 + i * 200, i === prog.picked!.index ? " chosen" : " other")).join("")}</div>`;
    flipCards(area);
    return;
  }
  if (!prog.cards) { area.innerHTML = ""; return; }
  area.innerHTML = `<div class="pick-title">${icon("carta-virada", "ico sm")}Escolha 1 de ${prog.cards} cartas</div><div class="cards pick">${Array.from({ length: prog.cards }, (_, i) => `<button class="card back" data-pick="${i}"><div class="in"><div class="f">${icon("carta-virada", "ico card-back")}</div></div></button>`).join("")}</div>`;
  area.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((b) => (b.onclick = () => {
    area.querySelectorAll("button").forEach((x) => ((x as HTMLButtonElement).disabled = true));
    send({ type: "pick", index: Number(b.dataset.pick) });
  }));
}

function flipCards(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-flip]").forEach((c) => {
    const ms = Number(c.dataset.flip);
    c.removeAttribute("data-flip");
    setTimeout(() => c.classList.add("flip"), ms);
  });
  requestAnimationFrame(() => root.querySelectorAll<HTMLElement>(".bar.xp .fill").forEach((b) => (b.style.width = b.style.getPropertyValue("--to"))));
}
