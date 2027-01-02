// Portal do EGO: início, jogador, habilidades (árvore e montagem), linhagens, traços e Flow, mochila, missões, passe,
// loja de Ego Shards e guias. Cada seção é uma sala do centro de treinamento (fundos em public/arte).
// Toda mudança vai para /api/site/action e o servidor valida de novo; aqui só mostra.

import {
  AREA_LABEL,
  ATTR_LABEL,
  FLOWS,
  FLOW_ROLL10_COST,
  FLOW_ROLL_COST,
  FLOW_TRIGGER_LABEL,
  FLOW_UNLOCK_LEVEL,
  MAX_TRAIT_SLOTS,
  STAMINA,
  traitSlotCost,
  TRAIT_REROLL_COST,
  flowBuffText,
  getFlow,
  getTrait,
  traitsOf,
  staminaMax,
  staminaRegen,
  starterFlows,
  traitStamina,
  type FlowDef,
  type Rarity,
  MATERIAL_INFO,
  MATERIAL_LABEL,
  MAX_PLUS,
  AREA_HOW,
  AREAS,
  FUSE_COST,
  MAX_RESONANCE,
  POLISH_STEP,
  RESONANCE_MASTERY_STEP,
  canPolish,
  canUseCrystal,
  fuseInto,
  gearSummary,
  itemChanges,
  masteryFrame,
  nextMasteryReward,
  polishCost,
  polishHint,
  upgradeHint,
  SLOTS,
  UNIQUE_INFO,
  allLineages,
  buyProblem,
  dismantleYield,
  getLineage,
  getTechnique,
  itemName,
  itemStats,
  reforgeCost,
  statLabel,
  upgradeChance,
  upgradeCost,
  usableTechs,
  type AttrKey,
  type Effect,
  type GearSlot,
  type Item,
  type LineageDef,
  type MaterialId,
  type TechDef,
  type TechLevel,
  type TreeNode,
  SHARD_FAQ,
  SHARD_SOURCES,
  getCosmetic,
  type ShardSourceId,
} from "@ego/content";
import { MATERIAL_ICON, RARITY_LABEL, icon, iconUrl, slotIcon } from "../icons";
import { ATTR_ICON, flowArte, glyph } from "./glyphs";
import { bindGuides, guidesTab, isGuideHash, setGuideRoute } from "./guides";
import { abrirRecorte, type Recorte } from "./recorte";
import { contar, faiscas, festa } from "./festa";
import { irNivel, ligarTrilha, passTab, premio, rolarTrilha } from "./passe";
import { missoesTela, poseDe, type MissionPeriodView } from "./missoes";
import { molduraArte, molduraClasse, molduraCores } from "./moldura";
import { bindTryOn, hideTryOn } from "./tryon";
import { ligarVitrine } from "./vitrine";
import { cartazes, collectionSection, flipAll, flipCard, hiddenCount, left, lojaHero, packModal, packsSection, passBuyModal, resetModal, weeklyBuyModal, weeklyTab, type Compra, type PassView, type StorePremium, type WeeklyView } from "./store";

type Char = {
  discordId: string;
  name: string;
  position: "linha" | "goleiro";
  level: number;
  xp: number;
  attrs: Record<AttrKey, number>;
  freePoints: number;
  lineages: string[];
  techs: Record<string, number>;
  loadout: string[];
  coins: number;
  area: keyof typeof AREA_LABEL;
  streak: number;
  equipped: Partial<Record<GearSlot, string>>;
  materials: Partial<Record<MaterialId, number>>;
  autoAttrs: boolean;
  autoTree: boolean;
  tree: string[];
  owned: Record<string, number>;
  traits: string[];
  traitSlots: number;
  traitPending: { choices: string[]; slot?: number } | null;
  /** Giros grátis guardados (códigos de resgate). */
  freeRolls: { linhagem: number; flow: number; traco: number };
  flows: { owned: Record<string, number>; equipped: string | null };
  testMode?: boolean;
};
type State = {
  user: string;
  /** Carimbo do servidor: quando muda, a página busca o estado de novo. */
  v?: string;
  char: Char | null;
  caps: Record<AttrKey, number>;
  attrPoints: number;
  respecCost: number;
  xpNeed: number;
  techPoints: { total: number; free: number };
  treeResetCost: number;
  slots: { lineages: number; actives: number; awakening: boolean };
  items: Item[];
  /** Equipamento + talentos somados, como entram em campo (falta = servidor antigo). */
  fx?: { folegoRegen: number; sprintCusto: number };
  matches: { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
  shards: { balance: number; history: { delta: number; balance: number; reason: string; createdAt: number }[] };
  ficha: { id: number; age: number; sex: string; appearance: { character: string; work: string }; hasImage: boolean; /** Recorte da foto e versão dela (falta = servidor antigo). */ foto?: { pos: Recorte | null; v: number } } | null;
  progression: Progression | null;
  /** Quando as missões renovam (falta = servidor antigo). */
  resets?: { daily: number; weekly: number };
  /** Loja de Ego Shards (falta = servidor antigo). */
  premium: Premium;
  /** Passe de Batalha (o mesmo do /passe). */
  pass: PassView;
  /** Loja semanal da conta. */
  weekly: WeeklyView;
  /** Há avatar do Discord guardado (foto de reserva). */
  avatar?: boolean;
  /** Versão da API do site (falta = servidor antigo rodando). */
  api?: number;
};
type Premium = StorePremium & {
  history: { delta: number; balance: number; reason: string; createdAt: number }[];
  sources: { id: ShardSourceId; active: boolean; amount?: number }[];
};
type Progression = {
  attrs: { spent: number; byAttr: Record<AttrKey, { spent: number; trained: number; stored: number; effective: number; cap: number }> };
  missions: { daily: MissionPeriodView; weekly: MissionPeriodView };
  mastery: { lineage: string; level: number; into: number; need: number }[];
  rpGoal: { day: string; xp: number; messages: number; goal: number; completed: boolean };
};

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const RVAR = (r: string) => `--rar: var(--${r})`;

let S: State | null = null;
type Tab = "inicio" | "perfil" | "missoes" | "passe" | "arvore" | "montagem" | "linhagens" | "tracos" | "flow" | "mochila" | "shards" | "guias";
const initialHash = location.hash.slice(1);
const abaDoHash = (h: string): Tab | null => (h === "pacotes" || h === "loja-semanal" ? "shards" : isGuideHash(h) ? "guias" : ABAS.includes(h as Tab) ? (h as Tab) : null);
let tab: Tab = "inicio";
/** Exercício "ver a árvore" do /tutorial já enviado nesta visita. */
let tutorialArvoreSent = false;
/** Sub-aba da loja: visão geral (pacotes, coleção) ou a loja semanal. */
let shardSub: "geral" | "semanal" = initialHash === "loja-semanal" ? "semanal" : "geral";
/** Resultado do giro de Flow para revelar. */
let reveal: { title: string; cards: { name: string; sub: string; rarity: Rarity; icone: string; dup?: boolean }[] } | null = null;
let photoFailed = false;
let treeLin: string | null = null;
let selNode: string | null = null;
let selItem: string | null = null;
let selSlot: GearSlot | null = null;
let selLin: string | null = null;
let selTraco: string | null = null;
/** Traço com o regiro pago esperando confirmação (substitui o traço atual). */
let regiroAsk: string | null = null;
/** Último traço no palco: só anima a entrada quando muda. */
let tracoMostrado: string | null | undefined;
let selFlow: string | null = null;
let flowMostrado: string | null | undefined;
/** Nó comprado agora (anima uma vez). */
let novoNo: string | null = null;
let reforjaAberta = false;
/** Filtro por atributo em Traços e Flow. */
let foco: AttrKey | "todos" = "todos";
let draft: string[] | null = null;
let confirmDismantle = false;
/** Desmonte em massa: painel aberto, peças marcadas e o segundo toque de confirmação. */
let massaAberta = false;
const massa = new Set<string>();
let massaConfirma = false;
/** Pedido em andamento (trava o botão: clique duplo não manda duas compras). */
let busy = false;
/** Confirmações abertas: compra do premium, oferta da loja semanal, reset da rotação, pacote. */
let passAsk = false;
let wkAsk: string | null = null;
let wkReset: { rotationId: number; accounts: number } | null = null;
let packAsk: string | null = null;
let attrStep = 1;

// ---------- servidor ----------

/** Campos novos podem faltar se o servidor ainda roda uma versão antiga: completa com o padrão. */
function normalize(st: State): State {
  st.shards ??= { balance: 0, history: [] };
  st.premium ??= { balance: st.shards.balance, history: st.shards.history, collection: [], equipped: {}, packs: [], firstPurchase: { enabled: false, percent: 0, used: false }, sources: [], payments: { enabled: false, methods: [] }, orders: [] };
  st.premium.collection ??= [];
  st.pass ??= { season: null, next: null, level: 1, xp: 0, into: 0, need: 0, max: false, premium: false, premiumAt: null, canBuy: false, levels: [], claimable: { free: 0, premium: 0 }, premiumUnlockNow: 0, balance: st.premium.balance, hasChar: !!st.char };
  st.weekly ??= { enabled: false, visible: false, dev: false, rotation: null, schedule: "", offers: [], emptyReason: null };
  st.ficha ??= null;
  st.progression ??= null;
  st.matches ??= [];
  st.items ??= [];
  if (st.char) {
    st.char.traits ??= [];
    st.char.traitSlots ??= 1;
    st.char.traitPending ??= null;
    st.char.freeRolls ??= { linhagem: 0, flow: 0, traco: 0 };
    st.char.flows ??= { owned: {}, equipped: null };
  }
  return st;
}

function fatal(msg: string) {
  aviso(`${icon("area-trancada", "ico xl")}<h1>Não deu para abrir o portal</h1><p>${esc(msg)}</p><button class="btn primary" onclick="location.reload()">Tentar de novo</button>`);
}

async function load() {
  try {
    const r = await fetch("/api/site/state", { cache: "no-store" });
    // os guias são públicos: sem login, abre direto neles
    if (r.status === 401) return tab === "guias" ? anonGuides() : loginScreen();
    if (!r.ok) return fatal(`O servidor respondeu com erro (${r.status}).`);
    S = normalize((await r.json()) as State);
    render();
  } catch (e) {
    console.error(e);
    fatal("Erro ao carregar seus dados. Recarregue a página; se continuar, reinicie o servidor da Activity.");
  }
}

/** Ações esperando resposta: a barra no topo mostra que o clique chegou, e o mesmo pedido não vai duas vezes. */
const enviando = new Set<string>();

async function act(body: Record<string, unknown>, okMsg?: string): Promise<any> {
  const pedido = JSON.stringify(body);
  // distribuir pontos é clicar várias vezes seguidas: cada toque vale
  if (enviando.has(pedido) && body.type !== "spend") return;
  enviando.add(pedido);
  document.body.classList.add("enviando");
  let r: Response, j: any;
  try {
    r = await fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: pedido });
    if (r.status === 401) return loginScreen();
    j = await r.json();
  } catch (e) {
    console.error(e);
    return toast("Erro de conexão. Confira se a ação entrou antes de tentar de novo.", "bad");
  } finally {
    enviando.delete(pedido);
    if (!enviando.size) document.body.classList.remove("enviando");
  }
  const antes = body.item ? S?.items.find((i) => i.id === body.item) : undefined;
  if (j.ok) {
    showReveal(body.type as string, j);
    const fx = FESTA[body.type as string];
    if (fx && !(body.type === "upgrade" && !j.success)) festa(...fx);
  }
  if (j.state) S = normalize(j.state);
  // linhagem ou árvore mudou: a escolha ainda não salva fica só com o que continua liberado
  if (draft && S?.char) { const pode = usableTechs(S.char); draft = draft.filter((id) => pode.includes(id)); }
  if (!j.ok) toast(j.error ?? "Não deu", "bad");
  else if ((body.type === "upgrade" && j.success) || body.type === "polish") {
    const depois = S?.items.find((i) => i.id === body.item);
    const mudou = antes && depois ? itemChanges(antes, depois) : [];
    toast(`${body.type === "polish" ? `Qualidade em ${depois?.quality}%` : `Aprimorado para +${depois?.plus}`}: ${mudou.join(", ") || "nenhum número mudou ainda"}`, "good");
  } else if (body.type === "upgrade") toast(`Não deu desta vez (${Math.round((j.chance ?? 0) * 100)}%). A próxima chance é maior.`, "bad");
  else if (okMsg) toast(okMsg, "good");
  render();
  return j;
}

/** O que comemora, e com quanta força (estilhaços e ícones que voam). */
const FESTA: Record<string, [number, string[]?]> = {
  spend: [8], buy: [22, ["despertar"]], equip: [12], upgrade: [26, ["xp"]], polish: [22, ["despertar"]], fuse: [18, ["despertar"]], lineage: [18], loadout: [14], flowStarter: [26, ["fluxo"]], flowRoll: [30, ["fluxo"]], traitReroll: [26, ["despertar"]], traitBuySlot: [26, ["moeda-premium"]],
  passClaim: [26, ["presente"]], passClaimAll: [44, ["moeda-jogo", "moeda-premium", "xp"]], passBuy: [54, ["premium"]], weeklyBuy: [34, ["moeda-premium"]],
};

/** Monta a revelação do giro de Flow a partir do resultado do servidor. */
function showReveal(type: string, j: any) {
  if (type === "flowRoll" && j.results)
    reveal = { title: j.results.length > 1 ? "Seus novos Flows" : "Seu novo Flow", cards: j.results.map((x: { id: string; duplicate: boolean }) => { const f = getFlow(x.id)!; return { name: f.name, sub: `${RARITY_LABEL[f.rarity]}, ${ATTR_LABEL[f.attr]}`, rarity: f.rarity, icone: `flow-${f.id}`, dup: x.duplicate }; }) };
}

let toastTimer = 0;
function toast(text: string, tone: "good" | "bad" = "good") {
  const t = $("#toast");
  t.textContent = text;
  t.className = `show ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.className = ""), 2200);
}

function loginScreen() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const err = new URLSearchParams(location.search).get("erro");
  aviso(`${icon("portal", "ico xl")}<h1>Entrar no portal</h1>
    ${err ? `<p class="erro">O link expirou ou já foi usado. Peça outro.</p>` : ""}
    <p>No Discord, use <b>/site</b> e toque em <b>Abrir o portal</b>. O link é só seu e vale por 10 minutos.</p>
    <a class="btn" href="#guias">Ver os guias sem entrar</a>
    ${local ? `<form id="dev" class="row"><input name="nome" placeholder="Nome de teste" aria-label="Nome de teste"><button class="btn">Entrar (teste local)</button></form>` : ""}`);
  const f = document.getElementById("dev") as HTMLFormElement | null;
  if (f) f.onsubmit = (e) => { e.preventDefault(); location.href = `/site/dev?nome=${encodeURIComponent(new FormData(f).get("nome") as string || "Dev")}`; };
}

/** Guias sem login: só a marca, os guias e Entrar. */
function anonGuides() {
  S = null;
  $("#nav").innerHTML = `<a class="marca" href="#guias">EGO PROJECT</a><div class="m1"><button aria-current="page"><b>Guias do jogo</b></button></div><div class="m2"><button data-anon="entrar">Entrar</button></div><div class="m-topo"><button onclick="location.hash='guias'">EGO PROJECT</button><button class="btn primary" data-anon="entrar">Entrar</button></div>`;
  setSala("guias");
  $("#app").innerHTML = guidesTab();
}

// ---------- textos de regra ----------

const TAG: Record<string, string> = { chute: "chute", cabecada: "cabeçada", passe: "passe", cruzamento: "cruzamento", drible: "drible", desarme: "desarme", interceptacao: "interceptação", bloqueio: "bloqueio", aereo: "disputa aérea", defesa_gk: "defesa do goleiro", protecao: "proteção", qualquer: "qualquer rolagem" };
const STATUS: Record<string, string> = { caido: "Caído", desequilibrado: "Desequilibrado", fora_posicao: "Fora de posição", marcado: "Marcado", humilhado: "Humilhado", embalado: "Embalado", em_fluxo: "Em Fluxo", protegendo: "Protegendo", batido: "Batido" };
const TARGET: Record<string, string> = { self: "em si", alvo: "no alvo", aliado: "num aliado", aliados_2: "nos aliados a até 2 casas", adversarios_2: "nos adversários a até 2 casas" };
const COND: Record<string, string> = { sem_bola: "sem a bola", com_bola: "com a bola", sem_aliado_2: "sem aliado a até 2 casas", na_area_adv: "na área adversária", zona_meio: "mirando no meio", zona_canto: "mirando no canto", chute_longe: "chutando de 5+ casas", passe_para_area: "em passe para a área", moveu_3: "depois de andar 3+ casas", entrou_area_livre: "ao entrar livre na área", recebeu_passe: "depois de receber passe", drible_seguido: "com drible seguido" };
const RULE: Record<string, string> = { distancia_chute: "distância do chute", canto: "penalidade de canto", zona_goleiro: "leitura do goleiro", bloqueio: "bloqueio", interceptacao: "interceptação", dc_passe: "dificuldade do passe", caido: "ficar Caído", pressao: "Pressão", meia_pressao: "metade da Pressão", marcado: "Marcado" };
const RANGE: Record<string, string> = { movimento: "movimento", movimento_reta: "movimento em linha reta", passe: "alcance de passe", reacao: "alcance de reação", goleiro_area: "saída da área do goleiro" };

function effectText(e: Effect): string {
  const cond = e.cond ? ` (${COND[e.cond] ?? e.cond})` : "";
  const sg = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  switch (e.k) {
    case "bonus": return `<b>${sg(e.value)}</b> em ${TAG[e.roll]}${cond}`;
    case "vantagem": return `<b>Vantagem</b> em ${TAG[e.roll]}${cond}`;
    case "desvantagemAlvo": return `Adversário rola com <b>desvantagem</b> em ${TAG[e.roll]}${cond}`;
    case "estado": return `Deixa <b>${STATUS[e.estado] ?? e.estado}</b> ${TARGET[e.alvo] ?? ""}${e.turnos ? ` por ${e.turnos} turno(s)` : ""}${cond}`;
    case "mover": return `${e.alvo === "self" ? "Anda" : "Aliado anda"} <b>${e.casas}</b> casa(s)${cond}`;
    case "ignorar": return `Ignora <b>${RULE[e.regra] ?? e.regra}</b>${cond}`;
    case "alcance": return `<b>${sg(e.valor)}</b> de ${RANGE[e.tipo] ?? e.tipo}${cond}`;
    case "recurso": return `<b>${sg(e.valor)}</b> de ${e.recurso === "folego" ? "fôlego" : "Fluxo"}${cond}`;
    case "rerrolar": return `Rerrola falha crítica em ${TAG[e.roll]} <b>${e.usos}×</b> por partida`;
    case "aura": return `Aliados a até ${e.raio} casas: <b>${sg(e.value)}</b> em ${TAG[e.roll]}`;
    case "aoSucesso": return `Ao acertar${e.roll ? ` ${TAG[e.roll]}` : ""}: ${e.efeitos.map(effectText).join("; ")}`;
    case "aoFalhar": return `Ao errar${e.roll ? ` ${TAG[e.roll]}` : ""}: ${e.efeitos.map(effectText).join("; ")}`;
    case "marcarCasa": return `Marca uma casa: terminar nela e receber passe dá <b>vantagem</b> no chute`;
    case "especial": return `Regra única: <b>${e.id.replace(/_/g, " ")}</b>`;
  }
}

const KIND: Record<string, string> = { acao: "Ação", apoio: "Apoio", reacao: "Reação armada", despertar: "Despertar" };

function techRules(t: TechDef, lvl?: TechLevel): string[] {
  const lines = [`Custa <b>${lvl?.cost ?? t.cost}</b> de fôlego, recarga de <b>${lvl?.cooldown ?? t.cooldown}</b> turnos`];
  if (t.base && t.base !== "nenhuma") lines.push(`Usa a jogada de <b>${t.base}</b>`);
  if (t.target && t.target !== "nenhum") lines.push(`Alvo: ${t.target}${t.range ? ` a até ${t.range} casas` : ""}`);
  if (t.trigger) lines.push(`Dispara sozinha: ${t.trigger.replace(/_/g, " ")}`);
  lines.push(...t.effects.map(effectText));
  return lines;
}

// ---------- moldura da página ----------

/** Menu: principal (grande, com uma linha do que se faz lá) e o resto. */
const MENU: [Tab, string, string][] = [
  ["inicio", "Início", "Seu jogador e o que falta fazer"],
  ["perfil", "Jogador", "Atributos, fôlego e partidas"],
  ["arvore", "Habilidades", "Libere, evolua e monte técnicas"],
  ["linhagens", "Linhagens", "Sua coleção e as equipadas"],
  ["tracos", "Traços", "Dons natos e Flow"],
  ["mochila", "Mochila", "Equipe e melhore as peças"],
];
const MENU2: [Tab, string][] = [["missoes", "Missões"], ["passe", "Passe de batalha"], ["guias", "Guias do jogo"]];
const ABAS: Tab[] = ["inicio", "perfil", "missoes", "passe", "arvore", "montagem", "linhagens", "tracos", "flow", "mochila", "shards", "guias"];
/** Celular: o que fica sempre na barra de baixo; o resto sobe no Menu. */
const BARRA: [Tab, string, string][] = [["inicio", "Início", "bola"], ["perfil", "Jogador", "ficha-nome"], ["arvore", "Habilidades", "despertar"], ["mochila", "Mochila", "chuteira"]];
const NO_MENU: [Tab, string, string][] = [["missoes", "Missões", "missao"], ["passe", "Passe", "passe-temporada"], ["linhagens", "Linhagens", "ficha-linhagem"], ["tracos", "Traços e Flow", "ficha-traco"], ["guias", "Guias", "guia"]];
const menuCelular = () => `<div class="m-topo"><button data-tab="inicio" aria-label="EGO PROJECT, início">EGO PROJECT</button><span class="m-saldo"></span></div>
  <div class="m-fundo" data-act="fecharFolha"></div>
  <div class="m-folha" id="mfolha"><button class="loja" data-tab="shards">${icon("pacote-bau")}<span>Loja de Shards<small></small></span></button>${NO_MENU.map(([k, n, ic]) => `<button data-tab="${k}">${icon(ic)}${n}<i></i></button>`).join("")}<button class="sair" data-act="sair">Sair</button></div>
  <div class="m-barra">${BARRA.map(([k, n, ic]) => `<button data-tab="${k}">${icon(ic)}${n}</button>`).join("")}<button data-act="menu" aria-expanded="false" aria-controls="mfolha"><span class="m-riscos"><u></u><u></u><u></u></span>Menu<em hidden></em></button></div>`;
const celular = () => matchMedia("(max-width: 700px)").matches;

/** Abre ou fecha o menu completo do celular. */
function abrirMenu(on: boolean) {
  document.body.classList.toggle("menu-on", on);
  document.querySelector('[data-act="menu"]')?.setAttribute("aria-expanded", String(on));
}
/** Painel que sobe no celular com uma cópia do cartão `sel` (o toque nos botões vale igual). */
function abrirFolha(sel: string) {
  const el = document.querySelector<HTMLElement>(`#app ${sel}`);
  if (!el || !celular()) return;
  let f = document.getElementById("folha");
  if (!f) {
    f = document.createElement("div");
    f.id = "folha";
    f.setAttribute("role", "dialog");
    document.body.append(f);
  }
  f.innerHTML = `<div class="x"><button data-act="fecharFolha">Fechar</button></div>`;
  f.append(el.cloneNode(true));
  f.setAttribute("aria-label", el.querySelector("h1,h2")?.textContent ?? "Detalhe");
  f.scrollTop = 0;
  document.body.classList.add("folha-on");
  f.querySelector("button")!.focus({ preventScroll: true });
}
const fecharFolha = () => document.body.classList.remove("folha-on");
addEventListener("keydown", (e) => { if (e.key === "Escape") { abrirMenu(false); fecharFolha(); } });
// linhagens no celular: deslizar o dedo troca de carta
let dedo: [number, number] | null = null;
document.addEventListener("touchstart", (e) => { dedo = (e.target as HTMLElement).closest(".cor") ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener("touchend", (e) => {
  if (!dedo) return;
  const dx = e.changedTouches[0].clientX - dedo[0], dy = e.changedTouches[0].clientY - dedo[1];
  dedo = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) document.querySelector<HTMLElement>(`.seta[data-seta="${dx < 0 ? "p" : "a"}"]`)?.click();
}, { passive: true });

/** Aba que fica acesa no menu. */
const PAI: Partial<Record<Tab, Tab>> = { montagem: "arvore", flow: "tracos" };
/** Sala de fundo de cada aba (public/arte/sala-*.webp). */
const SALA: Record<Tab, string> = { inicio: "corredor", perfil: "perfil", missoes: "missoes", passe: "passe", arvore: "treino", montagem: "treino", linhagens: "linhagens", tracos: "giro", flow: "giro", mochila: "vestiario", shards: "loja", guias: "ranking" };

/** Foto: imagem da ficha; sem ela, o avatar do Discord (o servidor redireciona). Servidor antigo: tenta mesmo assim. */
const photoUrl = () => (!S || photoFailed ? null : S.ficha?.hasImage || S.avatar || S.api === undefined ? `/api/site/foto?v=${S.ficha?.id ?? 0}-${S.ficha?.foto?.v ?? 0}` : null);
const arte = (nome: string) => `/arte/${nome}.webp`;
/** Figura do jogador conforme o sexo da ficha. */
const mulher = () => S?.ficha?.sex === "feminino";
const figura = (pose: "camisa" | "finalizacao") => arte(`jogador-${pose}${mulher() ? "-mulher" : ""}`);

/** Troca a sala de fundo (carrega só quando a aba é aberta). */
function setSala(t: Tab) {
  const nome = SALA[t];
  const box = $("#sala");
  if (!box.querySelector(`[data-s="${nome}"]`)) {
    const img = new Image();
    img.alt = "";
    img.dataset.s = nome;
    img.src = arte(`sala-${nome}`);
    box.append(img);
    void img.offsetWidth;
  }
  box.querySelectorAll<HTMLElement>("img").forEach((i) => i.classList.toggle("on", i.dataset.s === nome));
  document.body.dataset.tela = t;
}

function menu() {
  const at = PAI[tab] ?? tab;
  const nav = $("#nav");
  const novo = !nav.querySelector("[data-act]");
  if (novo)
    nav.innerHTML = `<button class="marca" data-tab="inicio" aria-label="EGO PROJECT, início">EGO PROJECT</button>
      <div class="m1">${MENU.map(([k, n, d]) => `<button data-tab="${k}"><b>${n}</b><small>${d}</small></button>`).join("")}</div>
      <button class="m-loja" data-tab="shards">${icon("pacote-bau")}<span><b>Loja de Shards</b><small></small></span><em aria-hidden="true">!</em></button>
      <div class="m2">${MENU2.map(([k, n]) => `<button data-tab="${k}">${n}<i></i></button>`).join("")}<button data-act="sair">Sair</button></div>${menuCelular()}`;
  nav.querySelector(".m-saldo")!.innerHTML = saldo();
  nav.querySelector(".m-barra [data-act=menu]")?.classList.toggle("aqui", !BARRA.some(([b]) => b === at));
  const avisoMenu = nav.querySelector<HTMLElement>(".m-barra em");
  if (avisoMenu) avisoMenu.hidden = !passClaimable() && !novidadeLoja();
  nav.querySelector(".m-folha .loja small")!.textContent = novidadeLoja() ?? `Você tem ${num(S!.premium.balance)}`;
  nav.querySelectorAll<HTMLElement>("[data-tab]:not(.marca, .m-topo *, .m-folha .loja)").forEach((b) => {
    const on = b.dataset.tab === at;
    const r = b.getBoundingClientRect();
    if (on && !b.hasAttribute("aria-current") && nav.scrollWidth > nav.clientWidth && (r.left < 0 || r.right > nav.clientWidth)) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: novo ? "auto" : "smooth" });
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
    if (b.classList.contains("m-loja")) {
      const cartas = S!.weekly.visible ? hiddenCount(S!.weekly) : 0;
      const novo = novidadeLoja();
      b.classList.toggle("novidade", !!novo);
      b.querySelector("small")!.textContent = novo ?? (cartas ? `${plural(cartas, "carta", "cartas")} para revelar` : `Você tem ${num(S!.premium.balance)}`);
    }
    const i = b.querySelector("i");
    if (i) i.textContent = b.dataset.tab === "passe" && passClaimable() ? String(passClaimable()) : "";
  });
}

const saldo = () => `<div class="saldo"><span title="Moedas">${icon("moeda-jogo")}${num(S!.char!.coins)}</span><button data-tab="shards" title="Ego Shards: abrir a loja" aria-label="${num(S!.premium.balance)} Ego Shards, abrir a loja">${icon("moeda-premium")}${num(S!.premium.balance)}<i aria-hidden="true">+</i></button></div>`;
const topo = (titulo: string, sub: string, dir = "") => `<div class="topo"><div><h1>${titulo}</h1><p class="muted">${sub}</p></div><div class="dir">${dir}</div></div>`;
const subabas = (itens: [Tab, string][]) => `<div class="subtabs">${itens.map(([k, n]) => `<button class="${tab === k ? "on" : ""}" data-tab="${k}">${n}</button>`).join("")}</div>`;

/** Aviso numa tela cheia (sem login, sem ficha, erro). */
function aviso(html: string) {
  $("#nav").innerHTML = "";
  setSala("inicio");
  document.body.dataset.tela = "login";
  $("#app").innerHTML = `<div class="login card">${html}</div>`;
}

// ---------- telas ----------

let telaMostrada = "";
const assina = (el: Element | null) => (el instanceof HTMLElement && $("#app").contains(el) ? JSON.stringify(el.dataset) : "{}");

function render() {
  if (S && !S.char && tab === "guias") {
    $("#app").innerHTML = guidesTab();
    return;
  }
  if (!S?.char) return aviso(`${icon("ficha-nome", "ico xl")}<h1>Falta a sua ficha</h1><p>Use <b>/ficha</b> no Discord para criar o seu jogador. Depois de aprovada, ela aparece aqui.</p>`);
  fecharFolha();
  abrirMenu(false);
  const c = S.char;
  if (tab === "shards") marcarLoja();
  menu();
  setSala(tab);
  const stale = S.api === undefined
    ? `<div class="stale">${icon("aviso")}<span>O servidor do portal está numa versão antiga (foto, Traços e Flow não aparecem). Pare e rode de novo <code>corepack pnpm dev</code>.</span></div>`
    : "";
  // exercício "Explore sua build" do /tutorial: abrir a Árvore aqui conta (uma vez por visita, sem recarregar a tela)
  if (tab === "arvore" && !tutorialArvoreSent) {
    tutorialArvoreSent = true;
    void fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: JSON.stringify({ type: "tutorialMark", check: "arvore" }) }).catch(() => {});
  }
  const TELAS: Record<Tab, (c: Char) => string> = { inicio: home, perfil: profile, missoes: missionsView, passe: passView, arvore: tree, montagem: loadout, linhagens: lineagesTab, tracos: tracosTab, flow: flowTab, mochila: bag, shards: shardsTab, guias: guidesTab };
  const html = TELAS[tab](c);
  const modals =
    (passAsk ? passBuyModal(S.pass, busy) : "") +
    (wkAsk && tab === "shards" ? weeklyBuyModal(S.weekly, wkAsk, S.premium.balance, busy, !!S.weekly.offers.find((o) => o.id === wkAsk && S!.premium.equipped[o.def.kind])) : "") +
    (wkReset && tab === "shards" ? resetModal(S.weekly, wkReset, busy) : "") +
    (packAsk && tab === "shards" ? packModal(S.premium, packAsk, busy) : "");
  hideTryOn();
  const app = $("#app");
  const focado = assina(document.activeElement);
  const rolagem = [...app.querySelectorAll<HTMLElement>("[data-rola]")].map((x) => [x.dataset.rola!, x.scrollLeft] as const);
  const chave = `${tab}:${shardSub}`;
  const troca = chave !== telaMostrada;
  telaMostrada = chave;
  app.classList.toggle("entra", troca);
  app.innerHTML = stale + html + (reveal ? revealModal() : "") + modals;
  if (troca) {
    window.scrollTo({ top: 0 });
    contar(app);
  }
  else for (const [k, x] of rolagem) { const n = app.querySelector<HTMLElement>(`[data-rola="${k}"]`); if (n) n.scrollLeft = x; }
  // a tela é redesenhada inteira: devolve o foco ao mesmo botão (teclado e leitor de tela)
  if (focado !== "{}") [...app.querySelectorAll<HTMLElement>("button,a,input")].find((x) => assina(x) === focado)?.focus({ preventScroll: true });
  if (tab === "mochila") ligarSetas();
  if (tab === "shards" && shardSub === "semanal") ligarVitrine(app, getCosmetic, { photo: photoUrl(), name: c.name, mulher: mulher() });
  if (tab === "linhagens") girarFila();
  if (tab === "passe") {
    ligarTrilha();
    if (troca) irNivel(S.pass.level, false);
  }
  // foto quebrada (ficha sem imagem válida): cai para o desenho e não tenta de novo
  document.querySelectorAll<HTMLImageElement>("img[data-photo]").forEach((img) =>
    img.addEventListener("error", () => { if (!photoFailed) { photoFailed = true; render(); } }, { once: true }),
  );
}

const MODE_LABEL = (m: string) => (/^\dv\d$/.test(m) ? m.replace("v", " × ") : m);
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const plural = (n: number, um: string, mais: string) => `${num(n)} ${n === 1 ? um : mais}`;

function ago(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "ontem" : d < 30 ? `há ${d} dias` : new Date(ms).toLocaleDateString("pt-BR");
}

// ---------- início ----------

type Pendencia = { t: string; b: string; icone: string; ir: Tab; slot?: GearSlot };

/** O que dá para fazer agora, do mais importante para o menos. */
function pendencias(c: Char): Pendencia[] {
  const s = S!;
  const out: Pendencia[] = [];
  const dono = { level: c.level, lineages: c.lineages, tree: c.tree };
  if (c.traitPending) out.push({ t: "Um Traço Mítico espera a sua escolha", b: "Ver como escolher", icone: "raridade-mitica", ir: "tracos" });
  if (c.freePoints) out.push({ t: `${plural(c.freePoints, "ponto", "pontos")} de atributo para gastar`, b: "Distribuir pontos", icone: "treino", ir: "perfil" });
  if (c.lineages.some((id) => getLineage(id)?.tree.some((n) => !buyProblem(dono, n.id)))) out.push({ t: `${plural(s.techPoints.free, "ponto", "pontos")} de técnica para gastar`, b: "Abrir habilidades", icone: "despertar", ir: "arvore" });
  const naMontagem = c.loadout.filter((id) => getTechnique(id)?.kind !== "despertar").length;
  if (naMontagem < s.slots.actives && usableTechs(dono).some((id) => getTechnique(id)?.kind !== "despertar" && !c.loadout.includes(id))) out.push({ t: "Há uma técnica liberada fora da montagem", b: "Montar técnicas", icone: "check-in", ir: "montagem" });
  const vazio = gearSlots(c).find((sl) => !c.equipped[sl] && s.items.some((i) => i.slot === sl));
  if (vazio) out.push({ t: `${SLOTS[vazio].name} na mochila, sem usar`, b: "Equipar agora", icone: slotIcon(vazio), ir: "mochila", slot: vazio });
  if (!c.traitPending && c.traits.length < c.traitSlots) out.push({ t: "Um espaço de traço está livre", b: "Ver como girar", icone: "ficha-traco", ir: "tracos" });
  if (c.level >= FLOW_UNLOCK_LEVEL && !c.flows.equipped) out.push({ t: "O seu Flow já pode ser escolhido", b: "Escolher Flow", icone: "fluxo", ir: "flow" });
  if (passClaimable()) out.push({ t: `${plural(passClaimable(), "recompensa", "recompensas")} do passe para resgatar`, b: "Resgatar", icone: "passe-temporada", ir: "passe" });
  const d = s.progression?.missions.daily;
  if (d && d.done < d.missions.length) out.push({ t: `${d.done} de ${d.missions.length} missões de hoje prontas`, b: "Ver missões", icone: "missao", ir: "missoes" });
  return out.slice(0, 4);
}

/** Nome nas costas: o último, como em camisa de verdade. */
const nomeCamisa = (nome: string) => (nome.trim().split(/\s+/).at(-1) ?? nome).toLocaleUpperCase("pt-BR").slice(0, 12);

/** Cartões do rodapé do início: o que o jogador leva para o campo. */
function painelInicio(c: Char) {
  const s = S!;
  const l = getLineage(c.lineages[0])!;
  const slots = gearSlots(c);
  const byId = new Map(s.items.map((i) => [i.id, i]));
  const pecas = slots.map((sl) => { const it = c.equipped[sl] ? byId.get(c.equipped[sl]!) : undefined; return `<span class="mini-slot ${it ? "" : "vz"}" style="${it ? RVAR(it.rarity) : ""}">${icon(slotIcon(sl))}</span>`; }).join("");
  const techs = c.loadout.map((id) => getTechnique(id)).filter((t): t is TechDef => !!t);
  const tr = c.traits.map((id) => getTrait(id)).filter((t) => !!t);
  return `<div class="vitr">
    <button class="vt lin" data-tab="linhagens" style="${RVAR(l.rarity)}"><img src="${arte(`carta-${l.id}`)}" alt=""><span>Linhagem ${RARITY_LABEL[l.rarity].toLowerCase()}<b>${l.name}</b></span></button>
    <button class="vt" data-tab="montagem"><span>Técnicas na partida<b>${techs.length ? plural(techs.length, "pronta", "prontas") : "Monte a sua"}</b></span><span class="vt-ic">${techs.length ? techs.slice(0, 5).map((t) => `<span class="mini-bola" title="${esc(t.name)}">${techArte(t)}</span>`).join("") : icon("despertar")}</span></button>
    <button class="vt" data-tab="tracos"><span>${tr.length > 1 ? "Traços" : "Traço"}<b>${tr.length ? esc(tr[0]!.name) : "Gire no Discord"}</b></span><span class="vt-ic">${tr.length ? tr.map((t) => icon(tracoIcon(t!.id))).join("") : icon("ficha-traco")}</span></button>
    <button class="vt" data-tab="mochila"><span>Equipamento<b>${Object.keys(c.equipped).length} de ${slots.length} peças</b></span><span class="vt-ic">${pecas}</span></button>
    <button class="vt loja" data-tab="shards">${icon("pacote-cofre")}<span>Loja<b>Ego Shards</b></span></button>
  </div>`;
}

/** Passe e missões de hoje, para acompanhar sem sair do início. */
function andamento() {
  const s = S!;
  const p = s.pass;
  const n = passClaimable();
  const prox = p.levels.find((l) => l.level > p.level && (l.premium.reward || l.free.reward));
  const pr = prox ? premio((prox.premium.reward ?? prox.free.reward)!) : null;
  const passe = p.season
    ? `<button class="an-passe" data-tab="passe"><span class="an-nv"><img src="${arte("emblema")}" alt=""><b>${p.level}</b></span><span class="an-tx"><small>${esc(p.season.name)}</small><b>${n ? `${plural(n, "prêmio", "prêmios")} para pegar` : "Passe de batalha"}</b><span class="xpbar"><span style="width:${p.max ? 100 : pct(p.into, p.need)}%"></span></span></span>${pr ? `<span class="an-pr" style="--rar:var(--${pr.rar})" title="Próximo prêmio: ${esc(pr.nome)}">${icon(pr.icone)}</span>` : ""}</button>`
    : "";
  const d = s.progression?.missions.daily;
  const missoes = d
    ? `<button class="an-mis" data-tab="missoes"><span class="an-cab"><b>Missões de hoje</b><i>${d.done}/${d.missions.length}</i></span>${d.missions.map((m) => `<span class="an-m ${m.completedAt ? "ok" : ""}">${icon(m.completedAt ? "concluido" : m.def.icon)}<span>${esc(m.def.desc)}<span class="xpbar"><span style="width:${pct(m.progress, m.goal)}%"></span></span></span><em>${m.completedAt ? "Feita" : `+${num(m.xp)} XP`}</em></span>`).join("")}</button>`
    : "";
  return passe + missoes;
}

function home(c: Char) {
  const s = S!;
  const l = getLineage(c.lineages[0]);
  const nas = nomeCamisa(c.name);
  const ps = pendencias(c).filter((p) => p.ir !== "missoes");
  return `<div class="ini" style="${l ? RVAR(l.rarity) : ""}">
    <div class="an">${andamento()}</div>
    <div class="cam ${mulher() ? "mulher" : ""}"><span class="raios" aria-hidden="true"></span>${faiscas(18)}<div style="--n:${Math.min(1, 7 / nas.length)}"><img src="${figura("camisa")}" alt="Seu jogador de costas, com o nome e o nível na camisa"><b>${esc(nas)}</b><i>${c.level}</i></div></div>
    <div class="agora">
      <div>${saldo()}<h1>${esc(c.name)}</h1>
        <p class="muted">Nível ${c.level}${c.streak > 1 ? `, <b class="seq">${c.streak} vitórias seguidas</b>` : ""}</p>
        <div class="xpbar alta"><div style="width:${s.xpNeed ? pct(c.xp, s.xpNeed) : 100}%"></div></div>
        <p class="muted">${s.xpNeed ? `Faltam <b class="cl"><span data-conta="${Math.max(0, s.xpNeed - c.xp)}">${num(Math.max(0, s.xpNeed - c.xp))}</span> XP</b> para o nível ${c.level + 1}` : "Você chegou ao nível máximo"}</p></div>
      ${ps.length ? ps.map((p, i) => `<button class="pend ${i ? "" : "destaque"}" data-tab="${p.ir}" ${p.slot ? `data-abrir="${p.slot}"` : ""}>${icon(p.icone)}<span><b>${p.t}</b><em>${p.b}</em></span></button>`).join("") : `<div class="pend">${icon("concluido")}<span><b>Tudo em dia</b>Jogue uma partida para ganhar XP e peças.</span></div>`}
    </div>
    ${painelInicio(c)}
  </div>`;
}

// ---------- jogador ----------

const passClaimable = () => (S ? S.pass.claimable.free + S.pass.claimable.premium : 0);

function passView() {
  const p = S!.pass;
  return (p.season ? "" : topo("Passe de batalha", "Jogue, suba de nível e resgate as recompensas.", saldo())) + passTab(p, { busy, figura: figura("finalizacao"), saldo: saldo() });
}

function profile(c: Char) {
  const s = S!;
  const l = getLineage(c.lineages[0])!;
  const f = s.ficha;
  const ph = photoUrl();
  const st = staminaOf(c);
  const frame = getCosmetic(s.premium.equipped.moldura);
  const nas = nomeCamisa(c.name);
  // sem foto na ficha: a camisa com o nome e o nível (com moldura equipada, dentro dela)
  const camisa = `<div class="jg-cam ${mulher() ? "mulher" : ""}" style="--n:${Math.min(1, 7 / nas.length)}"><img src="${figura("camisa")}" alt=""><b>${esc(nas)}</b><i>${c.level}</i></div>`;
  const foto = ph
    ? `<div class="jg-foto ${molduraClasse(frame)}" style="${molduraCores(frame)}"><img src="${ph}" alt="Aparência de ${esc(c.name)}" data-photo>${molduraArte(frame)}</div>`
    : frame
      ? `<div class="jg-foto camisa ${molduraClasse(frame)}" style="${molduraCores(frame)}">${camisa}${molduraArte(frame)}</div>`
      : camisa;
  const cansa = (st.tired / st.max) * 100;
  return `<section class="jg" style="${RVAR(l.rarity)}">
    <span class="pal-raio" aria-hidden="true"></span>${faiscas(14)}
    ${foto}
    <div class="jg-id">
      <h1>${esc(c.name)}</h1>
      <p class="jg-sub">${c.position === "goleiro" ? "Goleiro" : "Jogador de linha"}${f ? `, ${f.age} anos` : ""}${f ? `<br>Aparência: ${esc(f.appearance.character)}, de ${esc(f.appearance.work)}` : ""}</p>
      ${f?.hasImage && f.foto ? `<button class="btn sm jg-aj" data-foto-ajuste>Ajustar foto</button>` : ""}
      <ul class="jg-sel">
        <li class="nv"><img src="${arte("emblema")}" alt=""><b>${c.level}</b><span>Nível</span></li>
        <li><img class="mi" src="${arte(`mini-${l.id}`)}" alt=""><b>${l.name}</b><span>Linhagem</span></li>
        <li title="${proxArea(c)}">${icon("trofeu-regional")}<b>${AREA_LABEL[c.area]}</b><span>Área</span></li>
        <li class="${c.streak > 1 ? "quente" : ""}">${icon("estado-embalado")}<b>${c.streak}</b><span>${c.streak === 1 ? "Vitória seguida" : "Vitórias seguidas"}</span></li>
      </ul>
    </div>
    <div class="jg-dir">${saldo()}
      <div class="fol">
        <div class="fol-n">${icon("folego")}<b data-conta="${st.max}">${st.max}</b><span>de fôlego<br>máximo</span></div>
        <div class="fol-b" title="Abaixo de ${st.tired} o jogador cansa"><u></u><i style="width:${cansa}%"></i></div>
        <p>Cansa abaixo de <b>${st.tired}</b></p>
        <ul><li><b>+${st.regen}</b>por turno</li><li><b>+${st.rest}</b>parado</li><li class="gasta"><b>${st.sprint}</b>por corrida</li></ul>
      </div>
    </div>
  </section>
  ${attributes(c)}
  ${history()}`;
}

/** Cena da carta de cada atributo: sala de fundo e jogada. */
const ATTR_CENA: Record<AttrKey, string> = { finalizacao: "estadio", passe: "estadio", drible: "treino", velocidade: "corredor", defesa: "estadio", fisico: "treino", reflexo: "estadio" };
/** Atributo que acabou de subir (a carta comemora uma vez). */
let subiu: { attr: AttrKey; de: number } | null = null;

function attributes(c: Char) {
  const s = S!;
  const keys: AttrKey[] = c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"];
  const by = s.progression?.attrs.byAttr;
  const spentTotal = s.progression?.attrs.spent ?? keys.reduce((n, k) => n + (by?.[k]?.spent ?? 0), 0);
  const free = c.freePoints;
  const cantPay = !!s.respecCost && c.coins < s.respecCost;
  const respecWhy = !spentTotal ? "Nenhum ponto distribuído para devolver" : cantPay ? `Faltam ${num(s.respecCost - c.coins)} moedas` : "Devolve todos os pontos distribuídos";
  const cartas = keys
    .map((k, i) => {
      const v = c.attrs[k], cap = s.caps[k], b = by?.[k], full = v >= cap;
      const n = Math.min(attrStep, free, cap - v);
      const novo = subiu?.attr === k && v > subiu.de ? subiu.de : null;
      const meta = b ? [b.spent ? `${b.spent} de pontos` : "", b.trained ? `${b.trained} de treino` : "", b.stored ? `${b.stored} guardado${b.stored > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ") : "";
      // um gomo por ponto até o teto; os que o próximo clique acende ficam piscando
      const gomos = Array.from({ length: cap }, (_, g) => `<i style="--g:${g}" class="${g < v ? (novo !== null && g >= novo ? "on novo" : "on") : g < v + n ? "prox" : ""}"></i>`).join("");
      return `<article class="ac ${full ? "full" : ""} ${novo !== null ? "subiu" : ""}" style="--i:${i}">
        <div class="ac-cena"><img class="mc-sala" src="${arte(`sala-${ATTR_CENA[k]}`)}" alt=""><img class="ac-fig ${k}" src="${poseDe(k, mulher())}" alt="">
          <h3><b data-conta="${v}">${v}</b>${ATTR_LABEL[k]}</h3>
          ${full ? `<span class="carimbo ouro">No teto</span>` : ""}</div>
        <div class="ac-pe">${icon(ATTR_ICON[k])}
          <div><div class="gomos" title="${v} de ${cap}, o teto da sua linhagem principal">${gomos}</div><p><b>${v}</b> de ${cap}<small>${meta}</small></p></div>
          ${!full && free ? `<button class="ac-mais" data-spend="${k}" aria-label="Gastar ${n} em ${ATTR_LABEL[k]}">+${n}</button>` : ""}</div>
      </article>`;
    })
    .join("");
  return `<section class="ats">
    <header class="at-cab ${free ? "tem" : ""}">
      <div class="at-pts"><b>${free}</b><div><h2>Atributos</h2><span>${free === 1 ? "ponto livre" : "pontos livres"}</span></div></div>
      ${free > 1 ? `<div class="seg" role="group" aria-label="Pontos por clique">${[1, 5].map((n) => `<button class="${attrStep === n ? "on" : ""}" data-step="${n}" aria-pressed="${attrStep === n}">+${n}</button>`).join("")}</div>` : ""}
      <div class="at-ac"><button class="toggle ${c.autoAttrs ? "on" : ""}" data-act="autoAttrs" aria-pressed="${c.autoAttrs}"><i></i>Distribuir sozinho ao subir de nível</button>
        <button class="btn" data-act="resetAttrs" title="${respecWhy}" ${!spentTotal || cantPay ? "disabled" : ""}>Redistribuir ${s.respecCost ? `${icon("moeda-jogo")}${num(s.respecCost)}` : "de graça"}</button></div>
    </header>
    <div class="ac-grid">${cartas}</div>
    <p class="at-nota">Cada barra vai até o teto da sua linhagem principal. Linhagens secundárias e talentos da árvore aumentam o teto.</p>
  </section>`;
}

function history() {
  const ms = S!.matches;
  const res = (m: (typeof ms)[number]) => (m.winner === "draw" ? "d" : m.winner === m.team ? "w" : "l");
  const LBL = { w: "Vitória", d: "Empate", l: "Derrota" };
  const n = { w: 0, d: 0, l: 0 };
  for (const m of ms) n[res(m)]++;
  const conta = (r: "w" | "d" | "l", um: string, mais: string) => `<li class="${r}"><b>${n[r]}</b>${n[r] === 1 ? um : mais}</li>`;
  return `<section class="hist">
    <header><h2>Últimas partidas</h2>${ms.length ? `<ul>${conta("w", "vitória", "vitórias")}${conta("d", "empate", "empates")}${conta("l", "derrota", "derrotas")}</ul>` : ""}</header>
    ${ms.length ? `<div class="mlist">${ms.map((m, i) => { const r = res(m); return `<div class="match ${r}" style="--i:${i}"><b>${LBL[r]}</b><span>${esc(MODE_LABEL(m.mode))}</span>${m.xp ? `<em>${icon("xp")}+${num(m.xp)} XP</em>` : ""}<small>${ago(m.createdAt)}</small></div>`; }).join("")}</div>`
      : `<div class="hist-vz">${icon("apito")}<div><b>Nenhuma partida ainda</b><p>Abra a Activity do EGO no Discord e jogue contra bots ou outros jogadores. O resultado e o XP aparecem aqui.</p></div></div>`}</section>`;
}

// ---------- missões (desenho em missoes.ts) ----------

function missionsView(_c: Char) {
  const p = S!.progression;
  if (!p) return `${topo("Missões", "Complete para ganhar XP, moedas e materiais.", saldo())}<div class="empty">${icon("missao", "ico lg")}<b>Missões indisponíveis</b><p>Não deu para carregar a sua progressão. Recarregue a página.</p></div>`;
  return missoesTela(p, S!.resets, mulher());
}

/** O que falta para a próxima área. */
const proxArea = (c: Char) => { const a = AREAS[AREAS.indexOf(c.area) + 1]; return a ? `Próxima área, ${AREA_LABEL[a]}: ${AREA_HOW[a]}` : "Todas as áreas liberadas"; };

/** Fôlego da ficha com equipamento, talentos e traços (mesmo cálculo do motor). */
function staminaOf(c: Char) {
  const t = traitStamina(c.traits);
  const max = staminaMax(c.attrs.fisico, t.max);
  const regen = staminaRegen(c.attrs.fisico) + Math.min(STAMINA.regenExtraCap, t.regen + (S!.fx?.folegoRegen ?? 0));
  return { max, regen, rest: regen + STAMINA.restBonus, sprint: Math.max(5, STAMINA.sprintCost + t.sprint + (S!.fx?.sprintCusto ?? 0)), tired: Math.ceil(max * STAMINA.tiredRatio) };
}

// ---------- traços e flow ----------

const RARS: Rarity[] = ["comum", "rara", "epica", "lendaria", "mitica"];
/** Ícone próprio do traço (assets/icons/traco-*.png). */
const tracoIcon = (id: string) => `traco-${id.replace(/_/g, "-")}`;
const TF: [Tab, string][] = [["tracos", "Traços"], ["flow", "Flow"]];
/** Destaca um atributo na escada (apaga os outros). */
const filtroIcones = () => `<div class="at-fil" role="group" aria-label="Destacar por atributo">${(Object.keys(ATTR_LABEL) as AttrKey[]).map((k) => `<button data-foco="${foco === k ? "todos" : k}" aria-pressed="${foco === k}">${icon(ATTR_ICON[k])}${ATTR_LABEL[k]}</button>`).join("")}</div>`;

/** Efeitos do traço em linhas; o número que abre a linha vira destaque. */
const efeitos = (desc: string) =>
  desc.replace(/\.$/, "").split(" · ").map((x) => {
    const m = x.match(/^([+−-]\d+)\s+(.*)$/);
    return m ? `<li><b>${m[1]}</b><span>${esc(m[2])}</span></li>` : `<li><span>${esc(x[0].toUpperCase() + x.slice(1))}</span></li>`;
  }).join("");

/** Os três espaços do jogador, dentro do palco. */
function espacosTraco(c: Char) {
  const custo = traitSlotCost(S!.char!.traitSlots + 1);
  const falta = custo - S!.shards.balance;
  const trava = !!c.traitPending || c.traits.length < c.traitSlots;
  const emblema = `<img src="${arte("emblema")}" alt="">`;
  return Array.from({ length: MAX_TRAIT_SLOTS }, (_, i) => {
    const t = c.traits[i] ? getTrait(c.traits[i]) : undefined;
    if (t) return `<button class="te" data-traco="${t.id}" style="${RVAR(t.rarity)}" aria-pressed="${selTraco === t.id}"><span class="em">${emblema}${icon(tracoIcon(t.id))}</span><b>${esc(t.name)}</b></button>`;
    if (i < c.traitSlots) return `<div class="te livre"><span class="em">${emblema}${icon(c.traitPending ? "raridade-mitica" : "giro")}</span><b>${c.traitPending ? "Escolha o seu Mítico" : "Espaço livre"}</b><small>/perfil no Discord</small></div>`;
    return `<div class="te vz"><span class="em">${emblema}${icon("area-trancada")}</span>${i === c.traitSlots ? `<button class="btn sm" data-tact="buy" ${falta > 0 || trava || busy ? "disabled" : ""} title="${trava ? "Preencha o espaço livre primeiro" : falta > 0 ? `Faltam ${num(falta)} Shards` : "Abre o espaço; o giro é no Discord"}">Abrir ${icon("moeda-premium")}${num(custo)}</button>` : `<b>Espaço ${i + 1}</b>`}</div>`;
  }).join("");
}

/** Cada raridade é um degrau: a mítica no topo, maior; a comum embaixo. O filtro acende os do atributo. */
function degrau(c: Char, r: Rarity, atual: string) {
  const lista = traitsOf(r);
  const meus = lista.filter((x) => c.traits.includes(x.id)).length;
  return `<section class="dg dg-${r}" style="${RVAR(r)}"><h2>${RARITY_LABEL[r]}<small>${meus ? `${meus} com você` : `${lista.length} traços`}</small></h2>
    <div class="dg-hx">${lista.map((x, i) => `<button class="hx ${c.traits.includes(x.id) ? "tem" : ""} ${foco !== "todos" && x.focus !== foco ? "fora" : ""}" data-traco="${x.id}" data-nome="${esc(x.name)}" aria-label="${esc(x.name)}, ${RARITY_LABEL[r]}, ${ATTR_LABEL[x.focus]}${c.traits.includes(x.id) ? ", equipado" : ""}" aria-pressed="${atual === x.id}" style="--i:${i}"><span><i>${icon(tracoIcon(x.id))}</i></span></button>`).join("")}</div></section>`;
}

function tracosTab(c: Char) {
  const t = getTrait(selTraco ?? c.traits[0] ?? "devorador_de_gols")!;
  const tem = c.traits.includes(t.id);
  const teste = c.testMode
    ? `<div class="row">${Array.from({ length: c.traitSlots }, (_, k) => `<button class="btn sm" data-tact="test" data-id="${t.id}" data-slot="${k}">Pôr no espaço ${k + 1}</button>`).join("")}${tem ? `<button class="btn sm" data-tact="test" data-slot="${c.traits.indexOf(t.id)}">Tirar</button>` : ""}</div>`
    : "";
  const troca = selTraco !== tracoMostrado;
  tracoMostrado = selTraco;
  // regiro de traço: grátis (código) ou pago com Shards; o novo entra no lugar deste
  if (regiroAsk && regiroAsk !== t.id) regiroAsk = null;
  const slot = c.traits.indexOf(t.id);
  const faltaRegiro = TRAIT_REROLL_COST - S!.shards.balance;
  const regiro = !tem || c.traitPending
    ? ""
    : regiroAsk === t.id
      ? `<div class="row"><button class="btn ouro brilha" data-tact="rerollpay" data-slot="${slot}" ${faltaRegiro > 0 || busy ? "disabled" : ""}>Confirmar ${icon("moeda-premium")}${num(TRAIT_REROLL_COST)}</button><button class="btn sm" data-tact="rerollno">Cancelar</button></div><small><b>${esc(t.name)}</b> sai e o traço sorteado entra no lugar. Pode sair um pior.</small>`
      : `<div class="row">${c.freeRolls.traco > 0 ? `<button class="btn ouro brilha" data-tact="reroll" data-slot="${slot}" ${busy ? "disabled" : ""}>Girar este traço ${icon("presente")}grátis · ${c.freeRolls.traco} ${c.freeRolls.traco === 1 ? "restante" : "restantes"}</button>` : ""}<button class="btn ${c.freeRolls.traco > 0 ? "sm" : "ouro"}" data-tact="rerollask" data-id="${t.id}" ${faltaRegiro > 0 || busy ? "disabled" : ""} title="${faltaRegiro > 0 ? `Faltam ${num(faltaRegiro)} Shards` : "Sorteia de novo; o novo entra no lugar deste"}">Regirar ${icon("moeda-premium")}${num(TRAIT_REROLL_COST)}</button></div><small>O traço novo entra no lugar deste. <a href="#guias/giros">Chances</a></small>`;
  const aviso = c.traitPending
    ? `<p class="pal-av">${icon("raridade-mitica")}<span>Você tirou a raridade máxima! Escolha 1 de 3 no Discord: <b>/perfil</b>, botão Traços.</span></p>`
    : c.traits.length < c.traitSlots
      ? `<p class="pal-av">${icon("giro")}<span>Você tem um giro de traço esperando no Discord: <b>/perfil</b>, botão Traços.</span></p>`
      : c.freeRolls.traco > 0 && c.traits.length
        ? `<p class="pal-av">${icon("presente")}<span>Você tem <b>${c.freeRolls.traco}</b> ${c.freeRolls.traco === 1 ? "giro de traço grátis" : "giros de traço grátis"}. Escolha um dos seus traços abaixo e toque em <b>Girar este traço</b>: o novo entra no lugar dele.</span></p>`
        : "";
  return `<div class="hab-cab tr-cab">${subabas(TF)}${saldo()}</div>${aviso}
  <section class="palco p-${t.rarity} ${troca ? "troca" : ""}" style="${RVAR(t.rarity)}">${faiscas(t.rarity === "mitica" ? 26 : t.rarity === "lendaria" ? 18 : 9)}
    <div class="pal-ic"><span class="pal-raio" aria-hidden="true"></span>${icon(tracoIcon(t.id))}</div>
    <div class="pal-tx"><p class="pal-r">${icon(`raridade-${t.rarity}`)}${RARITY_LABEL[t.rarity]}<i></i>${icon(ATTR_ICON[t.focus])}${ATTR_LABEL[t.focus]}</p>
      <h1>${esc(t.name)}</h1><p class="pal-f">${esc(t.flavor)}</p><ul>${efeitos(t.desc)}</ul>
      ${tem ? `<span class="pal-eq">${icon("concluido")}Equipado em você</span>` : ""}${regiro}${teste}</div>
    <div class="pal-es"><h3>Seus traços</h3><div>${espacosTraco(c)}</div></div>
  </section>
  ${filtroIcones()}
  <div class="escada">${[...RARS].reverse().map((r) => degrau(c, r, t.id)).join("")}</div>`;
}

/** Flow: o mesmo palco e a mesma escada dos traços. */
function flowTab(c: Char) {
  const shards = S!.shards.balance;
  const liberado = c.level >= FLOW_UNLOCK_LEVEL;
  const meu = (x: FlowDef) => (c.flows.owned[x.id] ?? 0) > 0;
  const temInicial = Object.keys(c.flows.owned).some((id) => getFlow(id)?.source === "inicial");
  const f = getFlow(selFlow) ?? getFlow(c.flows.equipped) ?? (liberado && temInicial ? getFlow("flow_absoluto")! : starterFlows()[0]);
  const on = c.flows.equipped === f.id;
  const troca = selFlow !== flowMostrado;
  flowMostrado = selFlow;
  const acao = !liberado
    ? ""
    : on
      ? `<div class="row"><span class="pal-eq">${icon("concluido")}Equipado</span><button class="btn sm" data-fact="unequip">Tirar</button></div>`
      : meu(f)
        ? `<button class="btn branco brilha" data-fact="equip" data-id="${f.id}">Equipar este Flow</button>`
        : f.source === "inicial" && !temInicial
          ? `<button class="btn branco brilha" data-fact="starter" data-id="${f.id}">Escolher como primeiro Flow</button>`
          : `<span class="pal-eq">${icon("area-trancada")}${f.source === "passe" ? "Só no passe de batalha" : "Sai no giro"}</span>`;
  const lado = !liberado
    ? `<div class="pal-giro"><h3>Libera no nível ${FLOW_UNLOCK_LEVEL}</h3>${icon("area-trancada")}<div class="xpbar alta"><div style="width:${pct(c.level, FLOW_UNLOCK_LEVEL)}%"></div></div><small>Você está no nível ${c.level}</small></div>`
    : !temInicial
      ? `<div class="pal-giro"><h3>O primeiro é de graça</h3>${icon("presente")}<small>Escolha um dos sete comuns, um por atributo.</small></div>`
      : `<div class="pal-giro"><h3>Girar Flow</h3>${icon("giro")}
          ${c.freeRolls.flow > 0 ? `<button class="btn branco brilha" data-fact="rollfree" ${busy ? "disabled" : ""}>Giro grátis ${icon("presente")}${c.freeRolls.flow} ${c.freeRolls.flow === 1 ? "restante" : "restantes"}</button>` : ""}
          <button class="btn ouro brilha" data-fact="roll1" ${shards < FLOW_ROLL_COST || busy ? "disabled" : ""}>1 giro ${icon("moeda-premium")}${num(FLOW_ROLL_COST)}</button>
          <button class="btn ouro" data-fact="roll10" ${shards < FLOW_ROLL10_COST || busy ? "disabled" : ""}>10 giros ${icon("moeda-premium")}${num(FLOW_ROLL10_COST)}</button>
          <small>Repetido devolve parte. <a href="#guias/giros">Regras</a></small></div>`;
  const lin = (r: Rarity) => {
    const l = FLOWS.filter((x) => x.rarity === r);
    const n = l.filter(meu).length;
    return `<section class="dg dg-${r}" style="${RVAR(r)}"><h2>${RARITY_LABEL[r]}<small>${n ? `${n} de ${l.length} com você` : `${plural(l.length, "Flow", "Flows")}`}</small></h2>
      <div class="dg-hx">${l.map((x, i) => `<button class="hx ${meu(x) ? "tem" : ""} ${c.flows.equipped === x.id ? "usa" : ""} ${foco !== "todos" && x.attr !== foco ? "fora" : ""}" data-flowsel="${x.id}" data-nome="${esc(x.name)}" aria-label="${esc(x.name)}, ${RARITY_LABEL[r]}, ${ATTR_LABEL[x.attr]}${c.flows.equipped === x.id ? ", equipado" : meu(x) ? ", na coleção" : ""}" aria-pressed="${f.id === x.id}" style="--i:${i}"><span><i>${flowArte(x.id)}</i></span></button>`).join("")}</div></section>`;
  };
  return `<div class="hab-cab tr-cab">${subabas(TF)}${saldo()}</div>
  <section class="palco p-${f.rarity} ${troca ? "troca" : ""}" style="${RVAR(f.rarity)}">${faiscas(f.rarity === "mitica" ? 26 : f.rarity === "lendaria" ? 18 : 9)}
    <div class="pal-ic"><span class="pal-raio" aria-hidden="true"></span>${flowArte(f.id)}</div>
    <div class="pal-tx"><p class="pal-r">${icon(`raridade-${f.rarity}`)}${RARITY_LABEL[f.rarity]}<i></i>${icon(ATTR_ICON[f.attr])}${ATTR_LABEL[f.attr]}</p>
      <h1>${esc(f.name)}</h1><p class="pal-f">${esc(f.flavor)}</p>
      <p class="pal-q"><b>Liga quando</b> ${esc(FLOW_TRIGGER_LABEL[f.trigger][0].toLowerCase() + FLOW_TRIGGER_LABEL[f.trigger].slice(1))}</p>
      <ul>${efeitos(flowBuffText(f, ATTR_LABEL[f.attr]))}</ul>${acao}</div>
    ${lado}
  </section>
  ${filtroIcones()}
  <div class="escada">${[...RARS].reverse().map(lin).join("")}</div>`;
}

function revealModal() {
  const r = reveal!;
  return `<div class="modal" data-reveal="close"><div class="card revela" role="dialog" aria-label="${esc(r.title)}">
    <h2>${esc(r.title)}</h2>
    <div class="reveal">${r.cards.map((x, i) => `<div class="rc" style="--i:${i};${RVAR(x.rarity)}"><div><div class="face">${icon(x.icone)}<b>${esc(x.name)}</b><small>${esc(x.sub)}</small>${x.dup ? `<small>Repetido: Shards devolvidos</small>` : ""}</div><div class="face back"></div></div></div>`).join("")}</div>
    <button class="btn primary" data-reveal="close">Fechar</button></div></div>`;
}

// ---------- shards ----------

/** Ego Shards: saldo, pacotes, Passe Premium e loja semanal (com coleção, movimentações e dúvidas). */
function shardsTab() {
  const w = S!.weekly;
  const hidden = w.visible ? hiddenCount(w) : 0;
  const subs = w.visible
    ? `<div class="subtabs"><button class="${shardSub === "geral" ? "on" : ""}" data-shsub="geral">Loja</button><button class="${shardSub === "semanal" ? "on" : ""}" data-shsub="semanal">Vitrine da semana${hidden ? ` <span class="badge">${hidden}</span>` : ""}</button></div>`
    : "";
  return `<div class="hab-cab tr-cab">${subs}${saldo()}</div>` + (shardSub === "semanal" && w.visible ? weeklyTab(w, S!.premium.balance, busy) : shardsOverview());
}

function shardsOverview() {
  const p = S!.premium, ps = S!.pass, c = S!.char!;
  const temEspaco = c.traitSlots < MAX_TRAIT_SLOTS;
  const alvos: Compra[] = [{ nome: "um giro de Flow", preco: FLOW_ROLL_COST }, ...(temEspaco ? [{ nome: "um espaço de traço", preco: traitSlotCost(c.traitSlots + 1) }] : []), { nome: "um regiro de traço", preco: TRAIT_REROLL_COST }, ...(ps.canBuy && ps.season ? [{ nome: "o Passe Premium", preco: ps.season.premiumPrice }] : []), { nome: "10 giros de Flow", preco: FLOW_ROLL10_COST }];
  const active = p.sources.filter((s) => s.active);
  const later = p.sources.filter((s) => !s.active).map((s) => SHARD_SOURCES.find((x) => x.id === s.id)!.name);
  return `${lojaHero(p.balance, alvos, S!.weekly)}
    ${packsSection(p, busy)}
    ${cartazes(ps, figura("finalizacao"), { preco: traitSlotCost(c.traitSlots + 1), livre: temEspaco }, { preco: FLOW_ROLL_COST, nivel: FLOW_UNLOCK_LEVEL, ok: c.level >= FLOW_UNLOCK_LEVEL })}
    <div id="colecao">${collectionSection(p)}</div>
    <div class="duas">
      <div><h2>Como conseguir</h2><div class="src-list">${active.map((s) => { const def = SHARD_SOURCES.find((x) => x.id === s.id)!; return `<div class="src">${glyph(def.glyph, "ico lg")}<div><b>${def.name}${s.amount ? `: ${num(s.amount)}` : ""}</b><p>${esc(def.desc)}</p></div></div>`; }).join("")}</div>${later.length ? `<p class="muted">Em definição: ${later.join(", ").toLowerCase()}.</p>` : ""}
        <h2 class="mov">Movimentações</h2>${p.history.length ? `<div class="ledger">${p.history.map((h) => `<div><span class="${h.delta >= 0 ? "pos" : "neg"}">${h.delta >= 0 ? "+" : ""}${num(h.delta)}</span><span class="cresce">${esc(h.reason)}</span><small class="muted">${ago(h.createdAt)}</small></div>`).join("")}</div>` : `<p class="muted">O que você receber ou gastar aparece aqui.</p>`}</div>
      <div><h2>Dúvidas comuns</h2><div class="faq"><details><summary>O que são Ego Shards?</summary><p>A moeda de apoio do EGO PROJECT. O saldo é da sua conta do Discord: vale aqui e no bot (/loja-premium e /passe) e continua com você se a ficha for recriada. Não expira, não se transfere e não vira moeda comum.</p></details>${SHARD_FAQ.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div></div>
    </div>`;
}

// ---------- novidade na loja ("!" no menu) ----------

/** O que a loja tem agora: a rotação da vitrine e o catálogo (pacotes, preços, promoção e temporada do passe). */
function assinaturaLoja() {
  const s = S!;
  const cat = [...s.premium.packs.map((k) => `${k.id}:${k.base + k.bonus}:${k.priceCents}`), s.premium.firstPurchase.enabled ? s.premium.firstPurchase.percent : 0, s.premium.payments.enabled, s.pass.season?.id ?? ""].join("|");
  return { v: s.weekly.visible && s.weekly.offers.length ? String(s.weekly.rotation?.id ?? "") : "", c: cat };
}
const LOJA_KEY = () => `ego.loja.vista.${S!.user}`;
const lojaVista = (): { v?: string; c?: string } => { try { return JSON.parse(localStorage.getItem(LOJA_KEY()) ?? "{}"); } catch { return {}; } };
/** Texto da novidade que a pessoa ainda não viu (null = nada novo). */
function novidadeLoja(): string | null {
  const a = assinaturaLoja(), visto = lojaVista();
  if (a.v && a.v !== visto.v) return "Vitrine renovada!";
  return a.c !== visto.c ? "Novidade na loja!" : null;
}
/** Abrir a loja marca o que está na tela como visto. */
function marcarLoja() {
  const a = assinaturaLoja(), visto = lojaVista();
  const novo = shardSub === "semanal" ? { ...visto, v: a.v } : { ...visto, c: a.c };
  try { localStorage.setItem(LOJA_KEY(), JSON.stringify(novo)); } catch { /* navegador sem armazenamento: o aviso volta na próxima visita */ }
}

// ---------- habilidades ----------

const HAB: [Tab, string][] = [["arvore", "Árvore"], ["montagem", "Montagem"]];
const NODE_STATE = { owned: "tem", avail: "pode", locked: "fechado" } as const;

function nodeState(c: Char, n: TreeNode): "owned" | "avail" | "locked" {
  if (c.tree.includes(n.id)) return "owned";
  return buyProblem({ level: c.level, lineages: c.lineages, tree: c.tree }, n.id) ? "locked" : "avail";
}

/** Ícone da técnica pelo que ela faz (até cada uma ter a própria arte). */
function techIcon(t: TechDef): string {
  if (t.kind === "despertar") return "despertar";
  const gatilho: Record<string, string> = { passe_perto: "acao-desarme", chute_contra: "acao-defesa", drible_contra: "acao-desarme", desarme_contra: "acao-proteger", cruzamento_area: "acao-cabecada" };
  const base: Record<string, string> = { chute: "acao-chute", passe: "acao-passe", cruzamento: "acao-cruzamento", drible: "acao-drible", desarme: "acao-desarme" };
  const alvo: Record<string, string> = { aliado: "acao-passe-alto", adversario: "acao-marcar", casa: "acao-corrida" };
  return (t.trigger && gatilho[t.trigger]) || (t.base && base[t.base]) || (t.target && alvo[t.target]) || "fluxo";
}

/** Desenho da técnica (assets/skills). A evolução usa o mesmo desenho, com a marca por cima. */
const techArte = (t: TechDef, cls = "sk") => `<img class="${cls}" src="${arte(`skill-${t.id.replace(".", "-")}`)}" alt="" draggable="false" onerror="this.onerror=null;this.className+=' ico';this.src='${iconUrl(techIcon(t))}'">`;
const marcaEvo = (g: number) => (g ? `<s class="evo" aria-hidden="true">${"<i></i>".repeat(g)}</s>` : "");

const grauDe = (n: TreeNode) => (n.type === "evolucao" ? Number(n.id.slice(-1)) : 0);

function nodeTitle(n: TreeNode): { name: string; curto: string; kind: string; icon: string } {
  if (n.type === "talento") {
    const t = n.talent!;
    const name = t.kind === "teto" ? `+1 no teto de ${ATTR_LABEL[t.attr]}` : t.kind === "folego" ? `+${Math.max(1, Math.round(t.valor / 10))} de fôlego por turno` : "1 turno a menos de recarga";
    return { name, curto: name, kind: "Talento", icon: t.kind === "teto" ? ATTR_ICON[t.attr] : t.kind === "folego" ? "folego" : "relogio" };
  }
  const t = getTechnique(n.tech!)!;
  if (n.type === "evolucao") return { name: `${t.name}, evolução ${grauDe(n)}`, curto: `Evolução ${grauDe(n)}`, kind: "Evolução", icon: techIcon(t) };
  return { name: t.name, curto: t.name, kind: KIND[t.kind], icon: techIcon(t) };
}

/** Linhagens da árvore: as equipadas primeiro; o resto da coleção como retrato pequeno. */
function linTabs(c: Char) {
  const resto = Object.keys(c.owned).filter((id) => !c.lineages.includes(id) && getLineage(id));
  const b = (id: string, on: boolean) => `<button class="lt ${on ? "" : "fora"}" data-lin="${id}" aria-pressed="${treeLin === id}" ${on ? "" : `title="${getLineage(id)!.name}, fora dos espaços" aria-label="${getLineage(id)!.name}, fora dos espaços"`}><img src="${arte(`mini-${id}`)}" alt="">${on || treeLin === id ? getLineage(id)!.name : ""}</button>`;
  return `<div class="lins" data-rola="lins">${c.lineages.filter(Boolean).map((id) => b(id, true)).join("")}${resto.length ? `<i></i>${resto.map((id) => b(id, false)).join("")}` : ""}</div>`;
}

function tree(c: Char) {
  const s = S!;
  if (!treeLin || !(c.lineages.includes(treeLin) || c.owned[treeLin])) treeLin = c.lineages[0];
  const l = getLineage(treeLin)!;
  const equipped = c.lineages.includes(l.id);
  const techs = l.techniques.filter((t) => t.kind !== "despertar");
  const campo = l.tree.filter((n) => n.type !== "talento");
  const talents = l.tree.filter((n) => n.type === "talento");
  const gol = campo.find((n) => n.type === "despertar");
  if (!selNode || !l.tree.some((n) => n.id === selNode)) selNode = (l.tree.find((n) => nodeState(c, n) === "avail") ?? l.tree[0]).id;
  // posição em % do campo: cada técnica é uma linha de passe que sobe da defesa ao ataque; o Despertar é o gol
  const R = techs.length;
  const pos = (n: TreeNode): [number, number] => {
    if (n.type === "despertar") return [89, 49];
    const r = techs.findIndex((t) => t.id === n.tech);
    return [[13, 37, 60][grauDe(n)] + (R > 2 && r === 1 ? 3 : 0), R === 1 ? 49 : 17 + r * (64 / (R - 1))];
  };
  const XY = (n: TreeNode) => { const [x, y] = pos(n); return [x * 15, y * 8.8] as const; };
  let linhas = "";
  for (const n of campo) {
    const on = c.tree.includes(n.id) ? "on" : "";
    const [bx, by] = XY(n);
    if (n.requires) { const [ax, ay] = XY(campo.find((x) => x.id === n.requires)!); linhas += `<path class="${on}" d="M${ax} ${ay} Q${(ax + bx) / 2} ${(ay + by) / 2 - 46} ${bx} ${by}"/>`; }
    if (gol && n !== gol && !campo.some((x) => x.requires === n.id)) { const [gx, gy] = XY(gol); linhas += `<path class="gol ${on}" d="M${bx} ${by} Q${(bx + gx) / 2 + 60} ${by} ${gx} ${gy}"/>`; }
  }
  const no = (n: TreeNode) => {
    const st = nodeState(c, n), t = nodeTitle(n), [x, y] = pos(n);
    return `<button class="no ${NODE_STATE[st]} ${grauDe(n) ? `evo${grauDe(n)}` : ""} ${novoNo === n.id ? "novo" : ""} ${n.type === "despertar" ? "fim" : ""}" data-node="${n.id}" style="--x:${x}%;--y:${y + 3}%;--t:${n.type === "despertar" ? 156 : grauDe(n) ? 92 : R > 2 ? 112 : 124}" aria-pressed="${selNode === n.id}" aria-label="${esc(t.name)}${st === "owned" ? ", liberada" : `, ${n.cost} pontos`}"><span class="bo">${techArte(getTechnique(n.tech!)!)}${marcaEvo(grauDe(n))}${st === "owned" ? "" : `<u>${n.cost}</u>`}</span><b>${esc(t.curto)}</b></button>`;
  };
  return `${topo("Habilidades", gol ? "Avance pelo campo até o gol: o Despertar." : "Avance pelo campo e evolua cada técnica.", `<span class="pt"><b>${s.techPoints.free}</b>${s.techPoints.free === 1 ? "ponto" : "pontos"}<br>para gastar</span>`)}
  <div class="hab-cab">${subabas(HAB)}${linTabs(c)}</div>
  <div class="hab"><div>
      <div class="cpo"><svg viewBox="0 0 1500 880" preserveAspectRatio="none" aria-hidden="true">${linhas}</svg>${campo.map(no).join("")}</div><p class="dica so-mob">Toque numa técnica ou num talento para ver e liberar.</p>
      ${talents.length ? `<div class="bco"><h3>Talentos</h3>${talents.map((n) => { const st = nodeState(c, n), t = nodeTitle(n); return `<button class="tl ${NODE_STATE[st]}" data-node="${n.id}" aria-pressed="${selNode === n.id}">${icon(t.icon)}${esc(t.name)}</button>`; }).join("")}</div>` : ""}
      <dl class="pas">${l.passives.map((p) => `<div><dt>${esc(p.name)}</dt><dd>${esc(p.desc)}</dd></div>`).join("")}</dl>
    </div>${nodePanel(c, l)}</div>
  <div class="hab-pe"><button class="toggle ${c.autoTree ? "on" : ""}" data-act="autoTree" aria-pressed="${c.autoTree}"><i></i>Comprar sozinho ao subir de nível</button>
    <button class="btn" data-act="resetTree" ${c.tree.length && c.coins >= s.treeResetCost ? "" : "disabled"}>Refazer árvore ${s.treeResetCost ? `${icon("moeda-jogo")}${num(s.treeResetCost)}` : "de graça"}</button>${equipped ? "" : `<span class="muted">${l.name} está fora dos espaços: equipe em Linhagens para evoluir.</span>`}</div>`;
}

function nodePanel(c: Char, l: LineageDef) {
  const n = l.tree.find((x) => x.id === selNode)!;
  const t = nodeTitle(n);
  const st = nodeState(c, n);
  const prob = buyProblem({ level: c.level, lineages: c.lineages, tree: c.tree }, n.id);
  let body = `<p>Vale sempre que a linhagem estiver num espaço.</p>`;
  if (n.tech) {
    const def = getTechnique(n.tech)!;
    const lvl = n.type === "evolucao" ? def.evolutions?.[grauDe(n) - 1] : undefined;
    const regras = lvl
      ? [lvl.cost !== undefined ? `Custo de fôlego: de ${def.cost} para <b>${lvl.cost}</b>` : "", lvl.cooldown !== undefined ? `Recarga: de ${def.cooldown} para <b>${lvl.cooldown}</b> turnos` : "", ...(lvl.effects ?? []).map(effectText)].filter(Boolean)
      : techRules(def);
    body = `${lvl ? "" : `<p>${esc(def.desc)}</p>`}<ul class="fx">${regras.map((x) => `<li>${x}</li>`).join("")}</ul>`;
  }
  return `<div class="card dt">${n.tech ? `<div class="capa ${grauDe(n) ? `evo${grauDe(n)}` : ""}">${techArte(getTechnique(n.tech)!)}${marcaEvo(grauDe(n))}</div>` : icon(t.icon, "grande")}<h2>${esc(t.name)}</h2><p class="muted">${t.kind}</p>${body}
    ${st === "owned" ? `<p class="nota">Liberada</p>` : st === "avail" ? `<button class="btn primary" data-buy="${n.id}" ${busy ? "disabled" : ""}>Liberar por ${plural(n.cost, "ponto", "pontos")}</button>` : `<p class="nota">${icon("area-trancada")}${prob}</p>`}</div>`;
}

function loadout(c: Char) {
  const s = S!;
  const cur = draft ?? c.loadout;
  const usable = usableTechs({ level: c.level, lineages: c.lineages, tree: c.tree });
  const isAw = (id: string) => getTechnique(id)?.kind === "despertar";
  const actives = cur.filter((id) => !isAw(id));
  const aw = cur.find(isAw);
  const vaga = (id: string | undefined, vazio: string, trava: boolean, cls = "") => {
    const t = id ? getTechnique(id) : undefined;
    return t
      ? `<button class="slot full ${cls}" data-tech="${id}" title="Tirar da montagem"><span class="bo">${techArte(t)}${marcaEvo(c.techs[id!] ?? 0)}</span><b>${esc(t.name)}</b><small>${t.kind === "despertar" ? "Despertar" : `${t.cost} de fôlego`}</small></button>`
      : `<div class="slot ${trava ? "trava" : ""} ${cls}"><span class="bo">${trava ? icon("area-trancada") : ""}</span><b>${vazio}</b></div>`;
  };
  const vagas = Array.from({ length: 4 }, (_, i) => vaga(actives[i], i < s.slots.actives ? "Espaço livre" : `Nível ${[1, 5, 15, 25][i]}`, i >= s.slots.actives));
  vagas.push(vaga(aw, s.slots.awakening ? "Despertar" : "Despertar, nível 20", !s.slots.awakening, "aw"));
  const changed = draft && JSON.stringify(draft) !== JSON.stringify(c.loadout);
  return `${topo("Habilidades", "As técnicas que você leva para a partida.")}<div class="hab-cab">${subabas(HAB)}</div>
    <div class="slots">${vagas.join("")}</div>
    <div class="mont-pe"><h2>Técnicas liberadas</h2>${changed ? `<button class="btn" data-act="cancelLoadout" ${busy ? "disabled" : ""}>Cancelar</button><button class="btn primary" data-act="saveLoadout" ${busy ? "disabled" : ""}>${busy ? "Salvando" : "Salvar montagem"}</button>` : `<span class="muted">Toque para pôr ou tirar e depois salve.</span>`}</div>
    ${usable.length ? `<div class="techs">${usable.map((id) => { const t = getTechnique(id)!, evo = c.techs[id] ?? 0; return `<button class="tech" data-tech="${id}" aria-pressed="${cur.includes(id)}"><span class="qd">${techArte(t)}${marcaEvo(evo)}</span><span><b>${esc(t.name)}</b><small>${getLineage(t.lineage)!.name}, ${KIND[t.kind].toLowerCase()}${evo ? `, evolução ${evo}` : ""}</small>${esc(t.desc)}</span><em>${cur.includes(id) ? "Na montagem" : ""}</em></button>`; }).join("")}</div>` : `<div class="empty">${icon("despertar", "ico lg")}<b>Nenhuma técnica liberada</b><p>Libere a primeira na árvore.</p><button class="btn primary" data-tab="arvore">Abrir a árvore</button></div>`}`;
}

/** Salva a escolha da tela. O rascunho só some depois do "ok" do servidor: erro ou queda de conexão não perde a escolha. */
async function salvarMontagem() {
  if (!draft || busy) return;
  try {
    await guarded({ type: "loadout", ids: [...draft] }, "Montagem salva", () => (draft = null));
  } catch {
    toast("Sem conexão: a montagem não foi salva. Tente de novo.", "bad");
  }
}

function toggleTech(id: string) {
  if (busy) return;
  const c = S!.char!;
  const cur = [...(draft ?? c.loadout)];
  const i = cur.indexOf(id);
  if (i >= 0) cur.splice(i, 1);
  else {
    const isAw = getTechnique(id)?.kind === "despertar";
    if (isAw) {
      if (!S!.slots.awakening) return toast("Despertar libera no nível 20", "bad");
      const old = cur.findIndex((x) => getTechnique(x)?.kind === "despertar");
      if (old >= 0) cur.splice(old, 1);
      cur.push(id);
    } else {
      const actives = cur.filter((x) => getTechnique(x)?.kind !== "despertar");
      if (actives.length >= S!.slots.actives) return toast(`Seu nível leva ${plural(S!.slots.actives, "técnica", "técnicas")}: tire uma antes`, "bad");
      cur.splice(actives.length, 0, id);
    }
  }
  draft = cur;
  render();
}

// ---------- linhagens ----------

/** Coleção na ordem do carrossel: as suas primeiro, da mais rara para a mais comum. */
const fila = (c: Char) => [...allLineages()].sort((a, b) => Number(!!c.owned[b.id]) - Number(!!c.owned[a.id]) || RARS.indexOf(b.rarity) - RARS.indexOf(a.rarity));
let filaAntes: string | null = null;
const posCarta = (o: number) => {
  const a = Math.abs(o), s = Math.sign(o);
  return `--tr:translateX(${s * (a ? 235 + (a - 1) * 150 : 0)}px) translateZ(${a ? -160 - a * 50 : 0}px) rotateY(${a ? -s * 46 : 0}deg);--op:${a > 5 ? 0 : 1};--z:${50 - a}`;
};
/** Desliza as cartas da posição antiga para a nova (a tela já foi desenhada na antiga). */
function girarFila() {
  const cor = document.querySelector<HTMLElement>(".cor");
  if (!cor) return;
  void cor.offsetWidth;
  cor.querySelectorAll<HTMLElement>(".cd").forEach((x) => (x.style.cssText = posCarta(Number(x.dataset.o))));
  filaAntes = selLin;
}

function lineagesTab(c: Char) {
  const s = S!;
  const ls = fila(c);
  if (!selLin || !ls.some((x) => x.id === selLin)) selLin = c.lineages[0];
  const k = ls.findIndex((x) => x.id === selLin);
  const k0 = Math.max(0, ls.findIndex((x) => x.id === (filaAntes ?? selLin)));
  const l = ls[k];
  const tem = !!c.owned[l.id];
  const at = c.lineages.indexOf(l.id);
  const res = Math.max(0, (c.owned[l.id] ?? 1) - 1);
  const daPosicao = l.position === c.position;
  const usar = tem
    ? [0, 1, 2]
        .filter((i) => i < s.slots.lineages && (at !== 0 || i === 0))
        .map((i) => (at === i ? `<span class="nota">${i ? `No espaço ${i + 1}` : "Principal"}</span>` : `<button class="btn ${i ? "" : "primary"}" data-lset="${i}" data-lid="${l.id}" ${i === 0 && !daPosicao ? `disabled title="A principal precisa ser da sua posição"` : ""}>${i ? `Pôr no espaço ${i + 1}` : "Usar como principal"}</button>`))
        .join("") + (at > 0 ? `<button class="btn" data-lout="${l.id}">Tirar</button>` : "") + `<button class="btn" data-tree="${l.id}">Ver árvore</button>`
    : `<span class="nota">Ainda não é sua. Sai no /giro, no Discord.</span>`;
  const espacos = [0, 1, 2].map((i) => { const x = c.lineages[i] ? getLineage(c.lineages[i]) : null; return x ? `<button class="esp" data-sellin="${x.id}" style="${RVAR(x.rarity)}"><img src="${arte(`mini-${x.id}`)}" alt=""><span>${i ? `Espaço ${i + 1}` : "Principal"}<b>${x.name}</b></span></button>` : `<div class="esp vz">${i < s.slots.lineages ? "" : icon("area-trancada")}<span>Espaço ${i + 1}<b>${i < s.slots.lineages ? "Vazio" : `Nível ${i === 1 ? 10 : 30}`}</b></span></div>`; }).join("");
  // (a principal só sai do lugar quando outra entra)
  return `${topo("Linhagens", `${Object.keys(c.owned).length} de ${ls.length} na coleção`, `<div class="esps">${espacos}</div>`)}
  <div class="cor">${ls[k - 1] ? `<button class="seta" data-sellin="${ls[k - 1].id}" data-seta="a" aria-label="Anterior">${icon("anterior")}</button>` : ""}${ls[k + 1] ? `<button class="seta d" data-sellin="${ls[k + 1].id}" data-seta="p" aria-label="Próxima">${icon("proxima")}</button>` : ""}
    ${ls.map((x, i) => (Math.abs(i - k) > 6 && Math.abs(i - k0) > 5 ? "" : `<button class="cd ${c.owned[x.id] ? "" : "nao"}" data-sellin="${x.id}" data-o="${i - k}" style="${posCarta(i - k0)}" tabindex="${Math.abs(i - k) > 5 ? -1 : 0}" aria-label="${x.name}, ${RARITY_LABEL[x.rarity]}"><img class="fo" src="${arte(`carta-${x.id}`)}" alt=""><img class="mo" src="${arte(`moldura-${x.rarity}`)}" alt=""><b>${x.name}</b></button>`)).join("")}</div>
  <div class="ld" style="${RVAR(l.rarity)}"><div><h2 class="rar">${RARITY_LABEL[l.rarity]}</h2><p>${l.position === "goleiro" ? "Goleiro" : "Linha"}, ${esc(l.style)}</p>${tem ? maestriaLin(l.id, Math.min(MAX_RESONANCE, res)) : ""}</div>
    <dl class="pas">${l.passives.map((p) => `<div><dt>${esc(p.name)}</dt><dd>${esc(p.desc)}</dd></div>`).join("")}<div><dt>Técnicas</dt><dd>${l.techniques.map((t) => esc(t.name)).join(", ")}</dd></div></dl>
    <div class="row">${usar}</div></div>
  <p class="muted">A principal define os tetos dos atributos; as outras dão +1 no teto da especialidade. Trocar devolve os pontos de atributo, de graça.</p>`;
}

/** Maestria da linhagem, próximo marco e Ressonância. */
function maestriaLin(id: string, res: number) {
  const m = S!.progression?.mastery?.find((x) => x.lineage === id);
  const nv = m?.level ?? 1, px = nextMasteryReward(nv), mold = masteryFrame(nv);
  const premioTx = px ? `${px.name}${Object.entries(px.materials).map(([k, q]) => `, ${q}× ${MATERIAL_LABEL[k as MaterialId].toLowerCase()}`).join("")}` : "";
  return `<p class="muted">Maestria <b>${nv}</b>${m?.need ? ` (${num(m.into)} de ${num(m.need)} XP)` : ""}${mold ? `, moldura de ${mold}` : ""}${px ? `<br>Marco no ${px.level}: ${premioTx}` : ""}${res ? `<br>Ressonância ${res}: +${Math.round(res * RESONANCE_MASTERY_STEP * 100)}% de XP de maestria` : ""}</p>`;
}

// ---------- mochila ----------

const gearSlots = (c: Char) => (Object.keys(SLOTS) as GearSlot[]).filter((x) => !SLOTS[x].keeperOnly || c.position === "goleiro");
/** Lado do palco em que cada espaço fica (o Isagi no meio). */
const LADO: Record<"esq" | "dir", GearSlot[]> = { esq: ["faixa", "luvas", "caneleira"], dir: ["munhequeira", "meiao", "chuteira"] };
/** Onde cada peça fica no desenho do Isagi (fração da imagem, que é 2:3). */
const NO_CORPO: Record<GearSlot, [number, number]> = { faixa: [0.42, 0.09], luvas: [0.28, 0.545], caneleira: [0.352, 0.8], munhequeira: [0.722, 0.495], meiao: [0.645, 0.745], chuteira: [0.7, 0.955] };
/** Desenha as setas da caixa de cada peça até o corpo (a caixa muda de lugar conforme a tela). */
function ligarSetas() {
  const cor = document.querySelector<HTMLElement>(".mo-cor");
  const svg = cor?.querySelector("svg"), img = cor?.querySelector<HTMLElement>(":scope > img");
  if (!cor || !svg || !img) return;
  const desenhar = () => {
    const w = cor.clientWidth, h = cor.clientHeight, alt = img.offsetHeight, larg = (alt * 2) / 3;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    cor.querySelectorAll<HTMLElement>("[data-slotgear]").forEach((b) => {
      const sl = b.dataset.slotgear as GearSlot, caixa = b.firstElementChild as HTMLElement, col = b.parentElement!;
      const dir = LADO.dir.includes(sl) ? -1 : 1;
      const x0 = col.offsetLeft + b.offsetLeft + (dir > 0 ? b.offsetWidth + 5 : -5), y0 = col.offsetTop + b.offsetTop + caixa.offsetHeight / 2;
      const x1 = (w - larg) / 2 + NO_CORPO[sl][0] * larg, y1 = h - alt + NO_CORPO[sl][1] * alt;
      const dobra = x0 + (x1 - x0) * 0.4;
      svg.querySelector(`[data-seta-de="${sl}"]`)?.setAttribute("points", `${x0},${y0} ${dobra},${y0} ${x1},${y1}`);
    });
  };
  desenhar();
  new ResizeObserver(desenhar).observe(cor);
}
/** Peça que acabou de ser aprimorada ou equipada (a carta comemora uma vez). */
let pecaUp: { id: string; plus: number } | null = null;
let vestiu: GearSlot | null = null;

/** Efeitos da peça: o número grande e o que ele faz. */
const efeitosPeca = (xs: string[]) => xs.map((x) => { const m = /^([+-]\d+%?) (.+)$/.exec(x); return m ? `<li class="${x.startsWith("-") !== /custo/.test(x) ? "ruim" : ""}"><b>${m[1]}</b><span>${m[2]}</span></li>` : `<li><span>${x}</span></li>`; }).join("");

function bag(c: Char) {
  const s = S!;
  const slots = gearSlots(c);
  const byId = new Map(s.items.map((i) => [i.id, i]));
  if (!selSlot || !slots.includes(selSlot)) selSlot = c.position === "goleiro" ? "luvas" : "chuteira";
  const alvo = selSlot;
  const usando = c.equipped[alvo];
  const itens = s.items.filter((i) => i.slot === alvo).sort((a, b) => Number(b.id === usando) - Number(a.id === usando) || RARS.indexOf(b.rarity) - RARS.indexOf(a.rarity) || b.plus - a.plus);
  if (!itens.some((i) => i.id === selItem)) selItem = itens[0]?.id ?? null;
  const peca = itens.find((i) => i.id === selItem);
  const mats = (Object.entries(c.materials) as [MaterialId, number][]).filter(([, q]) => q > 0);
  const emUso = slots.filter((sl) => c.equipped[sl] && byId.has(c.equipped[sl]!));
  const coluna = (lado: "esq" | "dir") => `<div class="${lado}">${LADO[lado]
    .filter((sl) => slots.includes(sl))
    .map((sl) => {
      const it = c.equipped[sl] ? byId.get(c.equipped[sl]!) : undefined;
      const n = s.items.filter((i) => i.slot === sl).length;
      return `<button class="sl ${it ? "" : "vz"} ${vestiu === sl ? "vestiu" : ""}" data-slotgear="${sl}" style="${it ? RVAR(it.rarity) : ""}" aria-pressed="${alvo === sl}" aria-label="${SLOTS[sl].name}: ${it ? itemName(it) : "vazio"}, ${plural(n, "peça", "peças")}"><span>${icon(slotIcon(sl))}${it?.plus ? `<b>+${it.plus}</b>` : ""}</span><em>${SLOTS[sl].name}</em></button>`;
    })
    .join("")}</div>`;
  return `<div class="moc">
    <section class="mo-pal"><span class="pal-raio" aria-hidden="true"></span>${faiscas(14)}
      <header><h1>Mochila</h1><p><b>${emUso.length}</b> de ${slots.length} peças em uso</p></header>
      <div class="mo-cor">${coluna("esq")}<img src="${arte("mochila-isagi")}" alt="Yoichi Isagi"><svg aria-hidden="true"><defs>${["n", "on"].map((m) => `<marker id="seta-${m}" class="${m}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${m === "on" ? 4.5 : 6}" markerHeight="${m === "on" ? 4.5 : 6}" orient="auto"><path d="M0 0L10 5L0 10Z"/></marker>`).join("")}</defs>${slots.map((sl) => `<polyline data-seta-de="${sl}" class="${alvo === sl ? "on" : ""}" marker-end="url(#seta-${alvo === sl ? "on" : "n"})"/>`).join("")}</svg>${coluna("dir")}</div>
    </section>
    <div class="mo-lado">${saldo()}
      <div class="mo-tira" role="group" aria-label="Trocar de peça">${slots.map((sl) => { const it = c.equipped[sl] ? byId.get(c.equipped[sl]!) : undefined; return `<button data-slotgear="${sl}" class="${it ? "" : "vz"}" style="${it ? RVAR(it.rarity) : ""}" aria-pressed="${alvo === sl}" aria-label="${SLOTS[sl].name}">${icon(slotIcon(sl))}</button>`; }).join("")}</div>
      ${peca ? cartaPeca(c, peca) : `<section class="pc vazia"><div class="pc-ic">${icon(slotIcon(alvo))}</div><div class="pc-tx"><h2>${SLOTS[alvo].name}</h2><p>Nenhuma peça deste tipo. Elas caem nas partidas contra bots e nas cartas do fim de partida.</p></div></section>`}
      ${somaPecas(c, emUso.map((sl) => byId.get(c.equipped[sl]!)!))}
      ${itens.length ? `<section class="prat"><h2>${SLOTS[alvo].name} <small>${plural(itens.length, "peça", "peças")}</small></h2><div>${itens.map((it, i) => `<button class="pz" data-item="${it.id}" aria-pressed="${it.id === selItem}" style="${RVAR(it.rarity)};--i:${i}">${icon(slotIcon(it.slot))}<span><b>${RARITY_LABEL[it.rarity]}${it.plus ? ` +${it.plus}` : ""}</b>${itemStats(it).map(statLabel).join(", ")}</span>${it.id === usando ? `<em>Em uso</em>` : ""}</button>`).join("")}</div></section>` : ""}
      ${massaBloco(c)}
      ${materiaisBloco(mats)}
    </div></div>`;
}

/** Desmontar várias de uma vez: só as peças fora de uso, marcadas uma a uma ou por raridade. */
function massaBloco(c: Char) {
  const emUso = new Set(Object.values(c.equipped));
  const livres = S!.items.filter((i) => !emUso.has(i.id)).sort((a, b) => RARS.indexOf(a.rarity) - RARS.indexOf(b.rarity) || a.slot.localeCompare(b.slot) || a.plus - b.plus);
  // o que saiu da mochila ou foi equipado desmarca sozinho
  for (const id of massa) if (!livres.some((i) => i.id === id)) massa.delete(id);
  if (!livres.length) return "";
  if (!massaAberta) return `<section class="mats"><button class="btn" data-massa="abrir">Desmontar em massa (${plural(livres.length, "peça fora de uso", "peças fora de uso")})</button></section>`;
  const total: Partial<Record<MaterialId, number>> = {};
  for (const it of livres) if (massa.has(it.id)) for (const [m, q] of Object.entries(dismantleYield(it)) as [MaterialId, number][]) total[m] = (total[m] ?? 0) + q;
  const rende = Object.entries(total).map(([m, q]) => `${q} ${MATERIAL_LABEL[m as MaterialId].toLowerCase()}`).join(", ");
  const raridades = [...new Set(livres.map((i) => i.rarity))];
  return `<section class="prat"><h2>Desmontar em massa <small>${massa.size} de ${plural(livres.length, "peça", "peças")}</small></h2>
    <div class="row">${raridades.map((r) => `<button class="btn sm" data-massa="rar" data-rar="${r}">Marcar ${RARITY_LABEL[r].toLowerCase()} (${livres.filter((i) => i.rarity === r).length})</button>`).join("")}<button class="btn sm" data-massa="limpar" ${massa.size ? "" : "disabled"}>Limpar</button></div>
    <div>${livres.map((it, i) => `<button class="pz" data-massa="peca" data-id="${it.id}" aria-pressed="${massa.has(it.id)}" style="${RVAR(it.rarity)};--i:${Math.min(i, 12)}">${icon(slotIcon(it.slot))}<span><b>${RARITY_LABEL[it.rarity]}${it.plus ? ` +${it.plus}` : ""}</b>${SLOTS[it.slot].name}: ${itemStats(it).map(statLabel).join(", ")}</span>${massa.has(it.id) ? `<em>Marcada</em>` : ""}</button>`).join("")}</div>
    <div class="row"><button class="btn danger" data-massa="desmontar" ${massa.size ? "" : "disabled"}>${massaConfirma ? "Confirmar: desmontar" : "Desmontar"} ${plural(massa.size, "peça", "peças")}</button><button class="btn" data-massa="fechar">Fechar</button></div>
    ${massaConfirma ? `<p>As peças marcadas somem e rendem ${rende}.</p>` : ""}
  </section>`;
}

/** Tudo que as peças em uso dão, com o que já bateu no teto. */
function somaPecas(c: Char, usadas: Item[]) {
  const g = gearSummary(usadas);
  const folego = (S!.fx?.folegoRegen ?? g.folegoRegen) + traitStamina(c.traits).regen;
  const li = (v: string, nome: string, obs = "") => `<li><b>${v}</b>${nome}${obs ? `<small>${obs}</small>` : ""}</li>`;
  const linhas = [
    ...(Object.entries(g.gear) as [AttrKey, number][]).map(([k, v]) => li(`+${v}`, `${ATTR_LABEL[k]} nas rolagens`, v >= 2 ? "no teto" : "")),
    folego ? li(`+${Math.min(STAMINA.regenExtraCap, folego)}`, "fôlego por turno", folego >= STAMINA.regenExtraCap ? `no teto, contando talentos e traços${folego > STAMINA.regenExtraCap ? ` (sobram ${folego - STAMINA.regenExtraCap})` : ""}` : `teto +${STAMINA.regenExtraCap}, contando talentos e traços`) : "",
    g.fluxoGanho ? li(`+${g.fluxoGanho}%`, "de Fluxo ganho") : "",
    g.sprintCusto ? li(`${g.sprintCusto > 0 ? "+" : ""}${g.sprintCusto}`, "no custo da corrida") : "",
  ].filter(Boolean);
  return linhas.length ? `<section class="soma"><h2>Peças em uso, somadas</h2><ul>${linhas.join("")}</ul></section>` : "";
}

/** Materiais com o uso de cada um; essência com 5 ou mais ganha o botão de fundir. */
function materiaisBloco(mats: [MaterialId, number][]) {
  if (!mats.length) return `<section class="mats"><h2>Materiais</h2><p class="muted">Nenhum ainda. Partidas, missões e desmontar peças rendem materiais.</p></section>`;
  return `<section class="mats"><h2>Materiais</h2><div>${mats
    .map(([m, q]) => {
      const vira = fuseInto(m);
      return `<div class="mat" title="Vem de: ${MATERIAL_INFO[m].from}">${icon(MATERIAL_ICON[m])}<div><b data-conta="${q}">${num(q)}</b><strong>${MATERIAL_LABEL[m]}</strong><small>${MATERIAL_INFO[m].use}</small>${vira ? `<button class="btn sm" data-fuse="${m}" ${q >= FUSE_COST ? "" : "disabled"}>Fundir ${FUSE_COST} em 1 ${MATERIAL_LABEL[vira].toLowerCase()}</button>` : ""}</div></div>`;
    })
    .join("")}</div></section>`;
}

/** Carta da peça escolhida: efeitos, aprimoramento e o que dá para fazer com ela. */
function cartaPeca(c: Char, it: Item) {
  const on = c.equipped[it.slot] === it.id;
  const up = upgradeCost(it), rf = reforgeCost(it), dm = dismantleYield(it);
  const temMat = c.materials[up.material] ?? 0;
  const max = it.plus >= MAX_PLUS;
  const canUp = !max && c.coins >= up.coins && temMat >= up.qty;
  const canRf = c.coins >= rf.coins && (c.materials.fragmento ?? 0) >= rf.qty;
  const keeperOnly = SLOTS[it.slot].keeperOnly && c.position !== "goleiro";
  const cristais = c.materials.ascensao ?? 0;
  const comCristal = canUp && cristais > 0 && canUseCrystal(it);
  const lp = polishCost(it), lm = polishCost(it, true);
  const lapida = canPolish(it) && it.quality < 100;
  const pode = (x: typeof lp) => lapida && c.coins >= x.coins && (c.materials[x.material] ?? 0) >= x.qty;
  const subiuPeca = pecaUp?.id === it.id && it.plus > pecaUp.plus;
  const preco = (moedas: number, ic: string, q: number) => `<span class="preco">${icon("moeda-jogo")}${num(moedas)} ${icon(ic)}${q}</span>`;
  return `<section class="pc r-${it.rarity} ${subiuPeca ? "subiu" : ""}" style="${RVAR(it.rarity)}">${faiscas(8)}
    <div class="pc-ic"><span class="pal-raio" aria-hidden="true"></span>${icon(slotIcon(it.slot))}${on ? `<em>Em uso</em>` : ""}</div>
    <div class="pc-tx">
      <h2>${SLOTS[it.slot].name} <small>${RARITY_LABEL[it.rarity]}</small>${it.plus ? ` <b>+${it.plus}</b>` : ""}</h2>
      <ul>${efeitosPeca(itemStats(it).map(statLabel))}</ul>
      ${it.unique ? `<p class="pc-un"><b>${UNIQUE_INFO[it.unique].name}</b>${UNIQUE_INFO[it.unique].desc}</p>` : ""}
      <p class="pc-q">Qualidade <b>${it.quality}%</b><span class="xpbar"><span style="width:${it.quality}%"></span></span></p>
    </div>
    <div class="pc-up">
      <div><div class="gomos" title="+${it.plus} de +${MAX_PLUS}">${Array.from({ length: MAX_PLUS }, (_, g) => `<i class="${g < it.plus ? (subiuPeca && g === it.plus - 1 ? "on novo" : "on") : g === it.plus && canUp ? "prox" : ""}"></i>`).join("")}</div>
        <p>${max ? "Aprimoramento completo" : `Chance de aprimorar: <b>${Math.round(upgradeChance(it) * 100)}%</b>${it.fails ? `, já com +${it.fails * 15}% pelas falhas` : ""}.${temMat >= up.qty ? "" : ` Você tem ${num(temMat)} de ${up.qty} em ${MATERIAL_LABEL[up.material].toLowerCase()}.`}${c.coins >= up.coins ? "" : ` Faltam ${num(up.coins - c.coins)} moedas.`}`}</p>${max ? "" : `<p class="pc-gan">${upgradeHint(it)}</p>`}</div>
      <button class="pc-bt ${canUp ? "brilha" : ""}" data-up="${it.id}" ${canUp ? "" : "disabled"}>${max ? "No nível máximo" : `<b>Aprimorar para +${it.plus + 1}</b>${preco(up.coins, MATERIAL_ICON[up.material], up.qty)}`}</button>
      ${comCristal ? `<button class="btn pc-cri" data-up="${it.id}" data-crystal="1">${icon("material-ascensao")}Usar 1 cristal: sucesso garantido (você tem ${num(cristais)})</button>` : ""}
    </div>
    ${it.secondaries.length ? `<div class="pc-up pc-lap"><div><p><b>Lapidar</b> sobe a qualidade em ${POLISH_STEP} pontos. ${polishHint(it)}</p></div>
      ${lapida ? `<div class="row"><button class="btn" data-polish="${it.id}" ${pode(lp) ? "" : "disabled"} title="Você tem ${num(c.materials[lp.material] ?? 0)} ${MATERIAL_LABEL[lp.material].toLowerCase()}">Lapidar +${POLISH_STEP}% ${preco(lp.coins, MATERIAL_ICON[lp.material], lp.qty)}</button>${(c.materials.essencia_mitica ?? 0) > 0 ? `<button class="btn ouro" data-polish="${it.id}" data-mythic="1" ${pode(lm) ? "" : "disabled"}>Direto a 100% ${preco(lm.coins, MATERIAL_ICON[lm.material], lm.qty)}</button>` : ""}</div>` : ""}</div>` : ""}
    <div class="pc-ac">${on ? `<button class="btn" data-unequip="${it.slot}">Guardar</button>` : `<button class="btn branco" data-equip="${it.id}" ${keeperOnly ? "disabled" : ""}>Equipar</button>`}
      <button class="btn danger" data-dismantle="${it.id}">${confirmDismantle ? "Confirmar: desmontar" : "Desmontar"}</button>
      ${confirmDismantle ? `<p>A peça some e rende ${Object.entries(dm).map(([m, q]) => `${q} ${MATERIAL_LABEL[m as MaterialId].toLowerCase()}`).join(" e ")}.</p>` : ""}
      ${it.secondaries.length ? `<details ${reforjaAberta ? "open" : ""}><summary>Reforjar um efeito</summary><div class="row">${it.secondaries.map((st, i) => `<button class="btn" data-reforge="${it.id}" data-index="${i}" ${canRf ? "" : "disabled"}>Trocar ${statLabel(st)} ${preco(rf.coins, "fragmento", rf.qty)}</button>`).join("")}</div></details>` : ""}</div>
  </section>`;
}

// ---------- cliques ----------

document.addEventListener("click", (ev) => {
  const f = S?.ficha;
  if (!f?.foto || !(ev.target as HTMLElement).closest("[data-foto-ajuste]")) return;
  abrirRecorte({
    src: `/api/site/foto?inteira=1&v=${f.id}-${f.foto.v}`,
    atual: f.foto.pos,
    salvar: async (crop) => !!(await act({ type: "photoCrop", crop }, crop ? "Foto ajustada" : "Foto no automático"))?.ok,
  });
});

document.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-reveal],[data-wkflip],[data-wkflipall],[data-shsub],[data-shop],[data-pass],[data-pir],[data-prola],[data-wk],[data-pack],[data-packm],[data-goto],[data-tact],[data-fact],[data-foco],[data-traco],[data-flowsel],[data-slotgear],[data-sellin],[data-tab],[data-act],[data-step],[data-spend],[data-lin],[data-node],[data-buy],[data-tech],[data-lset],[data-lout],[data-tree],[data-item],[data-equip],[data-unequip],[data-up],[data-polish],[data-fuse],[data-reforge],[data-dismantle],[data-massa]");
  if (!el || !S) return;
  const d = el.dataset;
  const c = S.char!;
  if (d.reveal) {
    if (ev.target !== el && el.tagName !== "BUTTON") return;
    reveal = null;
    render();
    return;
  }
  // fecha confirmações clicando fora ou em Cancelar (sem fechar ao clicar dentro do cartão)
  const closing = (v: string | undefined) => v === "cancel" && (ev.target === el || el.tagName === "BUTTON");
  if (d.pass || d.wk || d.packm) {
    if (closing(d.pass) || closing(d.wk) || closing(d.packm)) { passAsk = false; wkAsk = null; wkReset = null; packAsk = null; render(); return; }
    if (d.pass === "cancel" || d.wk === "cancel" || d.packm === "cancel") return;
  }
  if (d.goto === "pacotes") { passAsk = false; wkAsk = null; tab = "shards"; shardSub = "geral"; location.hash = "pacotes"; render(); document.getElementById("pacotes")?.scrollIntoView({ behavior: "smooth" }); return; }
  if (d.pass === "ask") { passAsk = true; render(); return; }
  if (d.pass === "buy") return void guarded({ type: "passBuy", season: d.season }, "Passe Premium ativado!", (j) => { passAsk = false; if (j.unlocked) toast(`Passe Premium ativo! ${j.unlocked} recompensa(s) premium liberada(s).`); });
  if (d.pass === "claim") return void guarded({ type: "passClaim", level: Number(d.level), track: d.track }, undefined, (j) => toast(`${j.claimed?.[0]?.label ?? "Recompensa"} é seu!${j.claimed?.[0]?.note ? ` (${j.claimed[0].note})` : ""}`));
  if (d.pass === "claimAll") {
    const ganhos = S.pass.levels.flatMap((l) => [l.premium, l.free]).filter((x) => x.state === "disponivel" && x.reward).map((x) => premio(x.reward!));
    return void guarded({ type: "passClaimAll" }, undefined, (j) => {
      // junta o que é igual (400 moedas em vez de 4 cartas de 100)
      const soma = new Map<string, (typeof ganhos)[number]>();
      for (const g of ganhos) { const v = soma.get(g.nome); if (v && v.qtd !== null && g.qtd !== null) v.qtd += g.qtd; else soma.set(v ? `${g.nome}${soma.size}` : g.nome, { ...g }); }
      reveal = { title: plural(j.claimed?.length ?? ganhos.length, "recompensa resgatada", "recompensas resgatadas"), cards: [...soma.values()].slice(0, 10).map((g) => ({ name: g.qtd === null ? g.nome : num(g.qtd), sub: g.qtd === null ? RARITY_LABEL[g.rar] : g.nome, rarity: g.rar as Rarity, icone: g.icone })) };
    });
  }
  if (d.pir) { irNivel(Number(d.pir)); return; }
  if (d.prola) { rolarTrilha(Number(d.prola)); return; }
  if (d.wkflipall) {
    flipAll(S!.weekly, () => {
      menu();
      const n = hiddenCount(S!.weekly), sb = document.querySelector(".subtabs .badge");
      if (sb) { if (n) sb.textContent = String(n); else sb.remove(); }
    });
    return;
  }
  if (d.wkflip) {
    flipCard(d.wkflip, S.weekly);
    // o que falta revelar baixa na hora no menu e na sub-aba
    menu();
    const n = hiddenCount(S.weekly), sb = document.querySelector(".subtabs .badge");
    if (sb) { if (n) sb.textContent = String(n); else sb.remove(); }
    return;
  }
  if (d.shsub) {
    shardSub = d.shsub === "semanal" ? "semanal" : "geral";
    tab = "shards";
    location.hash = shardSub === "semanal" ? "loja-semanal" : "shards";
    render();
    if (d.gotoCol) document.getElementById("colecao")?.scrollIntoView({ behavior: "smooth" });
    else window.scrollTo({ top: 0 });
    return;
  }
  if (d.wk === "ask") { wkAsk = d.offer ?? null; render(); return; }
  if (d.wk === "buy") return void guarded({ type: "weeklyBuy", offer: d.offer }, undefined, (j) => { wkAsk = null; toast(`${getCosmetic(j.bought)?.name ?? "Visual"} comprado! ${j.equipped ? "Já está equipado." : "Equipe em Sua coleção."}`); });
  if (d.wk === "resetAsk") return void guarded({ type: "weeklyResetPreview" }, undefined, (j) => { wkReset = j.preview ?? null; });
  if (d.wk === "reset") return void guarded({ type: "weeklyReset", rotation: Number(d.rotation) }, undefined, (j) => { wkReset = null; toast(`Rotação resetada (#${j.reset?.prev} → #${j.reset?.next}).`); });
  if (d.pack && !d.packm) { packAsk = d.pack; render(); return; }
  if (d.packm === "pay") return void startCheckout(d);
  if (d.shop) {
    if (d.shop === "equip") return void act({ type: "premiumEquip", id: d.id }, "Visual equipado");
    if (d.shop === "unequip") return void act({ type: "premiumUnequip", kind: d.kind }, "Visual tirado");
    return;
  }
  if (d.tact === "rerollask") { regiroAsk = d.id ?? null; render(); return; }
  if (d.tact === "rerollno") { regiroAsk = null; render(); return; }
  if (d.tact === "reroll" || d.tact === "rerollpay")
    return void guarded({ type: "traitReroll", slot: Number(d.slot), paid: d.tact === "rerollpay" }, undefined, (j) => {
      regiroAsk = null;
      if (j.roll?.rarity === "mitica") return toast("Traço Mítico! Escolha 1 de 3 no Discord: /perfil, botão Traços.");
      const t = getTrait(j.roll?.trait ?? "");
      if (t) {
        selTraco = t.id;
        toast(`Novo traço: ${t.name} (${RARITY_LABEL[t.rarity]})`);
      }
    });
  if (d.tact === "buy") return void guarded({ type: "traitBuySlot" }, "Espaço aberto! Gire o traço no Discord, em /perfil.");
  if (d.tact === "test") return void act({ type: "testTrait", slot: Number(d.slot), id: d.id ?? null }, d.id ? "Traço colocado" : "Traço tirado");
  if (d.fact === "starter") return void act({ type: "flowStarter", id: d.id }, "Flow inicial escolhido!");
  if (d.fact === "equip") return void act({ type: "flowEquip", id: d.id }, "Flow equipado");
  if (d.fact === "unequip") return void act({ type: "flowEquip", id: null }, "Flow tirado");
  if (d.fact === "rollfree") return void guarded({ type: "flowRoll", count: 1, free: true }, undefined);
  if (d.fact === "roll1") return void guarded({ type: "flowRoll", count: 1 }, undefined);
  if (d.fact === "roll10") return void guarded({ type: "flowRoll", count: 10 }, undefined);
  if (d.foco) { foco = d.foco as typeof foco; render(); return; }
  if (d.flowsel) {
    selFlow = d.flowsel;
    render();
    verPalco();
    return;
  }
  if (d.traco) {
    selTraco = d.traco;
    render();
    verPalco();
    return;
  }
  if (d.slotgear) { selSlot = d.slotgear as GearSlot; selItem = null; confirmDismantle = false; reforjaAberta = false; render(); if (celular() && el.closest(".mo-cor")) document.querySelector(".mo-tira")?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (d.sellin) { selLin = d.sellin; render(); return; }
  if (d.tab) {
    tab = d.tab as Tab;
    if (tab === "shards") shardSub = "geral";
    if (tab === "guias") setGuideRoute("guias");
    if (d.abrir) { selSlot = d.abrir as GearSlot; selItem = null; }
    location.hash = tab;
    render();
    return;
  }
  if (d.act === "menu") { fecharFolha(); abrirMenu(!document.body.classList.contains("menu-on")); return; }
  if (d.act === "fecharFolha") { abrirMenu(false); fecharFolha(); return; }
  if (d.act === "sair") { abrirMenu(false); void fetch("/api/site/sair", { method: "POST" }).then(() => loginScreen()); return; }
  if (d.act === "autoAttrs") return void act({ type: "autoAttrs", on: !c.autoAttrs });
  if (d.act === "resetAttrs") return void act({ type: "resetAttrs" }, "Pontos devolvidos");
  if (d.act === "autoTree") return void act({ type: "autoTree", on: !c.autoTree });
  if (d.act === "resetTree") return void act({ type: "resetTree" }, "Árvore refeita");
  if (d.act === "saveLoadout") return void salvarMontagem();
  if (d.act === "cancelLoadout") { draft = null; render(); return; }
  if (d.step) { attrStep = Number(d.step); render(); return; }
  if (d.spend) {
    subiu = { attr: d.spend as AttrKey, de: c.attrs[d.spend as AttrKey] };
    return void act({ type: "spend", attr: d.spend, n: attrStep }).finally(() => (subiu = null));
  }
  if (d.lin) { treeLin = d.lin; selNode = null; render(); return; }
  if (d.buy) {
    const id = d.buy;
    return void guarded({ type: "buy", node: id }, "Liberada!", () => { novoNo = id; setTimeout(() => (novoNo = null), 700); });
  }
  if (d.node) { selNode = d.node; render(); abrirFolha(".dt"); return; }
  if (d.tech) return toggleTech(d.tech);
  if (d.lset) return void act({ type: "lineage", slot: Number(d.lset), id: d.lid }, "Linhagem trocada");
  if (d.lout) return void act({ type: "lineage", slot: c.lineages.indexOf(d.lout), id: null }, "Linhagem tirada");
  if (d.tree) { treeLin = d.tree; tab = "arvore"; location.hash = tab; selNode = null; render(); return; }
  if (d.equip) {
    vestiu = S.items.find((i) => i.id === d.equip)?.slot ?? null;
    return void act({ type: "equip", item: d.equip }, "Equipado").finally(() => (vestiu = null));
  }
  if (d.unequip) return void act({ type: "unequip", slot: d.unequip }, "Desequipado");
  if (d.up) {
    pecaUp = { id: d.up, plus: S.items.find((i) => i.id === d.up)?.plus ?? 0 };
    return void act({ type: "upgrade", item: d.up, crystal: d.crystal === "1" }).finally(() => (pecaUp = null));
  }
  if (d.polish) return void act({ type: "polish", item: d.polish, mythic: d.mythic === "1" });
  if (d.fuse) return void act({ type: "fuse", from: d.fuse }, "Essência fundida");
  if (d.reforge) reforjaAberta = true;
  if (d.reforge) return void act({ type: "reforge", item: d.reforge, index: Number(d.index) }, "Efeito reforjado");
  if (d.massa) {
    if (d.massa === "desmontar") {
      if (!massaConfirma) { massaConfirma = true; render(); return; }
      const items = [...massa];
      massaConfirma = false;
      massa.clear();
      selItem = null;
      return void act({ type: "dismantleMany", items }, "Desmontado: materiais na mochila");
    }
    massaConfirma = false;
    if (d.massa === "abrir") massaAberta = true;
    if (d.massa === "fechar") { massaAberta = false; massa.clear(); }
    if (d.massa === "limpar") massa.clear();
    if (d.massa === "rar") for (const it of S.items) { if (it.rarity === d.rar && !Object.values(c.equipped).includes(it.id)) massa.add(it.id); }
    if (d.massa === "peca" && !massa.delete(d.id!)) massa.add(d.id!);
    render();
    return;
  }
  if (d.dismantle) {
    if (!confirmDismantle) { confirmDismantle = true; render(); return; }
    confirmDismantle = false;
    selItem = null;
    return void act({ type: "dismantle", item: d.dismantle }, "Desmontado: materiais na mochila");
  }
  if (d.item) { selItem = d.item; confirmDismantle = false; reforjaAberta = false; render(); return; }
});

addEventListener("hashchange", () => {
  const h = location.hash.slice(1);
  if (isGuideHash(h)) {
    setGuideRoute(h);
    tab = "guias";
    if (S) render();
    else anonGuides();
    window.scrollTo({ top: 0 });
    return;
  }
  const nova = abaDoHash(h || "inicio");
  if (!S) { if (tab === "guias") { tab = nova ?? "inicio"; loginScreen(); } return; }
  if (!nova) return;
  const sub = h === "loja-semanal" ? "semanal" : "geral";
  if (nova === tab && (nova !== "shards" || sub === shardSub)) return;
  tab = nova;
  shardSub = sub;
  render();
});

bindGuides(toast);
// prévia dos visuais no jogador da conta (loja semanal, compra e coleção)
bindTryOn(() => (S?.char ? { photo: photoUrl(), name: S.char.name } : null), getCosmetic);
document.addEventListener("click", (ev) => {
  if ((ev.target as HTMLElement).closest("[data-anon='entrar']")) { tab = "inicio"; window.history.replaceState(null, "", "#inicio"); loginScreen(); }
});

addEventListener("keydown", (e) => {
  // setas passam as cartas de linhagem
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && S?.char && tab === "linhagens") document.querySelector<HTMLElement>(`[data-seta="${e.key === "ArrowLeft" ? "a" : "p"}"]`)?.click();
  if (e.key === "Escape" && (reveal || passAsk || wkAsk || wkReset || packAsk) && !busy) { reveal = null; passAsk = false; wkAsk = null; wkReset = null; packAsk = null; render(); }
});

/** Ação com trava: enquanto o servidor não responde, os botões ficam desligados (o servidor também recusa repetição). */
async function guarded(body: Record<string, unknown>, okMsg: string | undefined, onOk?: (j: any) => void) {
  if (busy) return;
  busy = true;
  render();
  try {
    const j = await act(body, okMsg);
    if (j?.ok) onOk?.(j);
  } finally {
    busy = false;
    render();
  }
}

/** Pacote de Shards: cria o pedido no servidor (confere pacote, preço e moeda) e vai para o checkout. */
async function startCheckout(d: DOMStringMap) {
  if (busy) return;
  busy = true;
  render();
  try {
    const r = await fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: JSON.stringify({ type: "orderCreate", pack: d.pack, method: d.method, priceCents: Number(d.price), shards: Number(d.shards) }) });
    const j = await r.json();
    if (j.state) S = normalize(j.state);
    if (j.ok && j.checkout) {
      location.href = j.checkout;
      return;
    }
    toast(j.error ?? "Não deu", "bad");
    packAsk = null;
  } catch {
    toast("Erro de conexão. Nada foi cobrado.", "bad");
  } finally {
    busy = false;
    render();
  }
}

/** Se o palco saiu da tela (telas baixas e celular), volta até ele. */
function verPalco() {
  if (celular()) return abrirFolha(".palco");
  const p = document.querySelector<HTMLElement>(".palco");
  if (p && p.getBoundingClientRect().bottom < 120) p.scrollIntoView({ behavior: "smooth", block: "start" });
}

// vitrine que vira com a página aberta: busca a nova e acende o "!" no menu
setInterval(() => {
  const fim = S?.weekly.rotation?.endsAt;
  if (!S?.char || !fim || Date.now() < fim + 2000 || busy || document.hidden) return;
  void fetch("/api/site/state", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || busy) return;
      const antes = S!.weekly.rotation?.id;
      S = normalize(j);
      if (S.weekly.rotation?.id === antes) return;
      toast("A vitrine da loja foi renovada!");
      if (!passAsk && !wkAsk && !wkReset && !packAsk && !draft) render();
      else menu();
    })
    .catch(() => {});
}, 30_000);

// contagens regressivas (fim da temporada, próximo giro) sem redesenhar a página
setInterval(() => {
  document.querySelectorAll<HTMLElement>("[data-until]").forEach((el) => (el.textContent = left(Number(el.dataset.until) - Date.now())));
}, 30_000);

// pedido de Shards pendente: atualiza o saldo e o status sozinho depois da aprovação
setInterval(() => {
  if (!S || tab !== "shards" || busy || document.hidden || !S.premium.orders.some((o) => o.status === "pendente")) return;
  void fetch("/api/site/state", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || busy) return;
      const before = S!.premium.balance;
      S = normalize(j);
      if (S.premium.balance > before) toast(`+${num(S.premium.balance - before)} Ego Shards creditados!`);
      if (!passAsk && !wkAsk && !wkReset && !packAsk) render();
    })
    .catch(() => {});
}, 8_000);

// o que muda no Discord ou numa partida aparece sozinho: confere a cada 10 s com a aba à vista, e na hora em que ela volta
let conferindo = false;
async function conferir() {
  const parado = () => !busy && !enviando.size && !draft && !passAsk && !wkAsk && !wkReset && !packAsk && !reveal && !confirmDismantle && !massaConfirma && !(document.activeElement instanceof HTMLInputElement);
  if (conferindo || !S?.char || document.hidden || !parado()) return;
  conferindo = true;
  try {
    const r = await fetch("/api/site/versao", { cache: "no-store" });
    if (!r.ok || (await r.json()).v === S.v) return;
    const j = await fetch("/api/site/state", { cache: "no-store" });
    if (!j.ok) return;
    const novo = await j.json();
    // o jogador pode ter clicado enquanto isso: fica para a próxima
    if (!parado()) return;
    S = normalize(novo);
    render();
  } catch {
    /* sem rede: tenta de novo na próxima */
  } finally {
    conferindo = false;
  }
}
setInterval(() => void conferir(), 10_000);
document.addEventListener("visibilitychange", () => void conferir());
addEventListener("focus", () => void conferir());

tab = abaDoHash(initialHash) ?? "inicio";
if (tab === "guias") setGuideRoute(initialHash);
void load();
