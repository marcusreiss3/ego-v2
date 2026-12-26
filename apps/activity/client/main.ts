import { DiscordSDK } from "@discord/embedded-app-sdk";
import { getMode, getTechnique, getLineage, rollItem, staminaTier, DIFFICULTY_LABEL, FLOW, HUMAN_TURN_MS, PENALTY_TURN_MS, STAMINA_TIER_LABEL, type ModeId, CAMPO_INFO, type Area } from "@ego/content";
import {
  DRIBBLE_INFO,
  actionOptions,
  atRoll,
  dribbleChance,
  dribbleDest,
  eq,
  folegoAfter,
  foulRisk,
  getPlayer,
  hasStatus,
  inArea,
  isFree,
  moveCells,
  passChance,
  sanitizeTurn,
  shotChance,
  sprintCost,
  tackleChance,
  techDribble,
  techProblem,
  withPos,
  upcomingActors,
  effectiveTech,
  type ActionInput,
  type Cell,
  type DribbleType,
  type MatchEvent,
  type MatchState,
  type PlayerState,
  type TurnInput,
  type Zone,
} from "@ego/rules";
import { hideCoach, pulse, showCoach, type AulaStep, type AulaView } from "./aula";
import { playCutin, preloadCutins } from "./cutin";
import { clearRolls, playRoll, pushRoll } from "./dice";
import { renderEfeitos } from "./efeitos";
import { ACTION_ICON, icon, rarityIcon, RARITY_LABEL } from "./icons";
import { hideDrill, hideLobby, renderDrill, renderEvRoom, renderLobby, renderPick, renderRewards, type DrillMsg, type EvRoomMsg, type LobbyMsg, type MatchProgress, type TeamInfo, onCampo } from "./lobby";
import type { ProvaMsg } from "../server/bluelock";
import { renderPega, renderProva, type PegaMsg } from "./bluelock";
import { penTurn, renderPenDots, renderPenZones, type PenView } from "./penaltis";
import { recolhivel } from "./recolher";
import { Stage, TEAM_COLOR, wait } from "./scene";
import { ballMs, MOVE_STEP_MS } from "./timing";

declare const __DISCORD_CLIENT_ID__: string;

const $ = (id: string) => document.getElementById(id)!;
const statusEl = $("status");

/**
 * Tamanho do HUD: proporcional à janela, com 1280x720 como referência. Em pixels fixos ele cobria o campo
 * quando o Discord abria a Activity numa janela pequena e sumia em tela cheia.
 */
function fitHud() {
  const w = innerWidth, h = innerHeight;
  const toque = matchMedia("(pointer: coarse)").matches;
  // celular já tem layout próprio (em pé e deitado): só o PC escala
  const k = toque || w < h ? 1 : Math.min(1.6, Math.max(0.66, Math.min(w / 1280, h / 720)));
  document.documentElement.style.setProperty("--hud", k.toFixed(3));
}
fitHud();
addEventListener("resize", fitHud);
// celular em pé: os botões quebram em mais linhas conforme a montagem; o que fica em cima deles sobe junto
new ResizeObserver(([e]) => {
  const h = (e.target as HTMLElement).offsetHeight;
  if (h) document.documentElement.style.setProperty("--jogada-h", `${h}px`);
}).observe($("plan"));
const stage = new Stage($("stage"));
stage.setMode(getMode("5v5"), "bluelock");
// saguão: o campo escolhido aparece ao fundo
onCampo((modo, campo) => { if (!s) stage.setMode(getMode(modo), campo); });
const qs = new URLSearchParams(location.search);

type MatchCfg = { mode: ModeId; kind: "bots" | "jogadores"; difficulty: keyof typeof DIFFICULTY_LABEL; campo?: Area; pens?: boolean };
type Clock = { half: 1 | 2; endsAt: number; intervalUntil: number; single?: boolean; golden?: boolean };
type EvView = { label: string; home: TeamInfo; away: TeamInfo; pens: { A: number; B: number } | null };
type StateMsg = { type: "state"; seq: number; match: MatchState; you: string | null; events: MatchEvent[] | null; actor: string | null; feed: string[]; deadline: number; now: number; cfg?: MatchCfg; progress?: MatchProgress | null; afk?: boolean; clock?: Clock | null; ev?: EvView | null; pen?: PenView | null; aula?: AulaView | null };

let s: MatchState | null = null;
let you: string | null = null;
let deadline = 0;
let clockSkew = 0;
let ws: WebSocket | null = null;
let animating = false;
/** Tutorial jogável em andamento (null = partida normal). */
let aula: AulaView | null = null;
let aulaWrong = false;
/** Disputa de pênaltis (null = partida normal). */
let pen: PenView | null = null;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const names = () => Object.fromEntries((s?.players ?? []).map((p) => [p.id, p.name]));

// ---------- plano do turno ----------

type Step = "move" | "action" | "pass" | "passCell" | "cross" | "dribble" | "dribbleType" | "tackle" | "mark" | "zone" | "tech" | "techTarget" | "repor" | "comandar" | "ler" | "ready";
interface Plan {
  move: Cell | null;
  sprint: boolean;
  action: ActionInput | null;
  support: TurnInput["support"];
  arm: string | null;
  flow: TurnInput["flow"];
  step: Step;
  /** Estado intermediário dos submenus. */
  passStyle?: "rasteiro" | "alto" | "espaco";
  dribbleTarget?: string;
  tech?: string;
  techSlot?: "acao" | "apoio" | "despertar";
}
let plan: Plan = freshPlan();
function freshPlan(): Plan {
  return { move: null, sprint: false, action: null, support: null, arm: null, flow: null, step: "move" };
}

function myTurn() {
  return !!s && !s.finished && !pen && !!you && s.actor === you && !animating && !aula?.cleared;
}
const me = (): PlayerState | null => (s && you ? getPlayer(s, you) : null);
/** Roda `fn` com o jogador na casa planejada e já no Fluxo, se ele vai ativar (para as opções e chances mostradas). */
function atPlan<T>(fn: () => T): T {
  const p = me()!;
  const antes = p.statuses;
  if (plan.flow?.use === "estado") p.statuses = [...antes.filter((x) => x.id !== "em_fluxo"), { id: "em_fluxo", turns: 0, uses: FLOW.stateActions }];
  try {
    return plan.move ? withPos(s!, p, plan.move, fn) : fn();
  } finally {
    p.statuses = antes;
  }
}

/**
 * Chance da jogada montada: roda `fn` numa cópia da partida já com o movimento, o apoio e o Fluxo do plano (e a técnica em
 * escolha), do jeito que o servidor vai rolar. A cópia vale até o plano ou a partida mudar.
 */
type Alvo = { target?: string; cell?: Cell };
let copia: { chave: string; de: MatchState; r: ReturnType<typeof atRoll> } | null = null;
function chance(fn: (s: MatchState, p: PlayerState) => number, tech?: string | null, alvo?: Alvo): number {
  const input = { ...planInput(), action: { kind: "nada" } as const, arm: null };
  const chave = JSON.stringify([input, tech, alvo]);
  if (copia?.chave !== chave || copia.de !== s) copia = { chave, de: s!, r: atRoll(s!, input, tech ? { id: tech, ...alvo } : undefined) };
  return fn(copia.r.s, copia.r.p);
}
const chancePasse = (id: string, style: "rasteiro" | "alto", tech?: string | null, repor = false) =>
  chance((m, p) => { const t = getPlayer(m, id); return passChance(m, p, t.pos, style, t, repor ? [{ source: "habilidade", value: 1, label: "Reposição" }] : []); }, tech, { target: id });

/** Troca o destino e tira da jogada só o que deixou de ser possível de lá. */
function setMove(move: Cell | null) {
  plan.move = move;
  // andar sozinho já pode ser confirmado
  if (!plan.action || plan.action.kind === "nada") plan.action = move ? { kind: "nada" } : null;
  const ok = sanitizeTurn(s!, planInput());
  const caiu: string[] = [];
  if (plan.action && plan.action.kind !== "nada" && ok.action.kind === "nada") { caiu.push(actionName(plan.action)); plan.action = move ? { kind: "nada" } : null; }
  if (plan.support && !ok.support) { caiu.push(getTechnique(plan.support.tech)?.name ?? "Apoio"); plan.support = null; }
  if (caiu.length) banner(`Não dá daqui: ${caiu.join(" e ")}`, "bad", 1100);
  backToPlan();
}

/** Sai de qualquer escolha pela metade (alvo, canto, submenu) sem mexer no que já está na jogada. */
function backToPlan() {
  closeMenus();
  plan.step = plan.action ? "ready" : "action";
  render();
}

/** Começa a escolher o alvo de uma ação básica. */
function pick(step: Step) {
  closeMenus();
  plan.step = step;
  render();
}

/** O plano como o servidor recebe (sem ação escolhida = ficar). */
const planInput = (): TurnInput => ({ move: plan.move, sprint: plan.sprint, action: plan.action ?? { kind: "nada" }, support: plan.support, arm: plan.arm, flow: plan.flow });

function sendTurn() {
  if (!myTurn() || !ws || !plan.action) return;
  const input = planInput();
  ws.send(JSON.stringify({ type: "turn", input }));
  plan = freshPlan();
  closeMenus();
  render();
}

function setAction(a: ActionInput) {
  plan.action = a;
  plan.step = "ready";
  closeMenus();
  render();
}

function closeMenus() {
  $("menu").className = "menu panel";
  $("zones").className = "panel";
  // técnica escolhida pela metade não pode sobrar: o próximo Chute ou Cruzar sairia como ela
  plan.tech = undefined;
  plan.techSlot = undefined;
}

// ---------- tutorial jogável ----------

/** O próximo toque da lição, conforme o que já foi escolhido no plano. */
function aulaStep(): AulaStep | null {
  if (!aula || !s || !myTurn()) return null;
  const a = plan.action;
  const go: AulaStep = { text: "Tudo pronto: toque em <b>Confirmar</b>.", focus: ["Confirmar"] };
  const menu = $("menu").classList.contains("show");
  const goal = $("zones").classList.contains("show");
  const corner: AulaStep = { text: "Toque num <b>canto do gol</b>.", focus: [], goal: true };
  switch (aula.id) {
    case "mover":
      return plan.move ? (eq(plan.move, s.ball.pos) ? go : { text: "Essa não é a casa da bola. Toque na casa <b>dourada</b>.", focus: [] }) : { text: "Toque na casa <b>dourada</b>, onde está a bola.", focus: [] };
    case "passe":
      if (a?.kind === "passe") return go;
      if (plan.step === "pass") return { text: "Toque no <b>companheiro</b> que vai receber. O número é a chance.", focus: [] };
      return menu ? { text: "Escolha <b>Rasteiro</b>, o passe mais simples.", focus: ["Rasteiro"] } : { text: "Toque em <b>Passe</b>.", focus: ["Passe"] };
    case "drible":
      if (a?.kind === "drible") return go;
      if (menu) return { text: "Escolha um <b>tipo de drible</b>.", focus: Object.values(DRIBBLE_INFO).map((d) => d.label) };
      return plan.step === "dribble" ? { text: "Toque no <b>adversário</b> marcado.", focus: [] } : { text: "Toque em <b>Drible</b>.", focus: ["Drible"] };
    case "desarme":
      return a?.kind === "desarme" ? go : { text: "Toque em <b>Desarme</b>.", focus: ["Desarme"] };
    case "chute":
      return a?.kind === "chute" ? go : goal ? corner : { text: "Toque em <b>Chute</b>.", focus: ["Chute"] };
    case "ler":
      return a?.kind === "ler" ? go : goal ? corner : { text: "Toque em <b>Ler o chute</b>.", focus: ["Ler o chute"] };
    case "repor":
      return a?.kind === "repor" ? go : plan.step === "repor" ? { text: "Toque no <b>companheiro</b> que vai receber.", focus: [] } : { text: "Toque em <b>Repor</b>.", focus: ["Repor"] };
    case "comandar":
      return a?.kind === "comandar" ? go : plan.step === "comandar" ? { text: "Toque num <b>companheiro</b> marcado.", focus: [] } : { text: "Toque em <b>Comandar</b>.", focus: ["Comandar"] };
    case "tecnica": {
      const def = me()!.loadout.map((id) => getTechnique(id)).find((t) => t && t.kind !== "despertar");
      if (!def) return null;
      // apoio e reação vão junto com uma ação: "Ficar" basta
      if (def.kind !== "acao" && (plan.support || plan.arm)) return a ? go : { text: "Ela vai junto com uma ação. Toque em <b>Ficar</b>.", focus: ["Ficar"] };
      if (a?.kind === "tecnica") return go;
      if (menu) return { text: `Escolha <b>${def.name}</b>.`, focus: [def.name] };
      if (goal) return corner;
      if (plan.step === "cross") return { text: "Toque numa <b>casa da área</b>.", focus: [] };
      if (plan.step === "techTarget") return { text: def.target === "casa" ? "Toque numa <b>casa vazia</b> perto de você." : def.target === "aliado" || def.base === "passe" ? "Toque num <b>companheiro</b> marcado." : "Toque no <b>adversário</b> marcado.", focus: [] };
      const open = def.kind === "acao" ? "Técnicas" : def.kind === "apoio" ? "Apoio" : "Reação";
      return { text: `Toque em <b>${open}</b>${def.kind === "reacao" ? ": ela fica armada e dispara sozinha na vez do adversário" : ""}.`, focus: [open] };
    }
  }
}

function drawCoach() {
  if (!aula || animating) { hideCoach(); pulse(null); return; }
  const step = aulaStep();
  showCoach(aula, step, aulaWrong, {
    next: () => sendMsg({ type: "aula_next" }),
    exit: () => sendMsg({ type: "aula_exit" }),
    play: () => { sendMsg({ type: "aula_exit" }); sendMsg({ type: "start", cfg: { mode: "3v3", kind: "bots", difficulty: "facil" } }); },
  });
  pulse(step);
}

// ---------- desenho do painel ----------

/** Botão do HUD. `icon` é um pictograma de /hud; `chance` é o único número que fica na tela nos botões de ação, e `sub` vira dica. */
function btn(label: string, sub: string, opts: { on?: boolean; disabled?: boolean; cls?: string; icon?: string; chance?: string; click: () => void }): HTMLButtonElement {
  const b = document.createElement("button");
  b.dataset.k = label;
  b.innerHTML = `${opts.icon ? `<img class="btn-ico" src="/hud/i-${opts.icon}.webp" alt="" draggable="false">` : ""}<span>${label}</span><small>${opts.chance ?? sub}</small>`;
  if (sub) b.title = sub;
  if (opts.on) b.classList.add("on");
  if (opts.cls) b.classList.add(opts.cls);
  b.disabled = !!opts.disabled;
  b.onclick = (e) => { e.stopPropagation(); opts.click(); };
  return b;
}

/** Pictograma da técnica: o da ação que ela usa de base; sem base, o do tipo. */
function techIcon(id: string): string {
  const def = getTechnique(id);
  if (def?.base && def.base !== "nenhuma") return def.base;
  return def?.kind === "apoio" ? "apoio" : def?.kind === "reacao" ? "reacao" : "tecnica";
}

const ACTION_LABEL: Record<string, string> = {
  nada: "Ficar", proteger: "Proteger", pedir: "Pedir bola", passe: "Passe", cruzamento: "Cruzamento", chute: "Chute", drible: "Drible",
  desarme: "Desarme", marcar: "Marcar", repor: "Repor", comandar: "Comandar", ler: "Ler o chute", tecnica: "Técnica",
};

const CANTO = ["alto, à esquerda", "alto, no meio", "alto, à direita", "baixo, à esquerda", "baixo, no meio", "baixo, à direita"];
const PASSE = { rasteiro: "Passe rasteiro", alto: "Passe alto", espaco: "Passe no espaço" };

function actionName(a: ActionInput): string {
  if (a.kind === "tecnica") return getTechnique(a.tech)?.name ?? "Técnica";
  if (a.kind === "passe") return PASSE[a.style];
  if (a.kind === "drible") return DRIBBLE_INFO[a.type].label;
  return ACTION_LABEL[a.kind];
}

/** Em quem ou onde: nome do alvo, canto do gol ou nada. */
function alvo(a: object): string {
  const { target, zone } = a as { target?: string; zone?: Zone };
  if (target) return s!.players.find((x) => x.id === target)?.name ?? "";
  return zone !== undefined ? CANTO[zone] : "";
}

const ESCOLHENDO: Partial<Record<Step, [icon: string, nome: string, falta: string]>> = {
  pass: ["passe", "Passe", "escolha o companheiro"],
  passCell: ["espaco", "Passe no espaço", "escolha a casa"],
  cross: ["cruzamento", "Cruzamento", "escolha a casa"],
  dribble: ["drible", "Drible", "escolha o adversário"],
  mark: ["marcar", "Marcar", "escolha o adversário"],
  repor: ["repor", "Repor", "escolha o companheiro"],
  comandar: ["comandar", "Comandar", "escolha o defensor"],
  techTarget: ["tecnica", "Técnica", "escolha o alvo"],
};

/** Painel lateral: tudo o que sai ao Confirmar, na ordem em que o motor executa, com um X para tirar cada parte. */
function renderJogada() {
  const box = $("jogada");
  const itens: { icon: string; nome: string; info: string; meio?: boolean; tirar: () => void }[] = [];
  if (myTurn() && !aula) {
    const p = me()!;
    const custo = (id: string) => `${effectiveTech(p, id)?.cost ?? 0} de fôlego`;
    const { flow, support, action, arm } = plan;
    if (flow?.use === "estado") itens.push({ icon: "fluxo", nome: "Fluxo", info: `vantagem em ${FLOW.stateActions} rolagens`, tirar: () => { plan.flow = null; } });
    if (plan.move) itens.push({ icon: "corrida", nome: plan.sprint ? "Correr" : "Andar", info: plan.sprint ? `${sprintCost(p)} de fôlego` : "", tirar: () => { plan.sprint = false; setMove(null); } });
    if (flow?.use === "despertar") itens.push({ icon: "despertar", nome: getTechnique(flow.tech)?.name ?? "Despertar", info: "gasta o Fluxo todo", tirar: () => { plan.flow = null; } });
    if (support) itens.push({ icon: "apoio", nome: getTechnique(support.tech)?.name ?? "Apoio", info: alvo(support) || custo(support.tech), tirar: () => { plan.support = null; } });
    if (action && !(action.kind === "nada" && plan.move))
      itens.push({
        icon: action.kind === "tecnica" ? techIcon(action.tech) : action.kind === "nada" ? "ficar" : action.kind,
        nome: actionName(action),
        info: alvo(action) || (action.kind === "tecnica" ? custo(action.tech) : ""),
        tirar: () => { plan.action = plan.move ? { kind: "nada" } : null; },
      });
    if (arm) itens.push({ icon: "reacao", nome: getTechnique(arm)?.name ?? "Reação", info: "na vez do adversário", tirar: () => { plan.arm = null; } });
    const e = ESCOLHENDO[plan.step];
    if (e) itens.push({ icon: e[0], nome: (plan.step === "techTarget" || plan.step === "cross") && plan.tech ? getTechnique(plan.tech)!.name : e[1], info: e[2], meio: true, tirar: () => {} });
  }
  box.classList.toggle("show", itens.length > 0);
  $("jogadaN").textContent = String(itens.length);
  $("jogadaLista").replaceChildren(...itens.map((i) => {
    const li = document.createElement("li");
    if (i.meio) li.className = "meio";
    const img = Object.assign(document.createElement("img"), { src: `/hud/i-${i.icon}.webp`, alt: "", draggable: false });
    const txt = document.createElement("div");
    txt.append(Object.assign(document.createElement("b"), { textContent: i.nome }), Object.assign(document.createElement("small"), { textContent: i.info }));
    const x = Object.assign(document.createElement("button"), { type: "button", title: `Cancelar ${i.nome}` });
    x.setAttribute("aria-label", x.title);
    x.innerHTML = `<img src="/hud/i-fechar.webp" alt="" draggable="false">`;
    x.onclick = () => { i.tirar(); backToPlan(); };
    li.append(img, txt, x);
    return li;
  }));
}

function render() {
  renderPlan();
  if (s) renderPenZones(s, pen, !animating, (zone) => sendMsg({ type: "pen", n: pen?.n, zone }));
  renderJogada();
  renderFolego();
  drawCoach();
}

/** Barra de fôlego. Com algo na jogada, mostra também com quanto você termina o turno se confirmar. */
function renderFolego() {
  const p = me();
  if (!p) return;
  const max = p.folegoMax || 100;
  const montou = !!(plan.move || plan.action || plan.support || plan.arm || plan.flow);
  const depois = myTurn() && montou ? folegoAfter(s!, planInput()) : null;
  const tier = staminaTier(depois ?? p.folego, max);
  const aviso = tier === "cansado" || tier === "exausto" ? ` · ${STAMINA_TIER_LABEL[tier]}` : "";
  $("folegoN").textContent = `${Math.round(p.folego)}${depois === null ? "" : ` → ${Math.round(depois)}`}/${max}${aviso}`;
  $("folegoN").title = depois === null ? "" : "Fôlego no fim do turno se você confirmar, já com a recuperação do começo do turno";
  const bar = $("folego");
  bar.dataset.tier = tier;
  const w = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  // cheio = o que sobra; claro = o que a jogada gasta (ou o que recupera)
  (bar.firstElementChild as HTMLElement).style.width = w(Math.min(p.folego, depois ?? p.folego));
  (bar.lastElementChild as HTMLElement).style.width = depois === null ? "0" : w(Math.abs(p.folego - depois));
}

function renderPlan() {
  const bar = $("plan");
  const hint = $("hint");
  stage.clearMarkers();
  if (!myTurn() || !s) {
    bar.classList.remove("show");
    hint.classList.remove("show");
    closeMenus();
    return;
  }
  const p = me()!;
  bar.classList.add("show");

  // movimento
  if (plan.step === "move" || plan.step === "action" || plan.step === "ready") {
    for (const c of moveCells(s, p.id, plan.sprint)) stage.tile(c, plan.move && eq(c, plan.move) ? "#f5c542" : "#4ade80", plan.move && eq(c, plan.move) ? 0.55 : 0.28);
    if (plan.move) stage.ghost(plan.move, TEAM_COLOR[p.team]);
    if (aula?.id === "mover" && !plan.move) stage.tile(s.ball.pos, "#f5c542", 0.7);
  }

  const o = atPlan(() => actionOptions(s!, p.id));
  const actions = $("actions");
  const list: HTMLButtonElement[] = [];
  const kindOn = (k: string) => plan.action?.kind === k;

  if (p.keeper && o.carrier) {
    list.push(btn("Repor", "passe +1", { chance: "", icon: "repor", on: kindOn("repor"), click: () => pick("repor") }));
  } else if (o.carrier) {
    const bestPass = Math.max(0, ...o.pass.map((id) => chancePasse(id, "rasteiro")));
    list.push(btn("Passe", o.pass.length ? `até ${pct(bestPass)}` : "—", { icon: "passe", chance: o.pass.length ? pct(bestPass) : "", on: kindOn("passe"), disabled: !o.pass.length, click: () => openPassMenu() }));
    list.push(btn("Chute", o.shot ? "escolha o canto" : "longe", { chance: "", icon: "chute", on: kindOn("chute"), disabled: !o.shot, click: () => { closeMenus(); openZones(); } }));
    list.push(btn("Drible", o.dribble.length ? `${o.dribble.length} alvo(s)` : "ninguém colado", { chance: "", icon: "drible", on: kindOn("drible"), disabled: !o.dribble.length, click: () => pick("dribble") }));
    if (o.cross) list.push(btn("Cruzar", "na área", { chance: "", icon: "cruzamento", on: kindOn("cruzamento"), click: () => pick("cross") }));
    list.push(btn("Proteger", "+3 vs desarme", { chance: "", icon: "proteger", on: kindOn("proteger"), click: () => setAction({ kind: "proteger" }) }));
  } else if (p.keeper) {
    list.push(btn("Ler o chute", "escolhe a zona", { chance: "", icon: "ler", on: kindOn("ler"), click: () => { pick("ler"); openZones(true); } }));
    list.push(btn("Comandar", "+1 a um defensor", { chance: "", icon: "comandar", on: kindOn("comandar"), click: () => pick("comandar") }));
  } else {
    const tk = o.tackle[0];
    const batido = hasStatus(p, "batido");
    const risco = tk ? atPlan(() => foulRisk(s!, p)) : 0;
    list.push(btn(risco ? "Desarme (área)" : "Desarme", tk ? `${pct(chance((m, eu) => tackleChance(m, eu, tk)))}${risco ? ` · na sua área: errar tem ${pct(risco)} de chance de pênalti` : ""}` : batido ? "Batido: parado até o adversário jogar" : "encoste no portador", { icon: "desarme", chance: tk ? pct(chance((m, eu) => tackleChance(m, eu, tk))) : "", on: kindOn("desarme"), disabled: !tk, click: () => setAction({ kind: "desarme", target: tk }) }));
    list.push(btn("Marcar", o.mark.length ? "adversário colado" : "ninguém perto", { chance: "", icon: "marcar", on: kindOn("marcar"), disabled: !o.mark.length, click: () => pick("mark") }));
    list.push(btn("Pedir bola", "+1 no passe", { chance: "", icon: "pedir", on: kindOn("pedir"), click: () => setAction({ kind: "pedir" }) }));
  }
  // técnicas de ação
  const acts = p.loadout.concat(p.copied ? [p.copied] : []).filter((id) => getTechnique(id)?.kind === "acao");
  if (acts.length) list.push(btn("Técnicas", `${acts.length}`, { chance: "", on: kindOn("tecnica"), cls: "tech", icon: "tecnica", click: () => openTechMenu("acao") }));
  const go = btn("Confirmar", !plan.action ? "escolha a ação" : plan.action.kind === "nada" && plan.move ? "só andar" : "enviar jogada", { cls: "go", icon: "confirmar", disabled: !plan.action, click: sendTurn });
  actions.replaceChildren(...list);
  $("go").replaceChildren(go);

  // extras: corrida, apoio, reação, Fluxo
  const extras = $("extras");
  const ex: HTMLButtonElement[] = [];
  ex.push(btn("Corrida", p.folego >= sprintCost(p) ? `+2 casas · ${sprintCost(p)} fôlego` : "sem fôlego", { icon: "corrida", on: plan.sprint, disabled: p.folego < sprintCost(p), click: () => { plan.sprint = !plan.sprint; setMove(null); } }));
  ex.push(btn("Ficar", "termina a vez sem ação", { icon: "ficar", on: kindOn("nada"), click: () => setAction({ kind: "nada" }) }));
  const supports = p.loadout.filter((id) => getTechnique(id)?.kind === "apoio");
  if (supports.length) ex.push(btn("Apoio", plan.support ? getTechnique(plan.support.tech)!.name : "técnica junto", { on: !!plan.support, cls: "tech", icon: "apoio", click: () => openTechMenu("apoio") }));
  const reacts = p.loadout.filter((id) => getTechnique(id)?.kind === "reacao");
  if (reacts.length) ex.push(btn("Reação", plan.arm ? getTechnique(plan.arm)!.name : "armar", { on: !!plan.arm, cls: "tech", icon: "reacao", click: () => openReactMenu(reacts) }));
  if (p.fluxo >= FLOW.max) {
    ex.push(btn("Fluxo", `vantagem nas próximas ${FLOW.stateActions} rolagens`, { icon: "fluxo", on: plan.flow?.use === "estado", click: () => { plan.flow = plan.flow?.use === "estado" ? null : { use: "estado" }; render(); } }));
    const aw = p.loadout.find((id) => getTechnique(id)?.kind === "despertar");
    if (aw) {
      const prob = techProblem(s, p, aw, "despertar");
      ex.push(btn("Despertar", prob ?? getTechnique(aw)!.name, { on: plan.flow?.use === "despertar", disabled: !!prob, cls: "tech", icon: "despertar", click: () => { plan.flow = plan.flow?.use === "despertar" ? null : { use: "despertar", tech: aw }; render(); } }));
    }
  }
  extras.replaceChildren(...ex);

  // alvos no campo conforme o passo
  let text = "Mova para uma casa verde ou escolha a ação";
  if (plan.step === "pass" || plan.step === "repor") {
    text = "Clique no companheiro";
    const style = plan.step === "repor" ? "rasteiro" : plan.passStyle ?? "rasteiro";
    for (const id of o.pass) {
      const c = chancePasse(id, style === "alto" ? "alto" : "rasteiro", null, plan.step === "repor");
      stage.targetMarker(id, pct(c), c >= 0.6 ? "#4ade80" : c >= 0.35 ? "#f5c542" : "#ff7a85");
    }
  }
  if (plan.step === "passCell") {
    text = "Clique numa casa vazia para lançar";
    const from = plan.move ?? p.pos;
    for (let dx = -6; dx <= 6; dx++)
      for (let dy = -6; dy <= 6; dy++) {
        const c = { x: from.x + dx, y: from.y + dy };
        if ((dx || dy) && isFree(s, c, getMode(s.setup.mode))) stage.tile(c, "#f5c542", 0.18);
      }
  }
  if (plan.step === "cross") {
    text = "Clique numa casa da área";
    const m = getMode(s.setup.mode);
    const foe = p.team === "A" ? "B" : "A";
    for (let x = 0; x < m.width; x++) for (let y = 0; y < m.height; y++) if (inArea({ x, y }, foe, m)) stage.tile({ x, y }, "#22d3ee", 0.3);
  }
  if (plan.step === "dribble" || (plan.step === "techTarget" && getTechnique(plan.tech!)?.base === "drible")) {
    text = "Clique no adversário que vai driblar";
    const tech = plan.step === "techTarget" ? plan.tech : null;
    for (const d of o.dribble)
      stage.targetMarker(d.target, tech ? pct(chance((m, eu) => dribbleChance(m, eu, d.target, techDribble(m, eu, getPlayer(m, d.target))!), tech, { target: d.target })) : "driblar", "#f5c542");
  }
  if (plan.step === "mark") {
    text = "Clique no adversário para marcar";
    for (const id of o.mark) stage.targetMarker(id, "marcar", "#c9a2ff");
  }
  if (plan.step === "comandar") {
    text = "Clique num defensor";
    for (const t of s.players.filter((x) => x.team === p.team && !x.keeper)) stage.targetMarker(t.id, "+1", "#93c5fd");
  }
  if (plan.step === "techTarget") {
    const def = getTechnique(plan.tech!)!;
    if (def.target === "casa") text = "Clique numa casa vazia";
    if (def.target === "aliado") { text = "Clique no aliado"; for (const t of s.players.filter((x) => x.team === p.team && x.id !== p.id)) stage.targetMarker(t.id, def.name, "#7c5cff"); }
    if (def.target === "adversario") { text = "Clique no adversário"; for (const t of s.players.filter((x) => x.team !== p.team)) stage.targetMarker(t.id, def.name, "#7c5cff"); }
    if (def.base === "passe") { text = "Clique no companheiro"; for (const id of o.pass) stage.targetMarker(id, pct(chancePasse(id, "rasteiro", def.id)), "#7c5cff"); }
    if (def.base === "desarme") { text = "Clique no portador"; for (const id of o.tackle) stage.targetMarker(id, pct(chance((m, eu) => tackleChance(m, eu, id), def.id, { target: id })), "#7c5cff"); }
  }
  if (plan.step === "ready") {
    text = "Jogada pronta: confira e confirme";
    const d = dribleDoPlano();
    if (d) stage.landing(d.cell, d.nome);
  }
  hint.textContent = text;
  hint.classList.add("show");
}

// ---------- submenus ----------

function showMenu(items: HTMLButtonElement[]) {
  const m = $("menu");
  m.replaceChildren(...items, btn("Fechar", "", { cls: "fechar", icon: "fechar", click: backToPlan }));
  $("zones").className = "panel";
  m.className = "menu panel show";
  drawCoach();
}

function openPassMenu() {
  const p = me()!;
  const o = atPlan(() => actionOptions(s!, p.id));
  const best = (style: "rasteiro" | "alto") => Math.max(0, ...o.pass.map((id) => chancePasse(id, style)));
  showMenu([
    btn("Rasteiro", `até ${pct(best("rasteiro"))}`, { icon: "passe", click: () => { plan.passStyle = "rasteiro"; pick("pass"); } }),
    btn("Alto", `até ${pct(best("alto"))} · disputa no alto`, { icon: "alto", click: () => { plan.passStyle = "alto"; pick("pass"); } }),
    btn("No espaço", "casa vazia", { icon: "espaco", click: () => { plan.passStyle = "espaco"; pick("passCell"); } }),
  ]);
}

/** Drible montado no plano (básico ou de técnica): nome e casa onde termina se der certo. */
function dribleDoPlano(): { nome: string; cell: Cell } | null {
  const a = plan.action;
  const p = me()!;
  if (a?.kind !== "drible" && !(a?.kind === "tecnica" && a.target && getTechnique(a.tech)?.base === "drible")) return null;
  return atPlan(() => {
    const o = getPlayer(s!, a.target!);
    const type = a.kind === "drible" ? a.type : techDribble(s!, p, o);
    const cell = type ? dribbleDest(s!, getMode(s!.setup.mode), p, o, type) : null;
    return cell && { nome: actionName(a), cell };
  });
}

function openDribbleTypes(target: string) {
  const p = me()!;
  const o = atPlan(() => actionOptions(s!, p.id));
  const d = o.dribble.find((x) => x.target === target);
  if (!d) return;
  // cada drible termina numa casa: mostra todas antes da escolha (os que param na mesma casa dividem a etiqueta)
  const casas = new Map<string, { cell: Cell; nomes: string[] }>();
  for (const t of d.types) {
    const cell = atPlan(() => dribbleDest(s!, getMode(s!.setup.mode), p, getPlayer(s!, target), t));
    if (!cell) continue;
    const k = `${cell.x},${cell.y}`;
    casas.set(k, { cell, nomes: [...(casas.get(k)?.nomes ?? []), DRIBBLE_INFO[t].label.split(" ")[0]] });
  }
  stage.clearMarkers();
  if (plan.move) stage.ghost(plan.move, TEAM_COLOR[p.team]);
  for (const { cell, nomes } of casas.values()) stage.landing(cell, nomes.join(" · "));
  showMenu(d.types.map((t: DribbleType) =>
    btn(DRIBBLE_INFO[t].label, pct(chance((m, eu) => dribbleChance(m, eu, target, t))), { icon: t, click: () => setAction({ kind: "drible", type: t, target }) }),
  ));
}

function openTechMenu(slot: "acao" | "apoio") {
  const p = me()!;
  const ids = p.loadout.concat(slot === "acao" && p.copied ? [p.copied] : []).filter((id) => getTechnique(id)?.kind === slot);
  showMenu(ids.map((id) => {
    const def = effectiveTech(p, id)!;
    const cd = p.cooldowns[id] ?? 0;
    const noTarget = !def.target || def.target === "nenhum";
    const baseNeedsParam = def.base && def.base !== "nenhuma";
    const prob = noTarget && !baseNeedsParam ? atPlan(() => techProblem(s!, p, id, slot)) : cd > 0 ? `recarga ${cd}` : p.folego < def.cost ? "sem fôlego" : null;
    return btn(def.name, prob ?? `${def.cost} fôlego · ${def.desc}`, {
      icon: techIcon(id),
      disabled: !!prob,
      on: (slot === "apoio" && plan.support?.tech === id) || (plan.action?.kind === "tecnica" && plan.action.tech === id),
      click: () => {
        closeMenus();
        if (slot === "apoio" && noTarget) { plan.support = plan.support?.tech === id ? null : { tech: id }; render(); return; }
        plan.tech = id;
        plan.techSlot = slot;
        if (def.base === "chute") { openZones(); return; }
        if (def.base === "cruzamento") { plan.step = "cross"; render(); return; }
        if (!noTarget || baseNeedsParam) { plan.step = "techTarget"; render(); return; }
        setAction({ kind: "tecnica", tech: id });
      },
    });
  }));
}

function openReactMenu(ids: string[]) {
  const p = me()!;
  showMenu(ids.map((id) => {
    const def = effectiveTech(p, id)!;
    const prob = techProblem(s!, p, id, "reacao");
    return btn(def.name, prob ?? `${def.cost} fôlego · ${def.desc}`, { icon: techIcon(id), disabled: !!prob, on: plan.arm === id, click: () => { plan.arm = plan.arm === id ? null : id; closeMenus(); render(); } });
  }));
}

function openZones(keeperRead = false) {
  const p = me()!;
  const goal = $("goal");
  const tecnica = plan.tech && getTechnique(plan.tech)?.base === "chute" ? plan.tech : null;
  goal.replaceChildren();
  $("zonesCap").textContent = keeperRead ? "Escolha onde vai esperar o chute" : "Escolha o canto (chance sem contar a leitura do goleiro)";
  // zonas do ponto de vista de quem chuta: alto (0,1,2) em cima, baixo (3,4,5) embaixo
  for (const z of [0, 1, 2, 3, 4, 5] as Zone[]) {
    const b = document.createElement("button");
    b.textContent = keeperRead ? ["↖", "↑", "↗", "↙", "↓", "↘"][z] : pct(chance((m, eu) => shotChance(m, eu, z), tecnica));
    b.onclick = () => {
      if (keeperRead) return setAction({ kind: "ler", zone: z });
      if (plan.tech && getTechnique(plan.tech)?.base === "chute") return setAction({ kind: "tecnica", tech: plan.tech, zone: z });
      setAction({ kind: "chute", zone: z });
    };
    goal.appendChild(b);
  }
  $("menu").className = "menu panel";
  $("zones").className = "panel show";
  drawCoach();
}

recolhivel("jogada", "jogadaBtn");
recolhivel("efeitos", "efeitosBtn");
recolhivel("me", "meBtn", "aberto");
$("zonesBack").addEventListener("click", backToPlan);

// ---------- clique no campo ----------

function onFieldClick(playerId: string | null, cell: Cell | null) {
  if (!myTurn() || !s) return;
  const p = me()!;
  const o = atPlan(() => actionOptions(s!, p.id));
  switch (plan.step) {
    case "pass":
      if (playerId && o.pass.includes(playerId)) setAction({ kind: "passe", style: plan.passStyle ?? "rasteiro", target: playerId });
      return;
    case "repor":
      if (playerId && o.pass.includes(playerId)) setAction({ kind: "repor", target: playerId });
      return;
    case "passCell":
      if (cell && isFree(s, cell, getMode(s.setup.mode))) setAction({ kind: "passe", style: "espaco", cell });
      return;
    case "cross":
      if (cell && inArea(cell, p.team === "A" ? "B" : "A", getMode(s.setup.mode))) {
        if (plan.tech && getTechnique(plan.tech)?.base === "cruzamento") setAction({ kind: "tecnica", tech: plan.tech, cell });
        else setAction({ kind: "cruzamento", style: "alto", cell });
      }
      return;
    case "dribble":
      if (playerId && o.dribble.some((d) => d.target === playerId)) openDribbleTypes(playerId);
      return;
    case "mark":
      if (playerId && o.mark.includes(playerId)) setAction({ kind: "marcar", target: playerId });
      return;
    case "comandar":
      // só defensores do próprio time: outro alvo o motor descartaria e o turno se perderia
      if (playerId && s.players.some((x) => x.id === playerId && x.team === p.team && !x.keeper)) setAction({ kind: "comandar", target: playerId });
      return;
    case "techTarget": {
      const def = getTechnique(plan.tech!)!;
      const params = { target: playerId ?? undefined, cell: cell ?? undefined };
      if (def.target === "casa" && !cell) return;
      const problem = atPlan(() => techProblem(s!, p, plan.tech!, plan.techSlot ?? "acao", params));
      if (problem) { banner(problem, "bad", 900); return; }
      if (plan.techSlot === "apoio") { plan.support = { tech: plan.tech!, ...params }; plan.step = plan.action ? "ready" : "action"; render(); return; }
      setAction({ kind: "tecnica", tech: plan.tech!, ...params });
      return;
    }
    default:
      // mover: clicar numa casa verde (ou de novo na mesma para desfazer)
      if (cell && moveCells(s, p.id, plan.sprint).some((c) => eq(c, cell))) {
        setMove(plan.move && eq(plan.move, cell) ? null : cell);
      } else if (playerId === p.id) {
        plan.action = null;
        setMove(null);
      }
  }
}

// ---------- input no campo ----------

const canvas = stage.renderer.domElement;
let drag: { x: number; y: number; moved: boolean } | null = null;
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;
const spread = () => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

canvas.addEventListener("pointerdown", (e) => {
  stage.pararApresentacao();
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 2) {
    pinchDist = spread();
    if (drag) drag.moved = true;
  } else drag = { x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener("pointermove", (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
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
  }
});
const forget = (e: PointerEvent) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
};
canvas.addEventListener("pointercancel", (e) => { forget(e); drag = null; });
canvas.addEventListener("pointerup", (e) => {
  forget(e);
  if (pointers.size > 0) return;
  const wasDrag = drag?.moved;
  drag = null;
  if (wasDrag) return;
  const { playerId, cell } = stage.pick(e.clientX, e.clientY);
  onFieldClick(playerId, cell);
});
canvas.addEventListener("wheel", (e) => { stage.zoom = Math.min(2.2, Math.max(0.45, stage.zoom * (1 + e.deltaY * 0.001))); }, { passive: true });
function recenter() {
  stage.yawOffset = 0;
  stage.pitch = 0.62;
  stage.zoom = 1;
}
// No celular o "click" sai depois do pointerup: se o toque no campo abriu um menu embaixo do dedo, esse click
// escolheria sozinho a opção que apareceu ali. Clique que começou no campo não vale para botão (detail 0 = teclado).
let comecouNoCampo = false;
document.addEventListener("pointerdown", (e) => { comecouNoCampo = e.target === canvas; }, true);
document.addEventListener("click", (e) => {
  if (!comecouNoCampo || e.target === canvas || e.detail === 0) return;
  e.preventDefault();
  e.stopPropagation();
}, true);
canvas.addEventListener("dblclick", recenter);
$("recenter").addEventListener("click", recenter);

// ---------- HUD ----------

let bannerTimer = 0;
function banner(text: string, tone: string, ms: number) {
  const b = $("banner");
  b.textContent = text;
  if (tone === "goal") b.insertAdjacentHTML("afterbegin", icon("bola", "ico big"));
  b.className = `hud panel show ${tone}`;
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => b.classList.remove("show"), ms);
}


function renderHud(msg: StateMsg) {
  const st = msg.match;
  const pv = msg.pen ?? null;
  const penOn = !!pv && !pv.finished;
  // apito final de verdade: a disputa de pênaltis corre com a partida já encerrada
  const over = st.finished && !penOn;
  // disputa avulsa: não houve partida, o placar é o dos pênaltis
  const placar = pv?.free ? pv.score : st.score;
  $("sa").textContent = String(placar.A);
  $("sb").textContent = String(placar.B);
  const m = getMode(st.setup.mode);
  // partida oficial: placar com as escolas e relógio de verdade
  evView = msg.ev ?? null;
  matchClock = msg.clock ?? null;
  $("ta").innerHTML = evView ? `<span class="dot" style="background:${evView.home.color}"></span>${evView.home.tag}` : `<span class="dot" style="background:var(--a)"></span>AZUL`;
  $("tb").innerHTML = evView ? `${evView.away.tag}<span class="dot" style="background:${evView.away.color}"></span>` : `VERMELHO<span class="dot" style="background:var(--b)"></span>`;
  document.body.classList.toggle("in-aula", !!msg.aula);
  const wasStoppage = stoppageNow;
  stoppageNow = !!st.stoppage && !st.finished;
  if (stoppageNow && !wasStoppage) banner("+ Acréscimos", "stoppage", 1600);
  $("clock").classList.toggle("acrescimo", stoppageNow);
  clockBase = msg.aula ? "Tutorial" : pv && !pv.live ? `${evView ? `${evView.label} · ` : ""}Pênaltis` : evView ? "" : `${st.setup.mode === "6v6" ? "5+G" : st.setup.mode} · ${st.half}º tempo · ${stoppageNow ? "Acréscimos" : `${Math.min(st.teamTurns.A, st.teamTurns.B)}/${st.setup.turnsPerHalf ?? m.turnsPerHalf}`}`;
  drawClock();
  stage.setPlacar({
    a: evView?.home.name ?? "Azul",
    b: evView?.away.name ?? "Vermelho",
    corA: evView?.home.color ?? TEAM_COLOR.A,
    corB: evView?.away.color ?? TEAM_COLOR.B,
    golsA: placar.A,
    golsB: placar.B,
    tempo: penOn ? (pv!.live ? "Pênalti!" : "Pênaltis") : st.finished ? "Fim de jogo" : matchClock?.golden ? "Gol de ouro" : matchClock?.single ? "Tempo único" : `${st.half}º tempo`,
  });
  $("afk").classList.toggle("show", !!msg.afk && !over);
  const actor = getPlayer(st, st.actor);
  const mine = pv ? !!pv.role && pv.chose === null : actor.id === you;
  $("turn").classList.toggle("mine", mine);
  $("turnText").textContent = msg.aula?.cleared ? "Boa jogada!" : pv ? penTurn(st, pv, you) : st.finished ? "Fim de jogo" : mine ? "Sua vez!" : `Vez de ${actor.name}${actor.human ? "" : " (bot)"}`;
  // fila: quem age depois (se nada mudar em campo); ★ = turno de foco (portador ou o mais perto da bola)
  const fila = $("fila");
  fila.classList.toggle("pens", !!pv && !pv.live);
  if (pv?.live) { delete fila.dataset.k; fila.replaceChildren(); }
  else if (pv) { delete fila.dataset.k; renderPenDots(fila, pv); }
  else if (st.finished || msg.aula) fila.replaceChildren();
  else {
    const prox = upcomingActors(st, 4);
    const chave = prox.map((x) => x.id).join(",");
    // pisca quando a ordem muda de verdade (ex.: a bola trocou de time), não no avanço normal da fila
    const antes = fila.dataset.k?.split(",") ?? [];
    if (antes.length && fila.dataset.k !== chave && antes[1] !== prox[0]?.id) {
      fila.classList.remove("muda");
      void fila.offsetWidth;
      fila.classList.add("muda");
    }
    fila.dataset.k = chave;
    fila.title = "Ordem prevista de quem joga depois. ★ = turno de foco (quem está com a bola, ou o mais perto dela). Muda se a bola trocar de time.";
    fila.innerHTML =
      "Depois: " +
      prox
        .map(({ id, focus }, i) => {
          const q = getPlayer(st, id);
          const nome = q.id === you ? "Você" : q.name.split(" ")[0];
          return `<span class="f">${i ? " › " : ""}<span class="t${q.team}${q.id === you ? " eu" : ""}">${focus ? "★" : ""}${nome}</span></span>`;
        })
        .join("");
  }
  $("feed").replaceChildren(...msg.feed.map((t) => Object.assign(document.createElement("div"), { textContent: t })));

  const p = you ? getPlayer(st, you) : null;
  const acabou = renderEfeitos(st.finished ? null : p, mine);
  if (acabou.length) banner(`Acabou: ${acabou.join(" e ")}`, "info", 1300);
  $("me").classList.toggle("show", !!p);
  if (p) {
    const lin = p.lineages[0] ? getLineage(p.lineages[0]) : null;
    $("meName").textContent = p.name;
    $("meLin").innerHTML = lin ? `${icon(rarityIcon(lin.rarity), "ico xs")}${lin.name} · ${RARITY_LABEL[lin.rarity]}` : "";
    const foto = $("meFoto");
    if (foto.dataset.lin !== (lin?.id ?? "")) {
      foto.dataset.lin = lin?.id ?? "";
      foto.style.backgroundImage = lin ? `url(/cutins/rosto/${lin.id}.webp)` : "";
    }
    renderFolego();
    $("fluxoN").textContent = p.fluxo >= FLOW.max ? "Cheio: pode usar" : `${Math.round(p.fluxo)}/${FLOW.max}`;
    ($("fluxo").firstElementChild as HTMLElement).style.width = `${p.fluxo}%`;
    $("fluxo").classList.toggle("full", p.fluxo >= FLOW.max);
  }

  const end = $("end");
  if (over) {
    if (!end.classList.contains("show")) {
      const w = st.winner;
      const myTeam = p?.team ?? null;
      const won = !!myTeam && w === myTeam;
      const ev = msg.ev;
      const pens = pv?.score ?? ev?.pens ?? null;
      // mata-mata empatado: quem vence nos pênaltis
      const pw = pens ? (pens.A > pens.B ? "A" : "B") : null;
      const winner = w === "draw" && pw ? pw : w;
      const wonEv = !!myTeam && winner === myTeam;
      const side = (t: "A" | "B") => (ev ? (t === "A" ? ev.home.name : ev.away.name) : t === "A" ? "Azul" : "Vermelho");
      $("endText").innerHTML = `${wonEv ? icon("trofeu-regional", "ico big") : ""}${winner === "draw" ? "Empate" : wonEv ? "Vitória!" : `${side(winner as "A")} venceu`} · ${pv?.free ? `${pv.score.A} x ${pv.score.B} nos pênaltis` : `${st.score.A} x ${st.score.B}${pens ? ` (${pens.A}×${pens.B} pên.)` : ""}`}`;
      // a final contra o Sub-20 termina com uma cena: a do êxtase ou a da derrota (trocou a arte? suba o v=, o cache dura um mês)
      const cena = ev?.away.id === "sub20" ? (winner === "A" ? "vitoria" : "derrota") : null;
      end.classList.toggle("cena", !!cena);
      end.classList.toggle("vitoria", cena === "vitoria");
      end.classList.toggle("derrota", cena === "derrota");
      $("endArt").style.backgroundImage = cena ? `url(/arte/cena-bl-${cena}.webp?v=2)` : "";
      if (cena) $("endText").textContent = `${cena === "vitoria" ? "O Japão mudou" : "Faltou ego"} · ${st.score.A} x ${st.score.B}${pens ? ` (${pens.A}×${pens.B} pên.)` : ""}`;
      const cfg = msg.cfg;
      $("endMode").textContent = ev ? `${ev.label} · ${ev.home.name} × ${ev.away.name}` : cfg ? `${cfg.campo ? `${CAMPO_INFO[cfg.campo].nome} · ` : ""}${cfg.pens ? "Pênaltis" : cfg.mode} · ${cfg.kind === "bots" ? `bots ${DIFFICULTY_LABEL[cfg.difficulty]}` : "entre jogadores"}` : "";
      ($("endAgain") as HTMLButtonElement).style.display = ev ? "none" : "";
      $("endLobby").textContent = ev ? "Voltar ao saguão" : "Saguão";
      $("endStats").innerHTML = p && !pv?.free
        ? [
            [ACTION_ICON.chute, `${p.stats.goals} gol(s)`],
            [ACTION_ICON.passe, `${p.stats.assists} assistência(s)`],
            [ACTION_ICON.passe, `${p.stats.passesOk}/${p.stats.passes} passes`],
            [ACTION_ICON.drible, `${p.stats.dribblesOk} dribles`],
            [ACTION_ICON.desarme, `${p.stats.tacklesOk} desarmes`],
            ...(p.keeper ? [[ACTION_ICON.ler, `${p.stats.saves} defesas`]] : []),
          ].map(([ic, tx]) => `<span>${icon(ic, "ico sm")}${tx}</span>`).join("")
        : "";
      lastProgress = msg.progress ?? null;
      if (pv?.free) $("rewards").innerHTML = `<div class="note">Disputa avulsa: sem recompensa.</div>`;
      else renderRewards($("rewards"), msg.progress, sendMsg);
    }
    end.classList.add("show");
  } else end.classList.remove("show");
}

let lastProgress: MatchProgress | null = null;
let evView: EvView | null = null;
let matchClock: Clock | null = null;
let clockBase = "";
let stoppageNow = false;

function mmss(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
/** Relógio do topo: turnos (partida comum) ou tempo de jogo (partida oficial, 2 × 10 min). */
function drawClock() {
  const el = $("clock");
  if (!matchClock || !evView || (pen && !pen.live)) { el.textContent = clockBase; el.classList.remove("live"); return; }
  const now = Date.now() + clockSkew;
  el.classList.add("live");
  el.textContent = matchClock.intervalUntil > now ? `Intervalo · volta em ${mmss(matchClock.intervalUntil - now)}` : `${evView.label} · ${matchClock.golden ? "Gol de ouro" : matchClock.single ? "Tempo único" : `${matchClock.half}º tempo`} · ${stoppageNow ? "Acréscimos" : mmss(matchClock.endsAt - now)}`;
}
setInterval(drawClock, 500);
$("afkBack").addEventListener("click", () => { sendMsg({ type: "afk_back" }); $("afk").classList.remove("show"); });

setInterval(() => {
  const bar = $("timer").firstElementChild as HTMLElement;
  if (!s || !deadline || (s.finished && !pen)) { bar.style.width = "0"; return; }
  const left = deadline - (Date.now() + clockSkew);
  bar.style.width = `${Math.max(0, Math.min(1, left / (pen ? PENALTY_TURN_MS : HUMAN_TURN_MS))) * 100}%`;
  $("timer").classList.toggle("pouco", left < 6000);
}, 200);

$("endAgain").addEventListener("click", () => { if (lastCfg) sendMsg({ type: "start", cfg: lastCfg }); });
$("endLobby").addEventListener("click", () => sendMsg({ type: "lobby" }));

function sendMsg(m: Record<string, unknown>) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
}
let lastCfg: MatchCfg | null = null;

// ---------- animar eventos ----------

async function playEvent(e: MatchEvent) {
  switch (e.t) {
    case "move":
      stage.focusOn(e.id);
      return stage.moveToken(e.id, e.path, e.withBall, MOVE_STEP_MS);
    case "ball":
      return stage.flyBall(e.to, e.arc, ballMs(e));
    case "give":
      stage.giveBall(e.id, e.pos);
      return;
    case "roll":
      await playRoll(e.roll, names());
      return pushRoll(e.roll, names(), you);
    case "status":
      if (e.status === "caido" && e.on) return stage.fall(e.id);
      if (e.status === "batido" && e.on) { stage.popTag(e.id, "Batido!", "#ffb86b"); return wait(350); }
      return;
    case "text":
      banner(e.text, e.tone, e.tone === "goal" ? 2100 : 760);
      return wait(e.tone === "goal" ? 2200 : 800);
    case "tech": {
      const def = getTechnique(e.tech);
      const p = s ? s.players.find((x) => x.id === e.id) : null;
      return playCutin({ lineage: def?.lineage ?? null, tech: def?.name ?? e.tech, player: p?.name ?? "", color: TEAM_COLOR[p?.team ?? "A"], awakening: e.awakening });
    }
    case "penalti":
      $("turnText").textContent = `${names()[e.shooter] ?? ""} na bola`;
      return stage.penalti(e);
    case "goal":
      stage.burst(e.team);
      stage.shake();
      // a rede balança primeiro; depois a câmera vai para quem marcou, se tiver comemoração
      await wait(300);
      stage.celebrate(e.scorer);
      return;
    case "halftime":
      banner("Intervalo", "info", 1100);
      return wait(1200);
    case "reset":
      return wait(650);
    case "end":
      return wait(600);
  }
}

async function applyState(msg: StateMsg) {
  if (msg.events?.length && s) {
    animating = true;
    stage.pararApresentacao();
    render();
    const actorId = msg.actor;
    stage.setActive(actorId, actorId === you);
    if (pen) stage.focusPenalti(actorId);
    else stage.focusOn(actorId, true);
    await wait(250);
    for (const e of msg.events) await playEvent(e);
    animating = false;
  }
  if (s && s.setup.seed !== msg.match.setup.seed) {
    stage.resetTokens();
    clearRolls();
  }
  // partida nova no apito inicial: animações de entrada de quem tem uma equipada
  const kickoff = (!s || s.setup.seed !== msg.match.setup.seed) && msg.match.turn <= 1 && !msg.match.finished;
  s = msg.match;
  aula = msg.aula ?? null;
  aulaWrong = false;
  const antes = !!pen;
  pen = msg.pen ?? null;
  if (!!pen !== antes) stage.camPenalti(!!pen);
  if (pen && !antes && !pen.live && !pen.finished) banner("Pênaltis!", "info", 1400);
  you = msg.you;
  deadline = msg.deadline;
  if (msg.cfg) lastCfg = msg.cfg;
  if (you || msg.ev) hideLobby();
  stage.setMode(getMode(s.setup.mode), msg.cfg?.campo);
  stage.setViewTeam(pen?.live ? pen.team : you && !pen ? getPlayer(s, you).team : "A");
  stage.sync(s, you);
  void preloadCutins(s.players.flatMap((p) => p.lineages));
  if (kickoff) stage.playEntrances(you, s.actor);
  renderHud(msg);
  await stage.settle(s, msg.events ? 450 : 0);
  const mine = s.actor === you && (!s.finished || !!pen) && !aula?.cleared;
  stage.setActive((s.finished && (!pen || pen.finished)) || aula?.cleared ? null : s.actor, mine);
  if (pen) stage.focusPenalti(s.actor);
  else stage.focusOn(s.actor, mine);
  plan = freshPlan();
  if (mine) plan.step = "action";
  render();
}

let chain: Promise<void> = Promise.resolve();
function onState(msg: StateMsg) {
  clockSkew = msg.now - Date.now();
  chain = chain.then(() => applyState(msg)).catch((e) => console.error(e));
}

// ---------- saguão e treino ----------

let drillChain: Promise<void> = Promise.resolve();
let demoStarted = false;

function onLobby(msg: LobbyMsg) {
  aula = null;
  document.body.classList.remove("in-aula");
  hideCoach();
  pulse(null);
  // sem partida na sala: o saguão aparece por cima do campo
  if (msg.phase === "lobby") {
    $("end").classList.remove("show");
    $("plan").classList.remove("show");
    $("me").classList.remove("show");
    if (s) { stage.resetTokens(); if (pen) stage.camPenalti(false); s = null; you = null; pen = null; closeMenus(); renderEfeitos(null, false); renderJogada(); }
  }
  if ($("drill").classList.contains("show") || $("pega").classList.contains("show")) return;
  renderLobby(msg, sendMsg);
  // atalho de teste: ?ev=<id da partida> entra direto no vestiário da partida oficial
  if (qs.get("ev") && !demoStarted) {
    demoStarted = true;
    sendMsg({ type: "ev_join", matchId: Number(qs.get("ev")) });
  }
  if (qs.get("demo") === "drill" && !demoStarted) {
    demoStarted = true;
    sendMsg({ type: "drill_start", drill: qs.get("drill") ?? "finalizacao", level: 1 });
  }
}

/** Vestiário da partida oficial: limpa a partida anterior e mostra as escalações até o apito. */
function onEvRoom(msg: EvRoomMsg) {
  $("end").classList.remove("show");
  $("plan").classList.remove("show");
  $("me").classList.remove("show");
  if (s) { stage.resetTokens(); if (pen) stage.camPenalti(false); s = null; you = null; pen = null; closeMenus(); renderEfeitos(null, false); renderJogada(); }
  renderEvRoom(msg, sendMsg);
}

function onDrill(msg: DrillMsg) {
  drillChain = drillChain.then(async () => {
    const who = msg.roll?.who ?? "";
    await renderDrill(msg, sendMsg, { [who]: who });
    // demonstração: joga sozinho até o fim
    if (qs.get("demo") === "drill" && !msg.view.finished) sendMsg({ type: "drill", option: msg.view.attempt % 3 });
  });
}

addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("drill").classList.contains("show")) { hideDrill(); sendMsg({ type: "drill_exit" }); }
});

// ---------- telas de demonstração (para capturas de tela no navegador) ----------

async function demo(kind: string) {
  if (!s) return;
  const p = s.players.find((x) => x.id === you && x.lineages.length) ?? s.players.find((x) => x.lineages.length) ?? s.players[0];
  if (kind === "dice") {
    for (;;) {
      await playRoll({ who: p.id, label: "Chute", attr: 9, die: { natural: 17, face: 17, crit: false, fumble: false, adv: 1 }, mods: [{ source: "situacao", value: 1, label: "Apoio" }, { source: "habilidade", value: 2, label: "Passiva" }], total: 29, vs: { who: "BG", label: "Goleiro", die: { natural: 8, face: 8, crit: false, fumble: false, adv: 0 }, total: 22 }, success: true, chance: 0.62 }, names());
    }
  }
  if (kind === "cutin") {
    const t = p.lineages[0] ? getLineage(p.lineages[0])?.techniques[0] : null;
    for (;;) await playCutin({ lineage: p.lineages[0] ?? null, tech: t?.name ?? "Técnica", player: p.name, color: TEAM_COLOR[p.team], awakening: qs.get("aw") === "1", static: true });
  }
  if (kind === "end") {
    // só visual: mostra a tela final com o estado atual marcado como encerrado
    const fake = { ...s, finished: true, winner: "A" as const, score: { A: 3, B: 1 } };
    const r = Math.random;
    const progress: MatchProgress = {
      xp: 123, raw: 123, lineage: "Isagi", missions: ["Campo"], level: 3, levelsUp: 1, xpInto: 43, xpNeed: 280, coins: 135, focus: true, streak: 3, streakMult: 2,
      drops: [
        { kind: "item", item: rollItem(r, "chuteira", "epica") },
        { kind: "material", material: "travas", qty: 3, rarity: "rara" },
        { kind: "item", item: rollItem(r, "faixa", "lendaria") },
        { kind: "material", material: "essencia_rara", qty: 1, rarity: "rara" },
      ],
      cards: 3,
      picked: null,
    };
    renderHud({ type: "state", seq: 0, match: fake, you, events: null, actor: null, feed: [], deadline: 0, now: Date.now(), cfg: { mode: s.setup.mode, kind: "bots", difficulty: "dificil" }, progress });
  }
  if (kind === "zones" && myTurn()) openZones();
  if (kind === "menu" && myTurn()) openTechMenu("acao");
}

// ---------- conexão ----------

function connect(join: Record<string, unknown>) {
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  // atalho de teste: ?mode=5v5[&kind=jogadores][&diff=dificil][&campo=copa][&pens=1] já começa a partida
  const start = qs.get("mode") ? { mode: qs.get("mode"), kind: qs.get("kind") ?? "bots", difficulty: qs.get("diff") ?? "normal", campo: qs.get("campo") ?? undefined, pens: qs.get("pens") === "1" } : undefined;
  ws.addEventListener("open", () => ws!.send(JSON.stringify({ type: "join", start, aula: qs.get("aula") === "1", lin: qs.get("lin") ?? undefined, pos: qs.get("pos") ?? undefined, ...join })));
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "state") {
      statusEl.classList.add("hide");
      const first = !s;
      onState(msg);
      if (first && qs.get("demo")) chain = chain.then(() => { void demo(qs.get("demo")!); });
    } else if (msg.type === "lobby") {
      statusEl.classList.add("hide");
      // saindo do tutorial no meio de um lance: espera a animação terminar
      if (aula) chain = chain.then(() => onLobby(msg as LobbyMsg));
      else onLobby(msg as LobbyMsg);
    } else if (msg.type === "aula_hint") {
      aulaWrong = true;
      render();
    } else if (msg.type === "evroom") {
      statusEl.classList.add("hide");
      onEvRoom(msg as EvRoomMsg);
    } else if (msg.type === "pega") {
      statusEl.classList.add("hide");
      renderPega(msg as PegaMsg, sendMsg);
    } else if (msg.type === "prova") {
      statusEl.classList.add("hide");
      drillChain = drillChain.then(() => renderProva(msg as ProvaMsg, sendMsg));
    } else if (msg.type === "drill") {
      statusEl.classList.add("hide");
      onDrill(msg as DrillMsg);
    } else if (msg.type === "picked") {
      if (lastProgress) {
        lastProgress.picked = { index: msg.index, cards: msg.cards };
        lastProgress.cards = 0;
        renderPick(lastProgress, sendMsg);
      }
    } else if (msg.type === "error") {
      banner(msg.text, "bad", 1600);
    } else if (msg.type === "noFicha") {
      blocked = String(msg.text);
    }
  });
  let blocked = "";
  ws.addEventListener("close", () => {
    statusEl.textContent = blocked || "Desconectado. Feche e abra a atividade de novo.";
    statusEl.classList.remove("hide");
  });
}

async function main() {
  if (!qs.has("frame_id")) {
    if (qs.has("dev")) return connect({ dev: true, instanceId: qs.get("room") ?? "dev", name: qs.get("dev") || "Dev" });
    statusEl.textContent = "Abra pelo Discord (App Launcher ou comando Launch).";
    return;
  }
  const sdk = new DiscordSDK(__DISCORD_CLIENT_ID__);
  await sdk.ready();
  statusEl.textContent = "Autorizando…";
  const { code } = await sdk.commands.authorize({ client_id: __DISCORD_CLIENT_ID__, response_type: "code", state: "", prompt: "none", scope: ["identify"] });
  const res = await fetch("/api/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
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

export type { ModeId };
