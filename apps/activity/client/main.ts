import { DiscordSDK } from "@discord/embedded-app-sdk";
import { eq, getP, options, type Action, type Cell, type Game, type Options, type Step, type TurnEvent } from "@ego/rules/legacy";
import { Stage, wait } from "./scene";

declare const __DISCORD_CLIENT_ID__: string;

const $ = (id: string) => document.getElementById(id)!;
const statusEl = $("status");
const stage = new Stage($("stage"));

type StateMsg = { type: "state"; game: Game; you: string | null; event: TurnEvent | null; feed: string[]; now: number };

let game: Game | null = null;
let you: string | null = null;
let clockSkew = 0;
let ws: WebSocket | null = null;
let animating = false;

// ---------- modos de ação (só no seu turno) ----------

type Mode = "mover" | "passar" | "driblar";
let mode: Mode = "mover";
let opts: Options | null = null;

function myTurn() {
  return !!game && !game.finished && !!you && game.actor === you && !animating;
}

function sendAction(a: Action) {
  if (!myTurn() || !ws) return;
  ws.send(JSON.stringify({ type: "action", action: a }));
  opts = null;
  renderActions();
  stage.clearMarkers();
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

function renderActions() {
  const bar = $("actions");
  const hint = $("hint");
  if (!myTurn() || !opts) {
    bar.classList.remove("show");
    hint.classList.remove("show");
    return;
  }
  const o = opts;
  const best = (xs: number[]) => (xs.length ? `até ${pct(Math.max(...xs))}` : "—");
  const btns: { key: string; label: string; sub: string; on?: boolean; disabled?: boolean; click: () => void }[] = o.carrier
    ? [
        { key: "mover", label: "Conduzir", sub: "2 casas", on: mode === "mover", disabled: !o.move.length, click: () => setMode("mover") },
        { key: "passar", label: "Passar", sub: best(o.pass.map((p) => p.chance)), on: mode === "passar", disabled: !o.pass.length, click: () => setMode("passar") },
        { key: "chutar", label: "Chutar", sub: o.shot ? pct(o.shot) : "longe", disabled: !o.shot, click: () => sendAction({ kind: "chutar" }) },
        { key: "driblar", label: "Driblar", sub: o.dribble.length ? "60%" : "ninguém perto", on: mode === "driblar", disabled: !o.dribble.length, click: () => setMode("driblar") },
        { key: "esperar", label: "Esperar", sub: "segura", click: () => sendAction({ kind: "esperar" }) },
      ]
    : [
        { key: "mover", label: "Mover", sub: "3 casas", on: mode === "mover", disabled: !o.move.length, click: () => setMode("mover") },
        { key: "desarmar", label: "Desarmar", sub: o.tackle ? "35%" : "encoste no portador", disabled: !o.tackle, click: () => sendAction({ kind: "desarmar" }) },
        { key: "esperar", label: "Esperar", sub: "segura", click: () => sendAction({ kind: "esperar" }) },
      ];
  bar.replaceChildren(
    ...btns.map((b) => {
      const el = document.createElement("button");
      el.innerHTML = `${b.label}<small>${b.sub}</small>`;
      if (b.on) el.classList.add("on");
      el.disabled = !!b.disabled;
      el.onclick = b.click;
      return el;
    }),
  );
  bar.classList.add("show");
  hint.textContent =
    mode === "mover" ? "Clique numa casa verde" : mode === "passar" ? "Clique num companheiro" : "Clique no adversário que vai driblar";
  hint.classList.add("show");
}

function setMode(m: Mode) {
  mode = m;
  showMarkers();
  renderActions();
}

function showMarkers() {
  stage.clearMarkers();
  if (!myTurn() || !opts) return;
  if (mode === "mover") for (const c of opts.move) stage.tile(c, "#4ade80", 0.32);
  if (mode === "passar") for (const p of opts.pass) stage.targetMarker(p.id, pct(p.chance), p.chance >= 0.6 ? "#4ade80" : p.chance >= 0.35 ? "#f5c542" : "#ff7a85");
  if (mode === "driblar")
    for (const d of opts.dribble) {
      stage.targetMarker(d.id, "60%", "#f5c542");
      stage.tile(d.dest, "#f5c542", 0.35);
    }
}

// ---------- input no campo ----------

const canvas = stage.renderer.domElement;
let drag: { x: number; y: number; moved: boolean } | null = null;
let hoverTile: { cell: Cell; mesh: ReturnType<Stage["tile"]> } | null = null;

// dedos/mouse ativos (pra pinça no celular)
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;
const spread = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

canvas.addEventListener("pointerdown", (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 2) {
    pinchDist = spread();
    if (drag) drag.moved = true; // dois dedos nunca viram clique
  } else drag = { x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener("pointermove", (e) => {
  const prev = pointers.get(e.pointerId);
  if (prev) {
    // delta calculado na mão: movementX vem zerado no toque em alguns celulares
    const mx = e.clientX - prev.x, my = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const d = spread();
      if (pinchDist > 0) stage.zoom = Math.min(2.2, Math.max(0.45, stage.zoom * (pinchDist / d)));
      pinchDist = d;
      return;
    }
    if (drag) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
      if (drag.moved) {
        stage.yawOffset += mx * 0.006;
        stage.pitch = Math.min(1.35, Math.max(0.2, stage.pitch + my * 0.004));
      }
      return;
    }
  }
  if (e.pointerType !== "mouse") return;
  // hover
  if (!myTurn() || mode !== "mover" || !opts) return;
  const { cell } = stage.pick(e.clientX, e.clientY);
  if (hoverTile && (!cell || !eq(cell, hoverTile.cell))) {
    stage.markers.remove(hoverTile.mesh);
    hoverTile = null;
  }
  if (cell && !hoverTile && opts.move.some((c) => eq(c, cell))) hoverTile = { cell, mesh: stage.tile(cell, "#ffffff", 0.4) };
});
const forget = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
};
canvas.addEventListener("pointercancel", (e) => {
  forget(e);
  drag = null;
});
canvas.addEventListener("pointerup", (e) => {
  forget(e);
  if (pointers.size > 0) return; // ainda tem dedo na tela
  const wasDrag = drag?.moved;
  drag = null;
  if (wasDrag || !myTurn() || !opts) return;
  const { playerId, cell } = stage.pick(e.clientX, e.clientY);
  if (mode === "passar" && playerId && opts.pass.some((p) => p.id === playerId)) return sendAction({ kind: "passar", target: playerId });
  if (mode === "driblar") {
    const d = opts.dribble.find((x) => x.id === playerId || (cell && eq(x.dest, cell)));
    if (d) return sendAction({ kind: "driblar", target: d.id });
  }
  if (mode === "mover" && cell && opts.move.some((c) => eq(c, cell))) return sendAction({ kind: "mover", to: cell });
});
canvas.addEventListener("wheel", (e) => {
  stage.zoom = Math.min(2.2, Math.max(0.45, stage.zoom * (1 + e.deltaY * 0.001)));
}, { passive: true });
function recenter() {
  stage.yawOffset = 0;
  stage.pitch = 0.62;
  stage.zoom = 1;
}
canvas.addEventListener("dblclick", recenter);
$("recenter").addEventListener("click", recenter);

// ---------- HUD ----------

let bannerTimer = 0;
function banner(text: string, tone: string, ms: number) {
  const b = $("banner");
  b.textContent = text;
  b.className = `hud panel show ${tone}`;
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => b.classList.remove("show"), ms);
}

function renderHud(msg: StateMsg) {
  const g = msg.game;
  $("sa").textContent = String(g.score.A);
  $("sb").textContent = String(g.score.B);
  const actor = getP(g, g.actor);
  const turnEl = $("turn");
  const mine = actor.id === you;
  turnEl.classList.toggle("mine", mine);
  $("turnText").textContent = g.finished
    ? "Fim de jogo"
    : mine
      ? `Sua vez! · turno ${g.turn + 1}`
      : `Vez de ${actor.name}${actor.human ? "" : " (bot)"} · turno ${g.turn + 1}`;
  $("feed").replaceChildren(...msg.feed.map((t) => Object.assign(document.createElement("div"), { textContent: t })));

  const end = $("end");
  if (g.finished) {
    const w = g.winner;
    const myTeam = you ? getP(g, you).team : null;
    $("endText").textContent =
      w === "draw" ? `Empate · ${g.score.A} x ${g.score.B}` : `${w === myTeam ? "Vitória!" : w === "A" ? "Azul venceu" : "Vermelho venceu"} · ${g.score.A} x ${g.score.B}`;
    end.classList.add("show");
  } else end.classList.remove("show");
}

// timer do turno humano
setInterval(() => {
  const bar = $("timer").firstElementChild as HTMLElement;
  if (!game || !game.deadline || game.finished) {
    bar.style.width = "0";
    return;
  }
  const left = game.deadline - (Date.now() + clockSkew);
  bar.style.width = `${Math.max(0, Math.min(1, left / 30000)) * 100}%`;
}, 200);

$("again").addEventListener("click", () => ws?.send(JSON.stringify({ type: "restart" })));

// ---------- aplicar estado / animar lance ----------

async function playStep(s: Step) {
  switch (s.s) {
    case "move":
      stage.focusOn(s.id);
      return stage.moveToken(s.id, s.path, s.withBall);
    case "ball":
      return stage.flyBall(s.from, s.to, s.arc, s.dur);
    case "give":
      stage.giveBall(s.id, s.pos);
      return;
    case "text":
      banner(s.text, s.tone, s.tone === "goal" ? 2100 : 850);
      if (s.tone === "goal") stage.burst(game ? getP(game, eventActor!).team : "A");
      return wait(s.tone === "goal" ? 2200 : 900);
    case "fall":
      return stage.fall(s.id);
    case "reset":
      return wait(600);
  }
}

let eventActor: string | null = null;

async function applyState(msg: StateMsg, ev: TurnEvent | null) {
  if (ev) {
    animating = true;
    renderActions();
    stage.clearMarkers();
    eventActor = ev.actor;
    stage.setActive(ev.actor, ev.actor === you);
    stage.focusOn(ev.actor, true);
    await wait(250);
    for (const s of ev.steps) await playStep(s);
    animating = false;
  }
  game = msg.game;
  you = msg.you;
  stage.setViewTeam(you ? getP(game, you).team : "A");
  stage.sync(game, you);
  renderHud(msg);
  await stage.settle(game, ev ? 450 : 0);
  const mine = game.actor === you && !game.finished;
  stage.setActive(game.finished ? null : game.actor, mine);
  stage.focusOn(game.actor, mine);
  mode = "mover";
  opts = mine ? options(game, game.actor) : null;
  showMarkers();
  renderActions();
}

let chain: Promise<void> = Promise.resolve();
function onState(msg: StateMsg) {
  clockSkew = msg.now - Date.now();
  chain = chain.then(() => applyState(msg, msg.event)).catch((e) => console.error(e));
}

// ---------- conexão ----------

function connect(join: Record<string, unknown>) {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws.addEventListener("open", () => ws!.send(JSON.stringify({ type: "join", ...join })));
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "state") {
      statusEl.classList.add("hide");
      onState(msg);
    }
  });
  ws.addEventListener("close", () => {
    statusEl.textContent = "Desconectado. Feche e abra a atividade de novo.";
    statusEl.classList.remove("hide");
  });
}

async function main() {
  const qs = new URLSearchParams(location.search);
  if (!qs.has("frame_id")) {
    // fora do Discord: só o modo de teste local (servidor precisa de ACTIVITY_DEV_LOGIN=1)
    if (qs.has("dev")) return connect({ dev: true, instanceId: "dev", name: qs.get("dev") || "Dev" });
    statusEl.textContent = "Abra pelo Discord (App Launcher ou comando Launch).";
    return;
  }

  const sdk = new DiscordSDK(__DISCORD_CLIENT_ID__);
  await sdk.ready();
  statusEl.textContent = "Autorizando…";
  const { code } = await sdk.commands.authorize({
    client_id: __DISCORD_CLIENT_ID__,
    response_type: "code",
    state: "",
    prompt: "none",
    scope: ["identify"],
  });
  const res = await fetch("/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const { access_token, error } = await res.json();
  if (!access_token) throw new Error(error ?? "sem access_token");
  await sdk.commands.authenticate({ access_token });
  statusEl.textContent = "Entrando em campo…";
  connect({ instanceId: sdk.instanceId, accessToken: access_token });
}

main().catch((e) => {
  console.error(e);
  statusEl.textContent = `Erro: ${e?.message ?? e}`;
  statusEl.classList.remove("hide");
});
