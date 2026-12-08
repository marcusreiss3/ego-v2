// Saguão (perfil resumido, partida de treino, treinos focados), tela do treino e recompensas de fim de partida
// (docs/PLANO.md seções 2, 9 e 12.3). O servidor decide tudo; aqui só mostra e manda o pedido.

import {
  AREA_LABEL,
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
  type BotDifficulty,
  type Drop,
  type DrillId,
  type GearSlot,
  type Item,
  type MaterialId,
  type ModeId,
} from "@ego/content";
import type { RollView } from "@ego/rules";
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
}

export interface LobbyMsg {
  type: "lobby";
  phase: "lobby" | "match";
  cfg: { mode: ModeId; kind: "bots" | "jogadores"; difficulty: BotDifficulty };
  profile: Profile;
  players: string[];
  inMatch: boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");

// escolha do saguão (fica entre mensagens)
const pick = { mode: "5v5" as ModeId, kind: "bots" as "bots" | "jogadores", difficulty: "normal" as BotDifficulty, drillLevel: 1 as 1 | 2 | 3, init: false };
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

export function renderLobby(msg: LobbyMsg, send: Send) {
  lastLobby = msg;
  if (!pick.init) {
    Object.assign(pick, { mode: msg.cfg.mode, kind: msg.cfg.kind, difficulty: msg.cfg.difficulty, init: true });
    if (!msg.profile.unlocked.difficulties[pick.difficulty]) pick.difficulty = "normal";
  }
  const p = msg.profile;
  const root = $("lobby");
  const busy = msg.phase === "match";
  const modeBtn = (m: ModeId) => `<button class="seg${pick.mode === m ? " on" : ""}" data-mode="${m}">${m}</button>`;
  const kindBtn = (k: "bots" | "jogadores", label: string) => `<button class="seg${pick.kind === k ? " on" : ""}" data-kind="${k}">${label}</button>`;
  const diffBtn = (d: BotDifficulty) => {
    const open = p.unlocked.difficulties[d];
    const r = DIFFICULTY_REWARDS[d];
    const sub = open ? `${icon("moeda-jogo", "ico sm")}${r.coins} · até ${r.rolls + 1} drops` : `${AREA_LABEL[DIFFICULTY_AREA[d]]}`;
    return `<button class="diff d-${d}${pick.difficulty === d ? " on" : ""}" data-diff="${d}" ${open ? "" : "disabled"}>${open ? "" : icon("area-trancada", "ico lock")}${DIFFICULTY_LABEL[d]}<small>${sub}</small></button>`;
  };
  const drills = DRILLS.filter((id) => !DRILL_DEFS[id].keeperOnly || p.position === "goleiro");
  const lvlBtn = (l: 1 | 2 | 3) => {
    const open = p.unlocked.drillLevels[l - 1];
    return `<button class="seg${pick.drillLevel === l ? " on" : ""}" data-lvl="${l}" ${open ? "" : `disabled title="Libera em ${AREA_LABEL[DRILL_LEVEL_AREA[l]]}"`}>${open ? "" : icon("area-trancada", "ico sm")}Nível ${l}</button>`;
  };
  root.innerHTML = `
    <div class="lobby-card panel">
      <div class="prof">${profileHtml(p)}</div>
      <div class="sec">
        <h3>${icon("apito")}Partida</h3>
        <div class="segs">${kindBtn("bots", "Contra bots")}${kindBtn("jogadores", "Entre jogadores")}</div>
        <div class="segs">${modeBtn("3v3")}${modeBtn("4v4")}${modeBtn("5v5")}</div>
        ${pick.kind === "bots" ? `<div class="diffs">${DIFFICULTIES.map(diffBtn).join("")}</div>` : `<div class="note">Humanos alternam entre Azul e Vermelho · sem equipamento, só moedas e XP</div>`}
        <button class="play" id="lobbyPlay" ${busy ? "disabled" : ""}>${icon(ACTION_ICON.confirmar)}${busy ? (msg.inMatch ? "Partida em andamento" : "Partida em andamento (assistindo)") : "Jogar"}</button>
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
      <div class="foot">${icon("check-in", "ico sm")}Na sala: ${msg.players.map(esc).join(", ")}<br><small>O melhor item de cada espaço é equipado sozinho. Mochila, aprimorar, reforjar e desmontar ficam no bot e no site.</small></div>
    </div>`;
  root.classList.toggle("show", !(busy && msg.inMatch));
  document.body.classList.toggle("in-lobby", root.classList.contains("show"));

  root.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => (b.onclick = () => { pick.mode = b.dataset.mode as ModeId; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-kind]").forEach((b) => (b.onclick = () => { pick.kind = b.dataset.kind as "bots"; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-diff]").forEach((b) => (b.onclick = () => { pick.difficulty = b.dataset.diff as BotDifficulty; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-lvl]").forEach((b) => (b.onclick = () => { pick.drillLevel = Number(b.dataset.lvl) as 1; renderLobby(msg, send); }));
  root.querySelectorAll<HTMLButtonElement>("[data-drill]").forEach((b) => (b.onclick = () => send({ type: "drill_start", drill: b.dataset.drill, level: pick.drillLevel })));
  $("lobbyPlay").onclick = () => send({ type: "start", cfg: { mode: pick.mode, kind: pick.kind, difficulty: pick.difficulty } });
}

export function hideLobby() {
  $("lobby").classList.remove("show");
  document.body.classList.remove("in-lobby");
}

export const currentPick = () => ({ mode: pick.mode, kind: pick.kind, difficulty: pick.difficulty });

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

export const lobbyState = () => lastLobby;
