// Blue Lock no cliente: cartão da aba Eventos, pega-pega (Teste de Entrada e Wild Card) e Prova dos 100.
// O servidor decide tudo; aqui só mostra e manda a escolha.

import { PEGA, PEGA_STANCES, PEGA_WEAPONS, type PegaStance, type PegaWeapon } from "@ego/content";
import { pegaCells, pegaChance, pegaDist, pegaPlaces, pegaPlayer, stanceValue, weaponValue, type PegaEvent, type PegaPlayer, type PegaState } from "@ego/rules";
import type { BlInfo, ProvaMsg } from "../server/bluelock";
import { playRoll } from "./dice";
import { ACTION_ICON, icon } from "./icons";
import { countdown, crest, esc, hideLobby, serverNow, setSkew, when, type MatchCard } from "./lobby";

type Send = (msg: Record<string, unknown>) => void;
const $ = (id: string) => document.getElementById(id)!;
const short = (name: string) => name.replace(/ \(BOT\)$/, "").split(" - ")[0];
const at = (t: number) => `<b data-at="${t}">${countdown(t)}</b>`;
const face = (p: { portrait?: string | null; name: string }) => (p.portrait ? `<img src="${esc(p.portrait)}" alt="" draggable="false">` : `<span>${esc(p.name.slice(0, 2).toUpperCase())}</span>`);

// ---------- cartão do saguão ----------

export function blueLockHtml(b: BlInfo): string {
  const m = b.me;
  const head = `<h3>${icon("trofeu-bluelock")}Blue Lock${b.test ? " · ensaio" : ""} <small>${esc(b.phase)}</small></h3>`;
  const row = (c: MatchCard) => `<div class="ev-row">${crest(c.home)}<span>${esc(c.home.name)} × ${esc(c.away.name)}</span>${crest(c.away)}<small>${c.status === "jogando" ? "ao vivo" : when(c)}</small><button class="seg" data-bljoin="${c.id}">Assistir</button></div>`;
  const watch = b.watch.length ? `<div class="ev-watch"><div class="note">${icon("apito", "ico sm")}Ao vivo e salas abertas</div>${(b.watch as MatchCard[]).map(row).join("")}</div>` : "";
  if (!m)
    return `<div class="sec ev bl">${head}<div class="note">${b.status === "inscricoes" ? `Inscreva-se pelo Discord com <b>/bluelock</b>. Começa ${at(b.opensAt)} · ${b.players} inscrito(s).` : "Você não está nesta edição, mas dá para assistir às partidas."}</div>${watch}</div>`;
  const parts: string[] = [];
  if (b.status === "inscricoes") parts.push(`<div class="note">Inscrito como <b>${m.role}</b>. O Teste de Entrada abre ${at(b.opensAt)}.</div>`);
  if (m.teste) {
    const t = m.teste;
    const played = t.played.map((x) => `<span class="badge on">${x.place}º de ${x.size}</span>`).join("");
    parts.push(`<div class="ev-next"><div class="ev-vs"><b>Pega-pega com bola</b></div><div class="ev-when">2 salas de ${PEGA.size} · ${PEGA.turns} turnos · quem termina marcado fica em último · fecha ${at(t.closes)}</div>${played ? `<div class="ev-results">${played}</div>` : ""}
      <button class="play" data-pega ${t.open ? "" : "disabled"}>${icon(ACTION_ICON.confirmar)}${t.open ? `Jogar sala ${t.played.length + 1} de 2` : t.played.length >= 2 ? "Teste concluído" : "Teste fechado"}</button></div>`);
  }
  if (m.next) {
    const n = m.next as MatchCard & { wild: boolean };
    const can = n.open || n.status === "jogando";
    parts.push(`<div class="ev-next">${n.wild ? `<div class="ev-vs">${icon("wild-card", "ico big")}<b>Wild Card</b></div>` : `<div class="ev-vs">${crest(n.home, true)}<b>${esc(n.home.name)}</b><span class="x">×</span><b>${esc(n.away.name)}</b>${crest(n.away, true)}</div>`}
      <div class="ev-when">${esc(n.label)} · ${n.status === "jogando" ? `<b class="live">ao vivo</b>` : when(n)}</div>
      <button class="play" ${n.wild ? `data-pega="${n.id}"` : `data-bljoin="${n.id}"`} ${can ? "" : "disabled"}>${icon(ACTION_ICON.confirmar)}${can ? "Entrar" : "Sala ainda fechada"}</button></div>`);
  }
  if (m.prova) {
    const p = m.prova;
    const started = p.points != null;
    const btns = p.finished
      ? `<div class="note">Prova feita: <b>${p.points} pontos</b> em ${p.attempt} tentativas.</div>`
      : p.drills.map((d) => `<button class="play" data-prova="${d.id}" ${p.open ? "" : "disabled"}>${icon(d.icon)}${started ? "Continuar a prova" : p.drills.length > 1 ? `Fazer com ${d.name}` : "Fazer a prova"}</button>`).slice(0, started ? 1 : 2).join("");
    parts.push(`<div class="ev-next"><div class="ev-vs"><b>Prova dos 100</b></div><div class="ev-when">100 pontos no treino da sua função, uma vez só · ${p.open ? `fecha ${at(p.closes)}` : `abre ${at(p.opens)}`}${m.out ? ` · com ${p.life} pontos você ganha uma vida no Wild Card` : ""}</div>${btns}</div>`);
  }
  if (m.prefs) {
    const f = m.prefs;
    parts.push(`<div class="ev-next"><div class="ev-vs"><b>Com quem você quer jogar?</b></div><div class="ev-when">Até ${f.max} nomes para o seu trio. Escolha dos dois lados vale primeiro · fecha ${at(f.closes)}</div>
      <div class="bl-picks">${f.options.map((o) => `<button class="seg${f.chosen.includes(o.id) ? " on" : ""}" data-pref="${esc(o.id)}">${esc(o.name)} <small>${o.role}</small></button>`).join("")}</div></div>`);
  }
  if (m.pair) {
    const f = m.pair;
    parts.push(`<div class="ev-next"><div class="ev-vs"><b>Escolha a sua dupla</b></div><div class="ev-when">Quem está mais alto no ranking escolhe primeiro · fecha ${at(f.closes)}</div>
      <div class="bl-picks">${f.options.map((o) => `<button class="seg${f.chosen === o.id ? " on" : ""}" data-pair="${o.id}">${esc(o.names)}</button>`).join("")}</div></div>`);
  }
  if (m.vote) {
    const v = m.vote;
    parts.push(`<div class="ev-next bl-vote"><div class="ev-vs"><b>Vocês venceram: quem vem para o time?</b></div><div class="ev-when">O mais votado troca de lado · fecha ${at(v.until)}</div>
      <div class="bl-picks">${v.options.map((o) => `<button class="seg${v.mine?.ref === o.ref ? " on" : ""}" data-steal="${esc(o.ref)}">${esc(o.name)}</button>`).join("")}</div>
      <label class="note"><input type="checkbox" id="blKeeper" ${v.mine?.keeper ? "checked" : ""}> Trocar também de goleiro (${esc(v.keepers[0])} por ${esc(v.keepers[1])})</label></div>`);
  }
  const team = m.team ? `<div class="ev-team" style="--team:${m.team.color}">${crest(m.team, true)}<div><b>${esc(m.team.name)}</b><small>${m.team.members.map((x) => (x.you ? `<u>${esc(x.name)}</u>` : esc(x.name))).join(" · ")}</small></div></div>` : "";
  const res = (m.results as MatchCard[]).length ? `<div class="ev-results">${(m.results as MatchCard[]).map((x) => `<span class="badge">${esc(x.home.tag)} ${x.score![0]}×${x.score![1]} ${esc(x.away.tag)}</span>`).join("")}</div>` : "";
  const fim = b.status === "encerrado" ? `<div class="ev-champ">${icon("trofeu-bluelock", "ico big")}${b.win ? "O Blue Lock venceu o Sub-20!" : "O Sub-20 venceu desta vez."} Você terminou em <b>${m.rank}º</b>.</div>` : "";
  const state = m.squad ? "Convocado para a final" : m.out ? "Fora da disputa: ainda tem o Wild Card" : "";
  return `<div class="sec ev bl">${head}${fim}
    <div class="bl-rank"${m.games ? "" : " hidden"}><b>${m.rank}º</b><span>de ${m.total} no ranking do Ego<small>${m.role} · Nota ${m.nota}${state ? ` · ${state}` : ""}</small></span></div>
    ${team}${parts.join("")}${res}${watch}</div>`;
}

export function bindBlueLock(root: HTMLElement, b: BlInfo, send: Send) {
  const on = (sel: string, f: (el: HTMLButtonElement) => void) => root.querySelectorAll<HTMLButtonElement>(sel).forEach((el) => (el.onclick = () => f(el)));
  on("[data-bljoin]", (el) => { el.disabled = true; send({ type: "ev_join", src: "bl", matchId: Number(el.dataset.bljoin) }); });
  on("[data-pega]", (el) => { el.disabled = true; send({ type: "pega_join", matchId: Number(el.dataset.pega) || null }); });
  on("[data-prova]", (el) => { el.disabled = true; send({ type: "prova_start", drill: el.dataset.prova }); });
  on("[data-pref]", (el) => {
    const id = el.dataset.pref!;
    const cur = b.me!.prefs!.chosen;
    send({ type: "bl_prefs", ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-b.me!.prefs!.max) });
  });
  on("[data-pair]", (el) => send({ type: "bl_pair", team: el.dataset.pair }));
  const keeper = root.querySelector<HTMLInputElement>("#blKeeper");
  const vote = b.me?.vote;
  on("[data-steal]", (el) => send({ type: "bl_vote", matchId: vote!.matchId, ref: el.dataset.steal, keeper: !!keeper?.checked }));
  if (keeper) keeper.onchange = () => { if (vote?.mine) send({ type: "bl_vote", matchId: vote.matchId, ref: vote.mine.ref, keeper: keeper.checked }); };
}

// ---------- pega-pega ----------

export interface PegaMsg {
  type: "pega";
  mode: PegaState["mode"];
  phase: "espera" | "jogo" | "fim";
  you: string;
  now: number;
  startsAt: number;
  size: number;
  waiting: { id: string; name: string; here: boolean; ready: boolean }[];
  need: number | null;
  state: (Pick<PegaState, "turn" | "maxTurns" | "tagged" | "finished"> & { players: PegaPlayer[] }) | null;
  events: PegaEvent[];
  ready: string[];
  openAt: number;
  turnEndsAt: number;
}

let msgNow: PegaMsg | null = null;
let turnKey = "";
const pick = { to: null as { x: number; y: number } | null, stance: "esquiva" as PegaStance, weapon: "chute" as PegaWeapon, target: null as string | null, sent: false };
let auto = 0;
let clock = 0;
let toList = 0;
/** Quanto a tela para no último lance antes de mostrar a lista. */
const LAST_MS = 7_000;

export function hidePega() {
  $("pega").classList.remove("show");
  $("pega").replaceChildren();
  clearTimeout(auto);
  clearInterval(clock);
  clearTimeout(toList);
  msgNow = null;
  turnKey = "";
}

/** A regra dos pontos, igual na espera e no resultado. */
const REGRA = `<b>1 ponto</b> por turno sem a marca e <b>1 ponto</b> por defesa. Acertar alguém não dá ponto: só passa a marca adiante. Empatou? Fica na frente quem jogou mais turnos <b>no perigo</b> (a até ${PEGA.risk} casas do marcado) sem ser pego. Quem termina marcado fica em <b>último</b>.`;

/** O último lance contado por extenso: se quem estava marcado conseguiu passar a marca, e como isso decidiu. */
function lastPlay(msg: PegaMsg): string {
  const st = msg.state!;
  const nm = (id: string) => `<b>${id === msg.you ? "você" : esc(short(st.players.find((p) => p.id === id)?.name ?? "?"))}</b>`;
  const hit = msg.events.find((x) => x.t === "attack");
  const end = msg.events.find((x) => x.t === "end");
  const lance = !hit ? "Quem estava marcado não alcançou ninguém." : hit.hit ? `${nm(hit.by)} acertou ${nm(hit.target)} com ${PEGA_WEAPONS[hit.weapon].name} e passou a marca!` : `${nm(hit.by)} tentou acertar ${nm(hit.target)} com ${PEGA_WEAPONS[hit.weapon].name}, mas ${PEGA_STANCES[hit.stance].name} segurou.`;
  const out = msg.events.find((x) => x.t === "out");
  const fim = msg.mode === "tempo" ? `${nm(st.tagged)} terminou com a marca e fica em último.` : `${out ? `${nm(out.id)} saiu. ` : ""}${end ? `${nm(end.winner)} ficou em pé até o fim!` : ""}`;
  return `${lance} ${fim}`.replace(/(^|[.!] )<b>você/g, "$1<b>Você");
}

export function renderPega(msg: PegaMsg, send: Send, list = false) {
  setSkew(msg.now);
  hideLobby();
  document.body.classList.add("in-lobby");
  const root = $("pega");
  root.classList.add("show");
  msgNow = msg;
  const title = msg.mode === "tempo" ? "Teste de Entrada" : "Wild Card";
  const quit = `<button class="seg" data-quit>${msg.phase === "jogo" ? "Sair (a IA joga por você)" : "Voltar ao saguão"}</button>`;
  if (msg.phase !== "jogo") {
    clearTimeout(auto);
    clearInterval(clock);
    clearTimeout(toList);
    if (msg.phase === "espera") turnKey = "";
  }
  if (msg.phase === "espera") {
    const me = msg.waiting.find((w) => w.id === msg.you);
    const people = msg.waiting.map((w) => `<span class="badge${w.ready || (msg.need == null && w.here) ? " on" : ""}">${esc(w.name)}${msg.need != null ? (w.ready ? " · pronto" : w.here ? " · chegou" : "") : ""}</span>`).join("");
    root.innerHTML = `<div class="panel pega-box"><h3>${icon(msg.mode === "tempo" ? "bola" : "wild-card", "ico big")}${title}</h3>
      <div class="ev-count">Começa <b data-at="${msg.startsAt}">${countdown(msg.startsAt)}</b><small>${msg.need == null ? `ou quando a sala encher (${msg.waiting.length}/${msg.size}); bots completam` : `ou quando ${msg.need} de ${msg.waiting.length} aceitarem`}</small></div>
      <div class="ev-results">${people}</div>
      <div class="note pega-help">${msg.mode === "tempo" ? `São ${PEGA.turns} turnos. Um jogador está <b>marcado</b> e tenta acertar os outros com a bola. ${REGRA}` : `A cada ${PEGA.survivalTurns} turnos, quem está <b>marcado</b> sai. O último em pé ganha a vaga na final. 60 pontos na Prova dos 100 valem uma vida extra.`}</div>
      ${msg.need != null && me ? `<button class="${me.ready ? "seg" : "play"}" data-ok>${me.ready ? "Cancelar" : `${icon(ACTION_ICON.confirmar)}Estou pronto`}</button>` : ""}${quit}</div>`;
    const ok = root.querySelector<HTMLButtonElement>("[data-ok]");
    if (ok) ok.onclick = () => send({ type: "pega_accept", on: !me!.ready });
  } else if (msg.phase === "fim" && !list && msg.state && root.querySelector(".pega-board")) {
    // primeiro o último lance no campo; a lista vem depois (ou no botão)
    drawGame(root, msg, send, quit);
    const show = () => { if (msgNow === msg) renderPega(msg, send, true); };
    toList = window.setTimeout(show, LAST_MS);
    root.querySelector<HTMLButtonElement>("[data-list]")!.onclick = show;
  } else if (msg.phase === "fim" && !msg.state) {
    root.innerHTML = `<div class="panel pega-box"><h3>${icon("ranking", "ico big")}${title}</h3><div class="note">Esta sala já terminou.</div>${quit}</div>`;
  } else if (msg.phase === "fim") {
    const st = msg.state!;
    const order = pegaPlaces({ ...st, mode: msg.mode });
    const mine = order.find((x) => x.p.id === msg.you)?.place;
    const tempo = msg.mode === "tempo";
    const linha = (p: PegaPlayer) => (tempo ? `${st.turn - p.taggedTurns} livre · ${p.dodges} defesa${p.dodges === 1 ? "" : "s"} · ${p.risk} no perigo${p.id === st.tagged ? " <em>terminou marcado</em>" : ""}` : p.outAt == null ? "último em pé" : `saiu no turno ${p.outAt}`);
    root.innerHTML = `<div class="panel pega-box lista"><h3>${icon("ranking", "ico big")}${title}</h3>
      ${mine ? `<div class="pega-place">${msg.mode === "sobrevive" && mine === 1 ? "A vaga é sua!" : `Você ficou em ${mine}º`}</div>` : ""}
      ${msg.events.length ? `<div class="pega-last"><small>Último lance</small>${lastPlay(msg)}</div>` : ""}
      <ol class="pega-list">${order.map(({ p, place }) => `<li class="${p.id === msg.you ? "you" : ""}"><span class="pega-n">${place}º</span><i class="pega-face">${face(p)}</i><span class="pega-who"><b>${esc(short(p.name))}</b><small>${linha(p)}</small></span>${tempo ? `<strong>${p.score} pts</strong>` : ""}</li>`).join("")}</ol>
      <div class="note pega-help">${tempo ? REGRA : "A ordem é de quem ficou mais tempo em pé."}</div>${quit}</div>`;
    root.querySelector(".pega-list .you")?.scrollIntoView({ block: "nearest" });
  } else drawGame(root, msg, send, quit);
  const q = root.querySelector<HTMLButtonElement>("[data-quit]");
  if (q) q.onclick = () => { hidePega(); send({ type: "pega_exit" }); };
}

function drawGame(root: HTMLElement, msg: PegaMsg, send: Send, quit: string) {
  const st = msg.state!;
  const s = st as unknown as PegaState;
  const me = pegaPlayer(s, msg.you);
  const it = pegaPlayer(s, st.tagged)!;
  const playing = !!me && me.outAt == null;
  const tagged = playing && st.tagged === msg.you;
  const last = msg.mode === "tempo" && st.turn + 1 === st.maxTurns;
  const over = msg.phase === "fim";
  const key = `${st.turn}:${msg.turnEndsAt}`;
  const fresh = key !== turnKey;
  if (fresh) {
    turnKey = key;
    pick.to = null;
    pick.target = null;
    pick.sent = false;
  }
  // tabuleiro: só na primeira vez; depois os jogadores deslizam para a casa nova
  if (!root.querySelector(".pega-board")) {
    root.innerHTML = `<div class="panel pega-box jogo"><div class="pega-top"><b class="pega-turn"></b><span class="pega-status"></span></div><div class="pega-time"><i></i></div><div class="pega-rank"></div>
      <div class="pega-board" style="--w:${PEGA.w};--h:${PEGA.h}"><div class="pega-cells"></div><div class="pega-tokens"></div><div class="pega-shot"></div></div><div class="pega-act"></div>${quit}</div>`;
  }
  const el = (c: string) => root.querySelector<HTMLElement>(`.${c}`)!;
  el("pega-turn").textContent = over ? "Fim de jogo" : msg.mode === "tempo" ? (st.turn + 1 === st.maxTurns ? "Último turno!" : `Turno ${st.turn + 1} de ${st.maxTurns}`) : `Sai um em ${PEGA.survivalTurns - (st.turn % PEGA.survivalTurns)} turno(s) · ${st.players.filter((p) => p.outAt == null).length} em pé`;
  // placar ao vivo: os três primeiros e você
  if (msg.mode === "tempo") {
    const order = pegaPlaces({ ...st, mode: msg.mode });
    el("pega-rank").innerHTML = order.filter((x, i) => i < 3 || x.p.id === msg.you).map(({ p, place }) => `<span class="${p.id === msg.you ? "you" : ""}">${place}º ${p.id === msg.you ? "Você" : esc(short(p.name))} <b>${p.score}</b></span>`).join("");
  }
  // a marca só troca de dono quando a bola chega
  const passed = fresh ? msg.events.find((x) => x.t === "tag" && x.from) : undefined;
  const marked = passed?.t === "tag" && passed.from ? passed.from : st.tagged;
  if (marked !== st.tagged) setTimeout(() => {
    if (turnKey === key) tokens.querySelectorAll<HTMLElement>("[data-tok]").forEach((t) => t.classList.toggle("it", t.dataset.tok === st.tagged));
  }, 900);
  const spot = (c: { x: number; y: number }) => `left:${((c.x + 0.5) / PEGA.w) * 100}%;top:${((c.y + 0.5) / PEGA.h) * 100}%`;
  const tokens = el("pega-tokens");
  for (const p of st.players) {
    let t = tokens.querySelector<HTMLElement>(`[data-tok="${CSS.escape(p.id)}"]`);
    if (!t) {
      t = document.createElement("button");
      t.dataset.tok = p.id;
      t.innerHTML = `<i class="pega-face">${face(p)}</i><small>${esc(short(p.name))}</small>`;
      tokens.append(t);
    }
    t.setAttribute("style", spot(p.pos));
    t.className = `pega-tok${p.id === msg.you ? " you" : ""}${p.id === marked ? " it" : ""}${p.outAt != null ? " out" : ""}${msg.ready.includes(p.id) ? " ready" : ""}`;
  }
  // o que aconteceu no turno passado
  if (fresh && msg.events.length) {
    const hit = msg.events.find((x) => x.t === "attack");
    const out = msg.events.find((x) => x.t === "out");
    const life = msg.events.find((x) => x.t === "life");
    const nm = (id: string) => (id === msg.you ? "você" : short(pegaPlayer(s, id)?.name ?? "?"));
    const txt = [hit ? `${PEGA_WEAPONS[hit.weapon].name} de ${nm(hit.by)} em ${nm(hit.target)}: ${hit.hit ? "acertou!" : `${PEGA_STANCES[hit.stance].name} segurou`}` : "Ninguém no alcance", out ? `${nm(out.id)} saiu` : "", life ? `${nm(life.id)} gastou a vida extra` : ""].filter(Boolean).join(" · ");
    el("pega-status").textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
    el("pega-status").classList.toggle("hit", !!hit?.hit);
    if (hit) {
      const a = pegaPlayer(s, hit.by)!.pos, b = pegaPlayer(s, hit.target)!.pos;
      const ball = document.createElement("span");
      ball.className = `pega-ball${hit.hit ? " hit" : ""}`;
      ball.innerHTML = icon("bola", "ico");
      ball.setAttribute("style", spot(a));
      const lay = el("pega-shot");
      lay.replaceChildren(ball);
      setTimeout(() => ball.setAttribute("style", spot(b)), 450);
      setTimeout(() => ball.remove(), 1700);
    }
  }
  if (over) {
    el("pega-cells").replaceChildren();
    tokens.querySelectorAll<HTMLElement>("[data-tok]").forEach((t) => { t.classList.remove("target", "aim", "ready"); t.style.pointerEvents = "none"; });
    root.querySelector<HTMLElement>(".pega-time i")!.style.width = "0";
    root.querySelector<HTMLElement>("[data-quit]")!.textContent = "Voltar ao saguão";
    const act = el("pega-act");
    act.innerHTML = `<div class="pega-last"><small>Último lance</small><span></span></div><button class="play" data-list>${icon("ranking")}Ver resultado</button>`;
    // espera a bola chegar para contar o que deu
    setTimeout(() => { if (act.isConnected) act.querySelector(".pega-last span")!.innerHTML = lastPlay(msg); }, 1000);
    return;
  }
  const paint = () => {
    const open = serverNow() >= msg.openAt - 100;
    const can = playing && open && !pick.sent;
    const cells = el("pega-cells");
    cells.innerHTML = can ? pegaCells(s, me!).map((c) => `<button data-cell="${c.x},${c.y}" class="${pick.to?.x === c.x && pick.to.y === c.y ? "on" : ""}" style="${spot(c)}"></button>`).join("") : "";
    cells.querySelectorAll<HTMLButtonElement>("[data-cell]").forEach((b) => (b.onclick = () => {
      const [x, y] = b.dataset.cell!.split(",").map(Number);
      pick.to = { x, y };
      paint();
    }));
    const from = me && { ...me, pos: pick.to ?? me.pos };
    tokens.querySelectorAll<HTMLButtonElement>("[data-tok]").forEach((t) => {
      const p = pegaPlayer(s, t.dataset.tok!)!;
      const ok = can && tagged && p !== me && p.outAt == null;
      t.classList.toggle("target", ok && pegaDist(from!.pos, p.pos) <= PEGA_WEAPONS[pick.weapon].range);
      t.classList.toggle("aim", pick.target === p.id);
      t.onclick = ok ? () => { pick.target = p.id; paint(); } : null;
      t.style.pointerEvents = ok ? "auto" : "none";
    });
    const act = el("pega-act");
    if (!playing) act.innerHTML = `<div class="note">${me ? "Você saiu. Assista até o fim." : "Você está assistindo."}</div>`;
    else if (pick.sent) act.innerHTML = `<div class="note">Escolha feita. Esperando os outros…</div>`;
    else if (tagged) {
      const target = pick.target ? pegaPlayer(s, pick.target)! : null;
      const chance = (w: PegaWeapon) => {
        if (!target || !from) return "";
        const xs = (Object.keys(PEGA_STANCES) as PegaStance[]).map((k) => Math.round(pegaChance(from, target, w, k) * 100));
        return pegaDist(from.pos, target.pos) > PEGA_WEAPONS[w].range ? "fora do alcance" : `${Math.min(...xs)}% a ${Math.max(...xs)}%`;
      };
      act.innerHTML = `<div class="pega-ask it">${icon("bola", "ico sm")}<b>Você está marcado.</b> ${last ? "É a última chance de passar a marca!" : "Ande, escolha a arma e toque no alvo."}</div>
        <div class="drill-opts">${(Object.keys(PEGA_WEAPONS) as PegaWeapon[]).map((w) => `<button data-w="${w}" class="${pick.weapon === w ? "on" : ""}" title="${PEGA_WEAPONS[w].desc}" ${open ? "" : "disabled"}>${icon(PEGA_WEAPONS[w].icon)}<b>${PEGA_WEAPONS[w].name}</b><small>${chance(w) || `força ${weaponValue(me!.attrs, w) + PEGA_WEAPONS[w].bonus} · alcance ${PEGA_WEAPONS[w].range}`}</small></button>`).join("")}</div>
        <button class="play" data-go ${open && pick.target ? "" : "disabled"}>${icon(ACTION_ICON.confirmar)}${pick.target ? "Atacar" : "Toque em um alvo"}</button>`;
    } else
      act.innerHTML = `<div class="pega-ask"><b>${esc(short(it.name))}</b> está marcado. Fuja e escolha como se defender.${last ? " <b>Quem ficar marcado agora cai para o último lugar.</b>" : ""}</div>
        <div class="drill-opts">${(Object.keys(PEGA_STANCES) as PegaStance[]).map((k) => `<button data-st="${k}" class="${pick.stance === k ? "on" : ""}" title="${PEGA_STANCES[k].desc}" ${open ? "" : "disabled"}>${icon(PEGA_STANCES[k].icon)}<b>${PEGA_STANCES[k].name} ${stanceValue(me!.attrs, k)}</b><small>boa contra ${PEGA_WEAPONS[PEGA_STANCES[k].good].name}, ruim contra ${PEGA_WEAPONS[PEGA_STANCES[k].bad].name}</small></button>`).join("")}</div>
        <button class="play" data-go ${open ? "" : "disabled"}>${icon(ACTION_ICON.confirmar)}Pronto</button>`;
    act.querySelectorAll<HTMLButtonElement>("[data-w]").forEach((b) => (b.onclick = () => { pick.weapon = b.dataset.w as PegaWeapon; paint(); }));
    act.querySelectorAll<HTMLButtonElement>("[data-st]").forEach((b) => (b.onclick = () => { pick.stance = b.dataset.st as PegaStance; paint(); }));
    const go = act.querySelector<HTMLButtonElement>("[data-go]");
    if (go) go.onclick = submit;
  };
  const submit = () => {
    if (pick.sent || msgNow?.turnEndsAt !== msg.turnEndsAt) return;
    pick.sent = true;
    send({ type: "pega_move", input: { to: pick.to, stance: pick.stance, weapon: pick.weapon, target: pick.target } });
    paint();
  };
  paint();
  if (!fresh) return;
  clearTimeout(auto);
  clearInterval(clock);
  setTimeout(() => { if (msgNow === msg || turnKey === key) paint(); }, Math.max(0, msg.openAt - serverNow()));
  // acabando o tempo, manda o que já escolheu (sem escolha nenhuma, a IA joga)
  if (playing) auto = window.setTimeout(() => { if (pick.to || pick.target) submit(); }, Math.max(0, msg.turnEndsAt - serverNow() - 350));
  clock = window.setInterval(() => {
    const bar = root.querySelector<HTMLElement>(".pega-time i");
    if (bar) bar.style.width = `${Math.max(0, Math.min(1, (msg.turnEndsAt - serverNow()) / (msg.turnEndsAt - msg.openAt))) * 100}%`;
  }, 100);
}

// ---------- Prova dos 100 ----------

let provaBusy = false;
export async function renderProva(msg: ProvaMsg, send: Send) {
  const root = $("drill");
  hideLobby();
  root.classList.add("show");
  document.body.classList.add("in-lobby");
  const v = msg.view;
  const draw = (locked: boolean) => {
    const marks = v.steps.map((s) => `<span style="left:${s.at}%"></span>`).join("");
    root.innerHTML = `<div class="panel drill-box"><h3>${icon("treino", "ico big")}Prova dos 100 <small>${esc(v.name)}</small></h3>
      <div class="prova-pts"><b>${v.points}</b><small>de ${v.goal}</small></div>
      <div class="prova-bar"><i style="width:${v.points}%"></i>${marks}</div>
      <div class="drill-meta">Tentativa ${Math.min(v.attempt + 1, v.attempts)}/${v.attempts} · ${v.hits} acertos · fica mais difícil aos ${v.steps.map((s) => s.at).join(" e aos ")} pontos</div>
      ${v.finished ? `<div class="pega-place">${v.points >= v.goal ? `100 pontos em ${v.attempt} tentativas!` : `Você fez ${v.points} pontos.`}</div>` : `<div class="drill-opts">${v.options.map((o, i) => `<button data-opt="${i}" ${locked ? "disabled" : ""}><b>${esc(o.label)}</b><small>${Math.round(o.chance * 100)}% · ${o.points} pontos</small></button>`).join("")}</div>`}
      <div class="drill-foot"><button data-exit>${v.finished ? "Saguão" : "Sair (dá para continuar depois)"}</button></div></div>`;
    root.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => (b.onclick = () => {
      if (provaBusy) return;
      provaBusy = true;
      draw(true);
      send({ type: "prova", option: Number(b.dataset.opt) });
    }));
    root.querySelector<HTMLButtonElement>("[data-exit]")!.onclick = () => { root.classList.remove("show"); send({ type: "prova_exit" }); };
  };
  if (msg.roll) {
    draw(true);
    await playRoll(msg.roll, { [msg.roll.who]: msg.roll.who });
  }
  provaBusy = false;
  draw(false);
}
