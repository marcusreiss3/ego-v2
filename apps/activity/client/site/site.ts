// Portal do EGO (fase 10): perfil (visão geral e missões), árvore de habilidades, montagem, linhagens, mochila e Ego Shards (saldo, loja de visuais, pacotes de apoio).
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
  TRAIT_SLOT_COST,
  flowBuffText,
  flowOdds,
  getFlow,
  getTrait,
  traitsOf,
  staminaMax,
  staminaRegen,
  starterFlows,
  traitOdds,
  traitStamina,
  type FlowDef,
  type Rarity,
  type TraitDef,
  MATERIAL_LABEL,
  MAX_PLUS,
  RP_CONFIG,
  SLOTS,
  UNIQUE_INFO,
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
  type MissionDef,
  type TechDef,
  type TechLevel,
  type TreeNode,
  SHARD_FAQ,
  SHARD_SOURCES,
  getCosmetic,
  type ShardSourceId,
} from "@ego/content";
import { MATERIAL_ICON, RARITY_LABEL, icon, rarityIcon, slotIcon } from "../icons";
import { ATTR_COLOR, ATTR_GLYPH, glyph } from "./glyphs";
import { bindGuides, guidesTab, isGuideHash, setGuideRoute } from "./guides";
import { bindTryOn, hideTryOn } from "./tryon";
import { bindMarket, collectionSection, flipCard, hiddenCount, left, packModal, packsSection, passBuyModal, passCard, passTab, resetModal, weeklyBuyModal, weeklyTab, weeklyTeaser, type PassView, type StorePremium, type WeeklyView } from "./store";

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
  traitPending: { choices: string[] } | null;
  flows: { owned: Record<string, number>; equipped: string | null };
  testMode?: boolean;
};
type State = {
  user: string;
  char: Char | null;
  caps: Record<AttrKey, number>;
  attrPoints: number;
  respecCost: number;
  xpNeed: number;
  techPoints: { total: number; free: number };
  treeResetCost: number;
  slots: { lineages: number; actives: number; awakening: boolean };
  items: Item[];
  matches: { id: number; mode: string; team: string; xp: number; winner: string; createdAt: number }[];
  shards: { balance: number; history: { delta: number; balance: number; reason: string; createdAt: number }[] };
  ficha: { id: number; age: number; sex: string; appearance: { character: string; work: string }; hasImage: boolean } | null;
  progression: Progression | null;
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
type MissionRow = { missionId: string; goal: number; progress: number; xp: number; coins: number; materials: Partial<Record<MaterialId, number>>; completedAt: number | null; def: MissionDef };
type MissionPeriodView = { key: string; missions: MissionRow[]; bonus: MissionRow; done: number };
type Progression = {
  attrs: { spent: number; byAttr: Record<AttrKey, { spent: number; trained: number; stored: number; effective: number; cap: number }> };
  missions: { daily: MissionPeriodView; weekly: MissionPeriodView };
  rpGoal: { day: string; xp: number; blocks: number; goal: number; completed: boolean; maxXp: number };
};

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const ATTR_ICON: Record<AttrKey, string> = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };
const RVAR = (r: string) => `--rar: var(--${r})`;

let S: State | null = null;
type Tab = "perfil" | "tracos" | "arvore" | "montagem" | "linhagens" | "mochila" | "shards" | "guias";
const initialHash = location.hash.slice(1) || "perfil";
let tab: Tab = (initialHash === "missoes" || initialHash === "passe" ? "perfil" : initialHash === "pacotes" || initialHash === "loja-semanal" ? "shards" : isGuideHash(initialHash) ? "guias" : initialHash) as Tab;
if (tab === "guias") setGuideRoute(initialHash);
/** Exercício "ver a árvore" do /tutorial já enviado nesta visita. */
let tutorialArvoreSent = false;
let profSub: "geral" | "missoes" | "passe" = initialHash === "missoes" ? "missoes" : initialHash === "passe" ? "passe" : "geral";
/** Sub-aba de Shards: visão geral (saldo, pacotes, coleção) ou a loja semanal. */
let shardSub: "geral" | "semanal" = initialHash === "loja-semanal" ? "semanal" : "geral";
/** Última tela desenhada com a loja semanal: re-render na mesma tela não repete as animações de entrada. */
let mkShownKey = "";
let flowOpen = false;
/** Resultado de giro para revelar (traço ou Flow). */
let reveal: { title: string; cards: { name: string; sub: string; rarity: Rarity; glyph: string; dup?: boolean }[] } | null = null;
let bgTab: string | null = null;
let photoFailed = false;
let treeLin: string | null = null;
let selNode: string | null = null;
let selItem: string | null = null;
let draft: string[] | null = null;
let confirmDismantle = false;
/** Pedido em andamento (trava o botão: clique duplo não manda duas compras). */
let busy = false;
/** Confirmações abertas: compra do premium, oferta da loja semanal, reset da rotação, pacote. */
let passAsk = false;
let wkAsk: string | null = null;
let wkReset: { rotationId: number; accounts: number } | null = null;
let packAsk: string | null = null;
/** Perfil → Passe: bloco de 10 níveis aberto e filtro "só resgatáveis". */
let passBlock = -1;
let passOnly = false;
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
    st.char.flows ??= { owned: {}, equipped: null };
  }
  return st;
}

function fatal(msg: string) {
  $("#app").innerHTML = `<div class="login card">${icon("area-trancada", "ico xl")}<h2 style="justify-content:center">Não deu para abrir o portal</h2><p class="muted">${esc(msg)}</p><button class="btn primary" style="justify-self:center" onclick="location.reload()">Tentar de novo</button></div>`;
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

async function act(body: Record<string, unknown>, okMsg?: string): Promise<any> {
  const r = await fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: JSON.stringify(body) });
  if (r.status === 401) return loginScreen();
  const j = await r.json();
  if (j.ok) showReveal(body.type as string, j);
  if (j.state) S = normalize(j.state);
  if (!j.ok) toast(j.error ?? "Não deu", "bad");
  else if (body.type === "upgrade") toast(j.success ? "Aprimorado!" : `Falhou (${Math.round((j.chance ?? 0) * 100)}%) — a garantia subiu`, j.success ? "good" : "bad");
  else if (okMsg) toast(okMsg, "good");
  render();
  return j;
}

/** Monta a revelação a partir do resultado do servidor. */
function showReveal(type: string, j: any) {
  if ((type === "traitRoll" || type === "traitBuySlot") && j.roll) {
    if (j.roll.rarity === "mitica") reveal = { title: "TRAÇO MÍTICO!", cards: j.roll.choices.map((id: string) => traitCard(getTrait(id)!)) };
    else reveal = { title: "Novo traço", cards: [traitCard(getTrait(j.roll.trait)!)] };
  }
  if (type === "flowRoll" && j.results) reveal = { title: j.results.length > 1 ? "Giro de Flow ×10" : "Giro de Flow", cards: j.results.map((x: { id: string; duplicate: boolean }) => ({ ...flowCardData(getFlow(x.id)!), dup: x.duplicate })) };
}
const traitCard = (t: TraitDef) => ({ name: t.name, sub: RARITY_LABEL[t.rarity], rarity: t.rarity, glyph: ATTR_GLYPH[t.focus] });
const flowCardData = (f: FlowDef) => ({ name: f.name, sub: `${RARITY_LABEL[f.rarity]} · ${ATTR_LABEL[f.attr]}`, rarity: f.rarity, glyph: "flow" });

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
  $("#nav").innerHTML = "";
  $("#me").innerHTML = "";
  $("#app").innerHTML = `
    <div class="login card">
      ${icon("check-in", "ico xl")}
      <h2 style="justify-content:center">Entrar no portal</h2>
      ${err ? `<p style="color:var(--bad)">O link expirou ou já foi usado. Peça outro.</p>` : ""}
      <p class="muted">No Discord, use o comando <code>/site</code> e clique em <b>Abrir o portal</b>. O link é pessoal e vale por 10 minutos.</p>
      <p><a class="btn" href="#guias" style="text-decoration:none">${glyph("guia", "gl sm")}Ver os guias sem entrar</a></p>
      ${local ? `<form id="dev" class="row" style="justify-content:center"><input name="nome" placeholder="Nome de teste" style="background:var(--bg2);border:1px solid var(--line);border-radius:9px;padding:8px 10px;color:var(--text)"><button class="btn">Entrar (teste local)</button></form>` : ""}
    </div>`;
  const f = document.getElementById("dev") as HTMLFormElement | null;
  if (f) f.onsubmit = (e) => { e.preventDefault(); location.href = `/site/dev?nome=${encodeURIComponent(new FormData(f).get("nome") as string || "Dev")}`; };
}

/** Guias sem login: cabeçalho mínimo (logo, aba Guias e Entrar) e a central. */
function anonGuides() {
  S = null;
  $("#logo").innerHTML = `${glyph("bola", "gl")}E<span>G</span>O`;
  $("#nav").innerHTML = `<button class="on">${glyph("guia", "gl sm")}Guias</button>`;
  $("#me").innerHTML = `<button class="ghost" data-anon="entrar">Entrar</button>`;
  setBg("guias", 0);
  $("#app").innerHTML = guidesTab();
}

// ---------- textos de regra ----------

const TAG: Record<string, string> = { chute: "chute", cabecada: "cabeçada", passe: "passe", cruzamento: "cruzamento", drible: "drible", desarme: "desarme", interceptacao: "interceptação", bloqueio: "bloqueio", aereo: "disputa aérea", defesa_gk: "defesa do goleiro", protecao: "proteção", qualquer: "qualquer rolagem" };
const STATUS: Record<string, string> = { caido: "Caído", desequilibrado: "Desequilibrado", fora_posicao: "Fora de posição", marcado: "Marcado", humilhado: "Humilhado", embalado: "Embalado", em_fluxo: "Em Fluxo", protegendo: "Protegendo" };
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

const KIND: Record<string, string> = { acao: "Técnica de ação", apoio: "Técnica de apoio", reacao: "Reação armada", despertar: "Despertar" };

function techRules(t: TechDef, lvl?: TechLevel): string[] {
  const lines = [`Custa <b>${lvl?.cost ?? t.cost}</b> de fôlego · recarga <b>${lvl?.cooldown ?? t.cooldown}</b> turno(s)`];
  if (t.base && t.base !== "nenhuma") lines.push(`Usa a jogada de <b>${t.base}</b>`);
  if (t.target && t.target !== "nenhum") lines.push(`Alvo: ${t.target}${t.range ? ` a até ${t.range} casas` : ""}`);
  if (t.trigger) lines.push(`Dispara sozinha: ${t.trigger.replace(/_/g, " ")}`);
  lines.push(...t.effects.map(effectText));
  return lines;
}

// ---------- cabeçalho ----------

const TABS: [Tab, string, string][] = [
  ["perfil", "Perfil", "nivel"],
  ["tracos", "Traços & Flow", "traco"],
  ["arvore", "Árvore", "arvore"],
  ["montagem", "Montagem", "montagem"],
  ["linhagens", "Linhagens", "linhagem"],
  ["mochila", "Mochila", "mochila"],
  ["shards", "Shards", "shard"],
  ["guias", "Guias", "guia"],
];

/** Foto: imagem da ficha; sem ela, o avatar do Discord (o servidor redireciona). Servidor antigo: tenta mesmo assim. */
const photoUrl = () => (!S || photoFailed ? null : S.ficha?.hasImage || S.avatar || S.api === undefined ? `/api/site/foto?v=${S.ficha?.id ?? 0}` : null);

// ---------- fundo com personagens ----------

const PORTRAITS = ["isagi", "rin", "bachira", "nagi", "barou", "chigiri", "reo", "kunigami", "aiku", "gagamaru"];
const BG_SETS: Record<string, [string[], string[]]> = {
  perfil: [["isagi", "rin", "bachira"], ["nagi", "reo"]],
  tracos: [["rin", "nagi", "aiku"], ["isagi", "barou"]],
  arvore: [["bachira", "chigiri", "kunigami"], ["rin", "reo"]],
  montagem: [["barou", "isagi", "reo"], ["chigiri", "nagi"]],
  linhagens: [["nagi", "kunigami", "gagamaru"], ["bachira", "aiku"]],
  mochila: [["chigiri", "barou", "rin"], ["isagi", "kunigami"]],
  shards: [["reo", "aiku", "bachira"], ["barou", "gagamaru"]],
  guias: [["isagi", "nagi", "chigiri"], ["rin", "kunigami"]],
};
function setBg(t: string, lv: number) {
  if (bgTab === t) return;
  bgTab = t;
  const [r, l] = BG_SETS[t] ?? [PORTRAITS.slice(0, 3), PORTRAITS.slice(3, 5)];
  const pn = (ids: string[]) => ids.map((id) => `<div class="pn"><img src="/portraits/${id}.png" alt="" loading="lazy" onerror="this.parentElement.remove()"></div>`).join("");
  $("#bgArt").innerHTML = `<div class="panels l">${pn(l)}</div><div class="panels r">${pn(r)}</div><div class="big-num">${lv}</div>`;
}

function header(c: Char) {
  $("#nav").innerHTML = TABS.map(([k, l, ic]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""} ${k === "shards" ? "prem" : ""}">${glyph(ic, "gl sm")}${l}${k === "tracos" && tracosPending(c) ? ` <span class="badge-dot">!</span>` : ""}</button>`).join("");
  $("#logo").innerHTML = `${glyph("bola", "gl")}E<span>G</span>O`;
  const l = getLineage(c.lineages[0]);
  const ph = photoUrl();
  $("#me").innerHTML = `
    <div class="me-id" style="${l ? RVAR(l.rarity) : ""}">
      <span class="me-av">${ph ? `<img src="${ph}" alt="" data-photo>` : l ? icon(rarityIcon(l.rarity), "ico sm") : ""}</span>
      <div><b>${esc(c.name)}</b><small>Nível ${c.level}${l ? ` · ${l.name}` : ""}</small></div>
    </div>
    <span class="chip hide-sm" title="Moedas">${icon("moeda-jogo", "ico xs")}${num(c.coins)}</span>
    <button class="chip prem" data-tab="shards" title="Ego Shards">${icon("moeda-premium", "ico xs")}${num(S!.premium.balance)}</button>
    <button class="ghost" data-act="sair">Sair</button>`;
}

// ---------- telas ----------

function render() {
  if (S && !S.char && tab === "guias") {
    $("#app").innerHTML = guidesTab();
    return;
  }
  if (!S?.char) {
    $("#app").innerHTML = `<div class="login card">${icon("check-in", "ico xl")}<p>Você ainda não tem ficha. Use <b>/ficha</b> no Discord.</p></div>`;
    return;
  }
  header(S.char);
  const c = S.char;
  setBg(tab, c.level);
  const stale = S.api === undefined
    ? `<div class="stale">${glyph("alvo", "gl sm")}<span>O servidor do portal está numa versão antiga (foto, Traços e Flow não aparecem). Pare e rode de novo <code>corepack pnpm dev</code>.</span></div>`
    : "";
  // exercício "Explore sua build" do /tutorial: abrir a Árvore aqui conta (uma vez por visita, sem recarregar a tela)
  if (tab === "arvore" && !tutorialArvoreSent) {
    tutorialArvoreSent = true;
    void fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: JSON.stringify({ type: "tutorialMark", check: "arvore" }) }).catch(() => {});
  }
  const html = tab === "guias" ? guidesTab() : tab === "perfil" ? profile(c) : tab === "tracos" ? tracosTab(c) : tab === "arvore" ? tree(c) : tab === "montagem" ? loadout(c) : tab === "linhagens" ? lineagesTab(c) : tab === "shards" ? shardsTab() : bag(c);
  const modals =
    (passAsk ? passBuyModal(S.pass, busy) : "") +
    (wkAsk && tab === "shards" ? weeklyBuyModal(S.weekly, wkAsk, S.premium.balance, busy, !!S.weekly.offers.find((o) => o.id === wkAsk && S!.premium.equipped[o.def.kind])) : "") +
    (wkReset && tab === "shards" ? resetModal(S.weekly, wkReset, busy) : "") +
    (packAsk && tab === "shards" ? packModal(S.premium, packAsk, busy) : "");
  hideTryOn();
  $("#app").innerHTML = stale + html + (reveal ? revealModal() : "") + modals;
  const mkKey = tab === "shards" && shardSub === "semanal" ? `semanal:${S.weekly.rotation?.id ?? 0}` : "";
  if (mkKey) bindMarket(mkKey === mkShownKey);
  else bindMarket(false);
  mkShownKey = mkKey;
  // foto quebrada (ficha sem imagem válida): cai para o desenho e não tenta de novo
  document.querySelectorAll<HTMLImageElement>("img[data-photo]").forEach((img) =>
    img.addEventListener("error", () => { if (!photoFailed) { photoFailed = true; render(); } }, { once: true }),
  );
}

const MODE_LABEL = (m: string) => (/^\dv\d$/.test(m) ? m.replace("v", " × ") : m);
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);

function ago(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "ontem" : d < 30 ? `há ${d} dias` : new Date(ms).toLocaleDateString("pt-BR");
}

/** Silhueta para quando a ficha não tem imagem. */
const SILHOUETTE = `<svg viewBox="0 0 100 120" fill="currentColor" aria-hidden="true"><circle cx="50" cy="34" r="20"/><path d="M12 118c0-24 17-42 38-42s38 18 38 42z"/></svg>`;

function profile(c: Char) {
  const p = S!.progression;
  const daily = p?.missions.daily;
  const weekly = p?.missions.weekly;
  const misDone = (daily?.done ?? 0) + (weekly?.done ?? 0);
  const misTotal = (daily?.missions.length ?? 0) + (weekly?.missions.length ?? 0);
  return `
  <div class="subtabs" role="tablist">
    <button class="${profSub === "geral" ? "on" : ""}" data-sub="geral">${icon("xp", "ico xs")}Visão geral</button>
    <button class="${profSub === "missoes" ? "on" : ""}" data-sub="missoes">${icon("missao", "ico xs")}Missões
      ${misTotal ? `<span class="badge ${misDone >= misTotal ? "ok" : misDone ? "hot" : ""}">${misDone}/${misTotal}</span>` : ""}</button>
    <button class="${profSub === "passe" ? "on" : ""}" data-sub="passe">${icon("passe-temporada", "ico xs")}Passe de Batalha
      ${passClaimable() ? `<span class="badge hot">${passClaimable()}</span>` : ""}</button>
  </div>
  ${profSub === "missoes" ? missionsView(c) : profSub === "passe" ? passView() : overview(c)}`;
}

const passClaimable = () => (S ? S.pass.claimable.free + S.pass.claimable.premium : 0);

function passView() {
  const p = S!.pass;
  if (passBlock < 0) passBlock = Math.min(4, Math.floor((Math.max(1, p.level) - 1) / 10));
  return passTab(p, { block: passBlock, only: passOnly, busy });
}

function overview(c: Char) {
  const s = S!;
  const l = getLineage(c.lineages[0])!;
  const p = s.progression;
  const pos = c.position === "goleiro" ? "Goleiro" : "Linha";
  const xpP = s.xpNeed ? pct(c.xp, s.xpNeed) : 100;
  const f = s.ficha;
  const ph = photoUrl();
  const daily = p?.missions.daily;
  const rp = p?.rpGoal;

  const ident = `
    <div class="card p-id ident" style="${RVAR(l.rarity)}" data-lv="${c.level}">
      <h1>${esc(c.name)}</h1>
      <div class="sub">
        <span class="tag rar">${icon(rarityIcon(l.rarity), "ico xs")}${l.name} · ${RARITY_LABEL[l.rarity]}</span>
        <span class="tag">${pos}</span>
        ${f ? `<span class="tag">${f.age} anos</span>` : ""}
      </div>
      ${f ? `<div class="look">Aparência: <b>${esc(f.appearance.character)}</b> · ${esc(f.appearance.work)}</div>` : ""}

      <div class="lvl">
        <div class="lvl-top">
          <div class="lvl-badge"><div><small>NÍVEL</small><b>${c.level}</b></div></div>
          <div class="lvl-txt">
            <div class="row"><b>${s.xpNeed ? `Rumo ao nível ${c.level + 1}` : "Nível máximo"}</b><span class="spacer"></span><span class="xpnum">${s.xpNeed ? `${num(c.xp)}/${num(s.xpNeed)} XP` : ""}</span></div>
            <div class="xpbar ${s.xpNeed ? "" : "max"}" title="${xpP}%"><div style="width:${xpP}%"></div></div>
          </div>
        </div>
        <div class="lvl-foot"><span>${s.xpNeed ? `${xpP}% concluído` : "Você chegou ao topo"}</span><span>${s.xpNeed ? `faltam ${num(Math.max(0, s.xpNeed - c.xp))} XP` : ""}</span></div>
      </div>

      <div class="stats">
        <div class="stat" style="--c:var(--gold)"><span class="si">${icon("moeda-jogo", "ico")}</span><div><b>${num(c.coins)}</b><small>Moedas</small></div></div>
        <div class="stat" style="--c:var(--cyan)"><span class="si">${icon("trofeu-regional", "ico")}</span><div><b>${AREA_LABEL[c.area]}</b><small>Área</small></div></div>
        <div class="stat" style="--c:#a855f7"><span class="si">${icon("despertar", "ico")}</span><div><b>${s.techPoints.free}<span class="muted" style="font-size:12px">/${s.techPoints.total}</span></b><small>Pontos de técnica</small></div></div>
        <div class="stat" style="--c:var(--ok)"><span class="si">${icon("estado-embalado", "ico")}</span><div><b>${c.streak}</b><small>Vitórias seguidas</small></div></div>
      </div>

      ${daily && rp ? `
      <div class="today" data-sub="missoes" title="Ver missões">
        <div class="row">${icon("missao", "ico xs")}<b>Missões de hoje</b><span class="spacer"></span><span class="muted">${daily.done}/${daily.missions.length}</span></div>
        <div class="mini ${daily.done >= daily.missions.length ? "ok" : ""}"><div style="width:${pct(daily.done, daily.missions.length)}%"></div></div>
        <div class="row" style="margin-top:2px">${icon("faixa", "ico xs")}<b>Meta de RP</b><span class="spacer"></span><span class="muted">${num(rp.xp)}/${num(rp.goal)} XP</span></div>
        <div class="mini ${rp.completed ? "ok" : ""}"><div style="width:${pct(rp.xp, rp.goal)}%"></div></div>
      </div>` : ""}
    </div>`;

  const frame = getCosmetic(s.premium.equipped.moldura);
  const portrait = `
    <div class="p-port">
      <div class="card portrait ${frame ? `cframe fx-${frame.fx}` : ""}" style="${RVAR(l.rarity)}${frame ? `;--c1:${frame.preview.colors[0]};--c2:${frame.preview.colors[1]}` : ""}">
        <div class="frame ${ph ? "" : "noimg"}">
          ${ph ? `<img class="ph" src="${ph}" alt="Aparência de ${esc(c.name)}" data-photo>` : `<div class="empty-ph">${SILHOUETTE}<span>${f ? "Ficha sem imagem" : "Sem foto de personagem"}<br><small>A imagem vem da aparência da sua ficha (/ficha).</small></span></div>`}
        </div>
        <span class="tag rar rtag">${icon(rarityIcon(l.rarity), "ico xs")}${RARITY_LABEL[l.rarity]}</span>
        <div class="plate"><div><b>${esc(c.name)}</b><small>${l.name} · ${pos}</small></div><span class="lv">Nv ${c.level}</span></div>
      </div>
      ${kit(c)}
    </div>`;

  return `<div class="prof">${ident}${portrait}${attributes(c)}${history(c)}</div>`;
}

function attributes(c: Char) {
  const s = S!;
  const keys: AttrKey[] = c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"];
  const by = s.progression?.attrs.byAttr;
  const spentTotal = s.progression?.attrs.spent ?? keys.reduce((n, k) => n + (by?.[k]?.spent ?? 0), 0);
  const scale = Math.max(20, ...keys.map((k) => Math.max(s.caps[k], c.attrs[k])));
  const free = c.freePoints;
  const freeRespec = !s.respecCost;
  const cantPay = !freeRespec && c.coins < s.respecCost;
  const respecWhy = !spentTotal ? "Nenhum ponto distribuído para devolver" : cantPay ? `Faltam ${num(s.respecCost - c.coins)} moedas` : freeRespec ? "Devolve todos os pontos distribuídos, de graça" : `Devolve todos os pontos distribuídos por ${num(s.respecCost)} moedas`;

  const rows = keys
    .map((k) => {
      const v = c.attrs[k], cap = s.caps[k];
      const b = by?.[k];
      const full = v >= cap;
      const why = !free ? "Sem pontos livres" : full ? "Já está no teto da linhagem" : `Gastar ${Math.min(attrStep, free, cap - v)} ponto(s) em ${ATTR_LABEL[k]}`;
      const meta = b ? [b.spent ? `+${b.spent} distribuído${b.spent > 1 ? "s" : ""}` : "", b.trained ? `+${b.trained} treino` : "", b.stored ? `${b.stored} guardado${b.stored > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") : "";
      return `<div class="attr ${full ? "full" : ""}" style="--ac:${ATTR_COLOR[k]}">
        <span class="ai">${glyph(ATTR_GLYPH[k], "gl")}</span>
        <div>
          <div class="attr-top"><b>${ATTR_LABEL[k]}</b><span class="meta">${meta}</span>
            <span class="val" title="Valor atual / teto"><b>${v}</b><span>/<i>${cap}</i></span></span></div>
          <div class="abar" style="--u:${100 / scale}%" title="${ATTR_LABEL[k]}: ${v} de ${cap} (teto da linhagem principal)">
            <div class="room" style="width:${(cap / scale) * 100}%"></div>
            <div class="fill" style="width:${(v / scale) * 100}%"></div>
            <div class="ticks"></div>
            <div class="cap" style="left:${(cap / scale) * 100}%"></div>
          </div>
        </div>
        <button class="spend ${full ? "capped" : ""}" data-spend="${k}" title="${why}" ${!free || full ? "disabled" : ""}>${full ? `${icon("area-trancada", "ico xs")}Teto` : `+${Math.min(attrStep, Math.max(1, free))}`}</button>
      </div>`;
    })
    .join("");

  return `
    <div class="card p-attr">
      <h2>${icon("treino", "ico md")}Atributos <small>${s.attrPoints} pontos no total</small></h2>
      <div class="attr-head">
        <div class="pts ${free ? "has" : ""}"><b>${free}</b><small>ponto${free === 1 ? "" : "s"} livre${free === 1 ? "" : "s"}<br>de ${s.attrPoints}</small></div>
        <div class="seg" title="${free ? "Quantos pontos cada clique gasta" : "Sem pontos livres"}">${[1, 5].map((n) => `<button class="${attrStep === n ? "on" : ""}" data-step="${n}" ${free ? "" : "disabled"}>+${n}</button>`).join("")}</div>
        <span class="spacer"></span>
        <button class="respec ${freeRespec ? "free" : ""}" data-act="resetAttrs" title="${respecWhy}" ${!spentTotal || cantPay ? "disabled" : ""}>Redistribuir
          <span class="cost">${freeRespec ? "Grátis" : `${icon("moeda-jogo", "ico xs")}${num(s.respecCost)}`}</span></button>
      </div>
      <div class="row" style="margin-top:10px"><span class="toggle ${c.autoAttrs ? "on" : ""}" data-act="autoAttrs"><i></i>Distribuir sozinho ao subir de nível</span></div>
      ${free ? `<div class="hint info">${icon("xp", "ico xs")}Você tem <b>${free}</b> ponto${free === 1 ? "" : "s"} para gastar. Escolha +1 ou +5 e clique no atributo.</div>` : `<div class="hint">${icon("area-trancada", "ico xs")}Sem pontos livres: os botões voltam a acender quando você subir de nível${freeRespec && spentTotal ? " — ou redistribua de graça" : ""}.</div>`}
      <div class="attrs">${rows}</div>
      <div class="gold-note"><span class="mk"></span><div>A <b>linha dourada</b> é o teto da sua linhagem principal. Cada linhagem secundária dá <b>+1</b> no teto da especialidade dela, e os <b>talentos de teto</b> da árvore somam mais +1 cada. Pontos acima do teto ficam guardados.</div></div>
    </div>`;
}

function history(c: Char) {
  const ms = S!.matches;
  const res = (m: (typeof ms)[number]) => (m.winner === "draw" ? "d" : m.winner === m.team ? "w" : "l");
  const n = { w: 0, d: 0, l: 0 };
  for (const m of ms) n[res(m)]++;
  const rate = ms.length ? Math.round((n.w / ms.length) * 100) : 0;
  const LBL = { w: "Vitória", d: "Empate", l: "Derrota" };
  return `
    <div class="card p-hist">
      <div class="hist-head">
        <h2>${icon("apito", "ico md")}Histórico de partidas</h2>
        ${ms.length ? `<div class="wdl"><span class="w">${n.w} V</span><span class="d">${n.d} E</span><span class="l">${n.l} D</span><span>${rate}% de vitórias</span><span>${icon("estado-embalado", "ico xs")}${c.streak} seguidas</span></div>` : ""}
      </div>
      ${ms.length
        ? `<div class="mlist">${ms
            .map((m) => {
              const r = res(m);
              return `<div class="match ${r}"><span class="r">${LBL[r]}</span><span class="mm">${icon("bola", "ico xs")}${esc(MODE_LABEL(m.mode))}${m.xp ? ` · +${num(m.xp)} XP` : ""}</span><small>${ago(m.createdAt)}</small></div>`;
            })
            .join("")}</div>`
        : `<div class="empty">${icon("apito", "ico lg")}<b>Nenhuma partida registrada ainda</b><p>Abra a Activity do EGO no canal de voz do Discord e jogue contra bots ou outros jogadores. Cada partida aparece aqui com o resultado e o XP ganho.</p></div>`}
    </div>`;
}

// ---------- missões ----------

const REWARD = (m: MissionRow) =>
  `<div class="rew">${m.xp ? `<span>${icon("xp", "ico xs")}${num(m.xp)} XP</span>` : ""}${m.coins ? `<span>${icon("moeda-jogo", "ico xs")}${num(m.coins)}</span>` : ""}${(Object.entries(m.materials) as [MaterialId, number][])
    .filter(([, q]) => q > 0)
    .map(([k, q]) => `<span title="${MATERIAL_LABEL[k]}">${icon(MATERIAL_ICON[k], "ico xs")}${q} ${MATERIAL_LABEL[k]}</span>`)
    .join("")}</div>`;

function missionCard(m: MissionRow, bonus = false) {
  const done = !!m.completedAt;
  const left = Math.max(0, m.goal - m.progress);
  const unit = left === 1 ? m.def.unit[0] : m.def.unit[1];
  const cat: Record<string, string> = { narrativa: "Narrativa", treinamento: "Treinamento", campo: "Campo", competitiva: "Competitiva", bonus: "Bônus" };
  return `<div class="mis ${done ? "done" : ""} ${bonus ? "bonus" : ""}">
    <span class="mi">${icon(done ? "check-in" : m.def.icon, "ico md")}</span>
    <div>
      <div class="mis-top"><b>${esc(m.def.name)}</b>${m.def.name !== cat[m.def.category] ? `<span class="tag">${cat[m.def.category]}</span>` : ""}
        <span class="st ${done ? "ok" : "go"}">${done ? "✓ Concluída" : `Falta ${left} ${unit}`}</span></div>
      <p>${esc(m.def.desc)}</p>
      <div class="prog"><div class="mini ${done ? "ok" : bonus ? "gold" : ""}"><div style="width:${pct(m.progress, m.goal)}%"></div></div><span>${m.progress}/${m.goal}</span></div>
      ${REWARD(m)}
    </div>
  </div>`;
}

function periodCard(title: string, iconName: string, v: MissionPeriodView, when: string) {
  return `<div class="card">
    <h2>${icon(iconName, "ico md")}${title} <small>${v.done}/${v.missions.length} concluídas · ${when}</small></h2>
    <div class="mis-list">${v.missions.map((m) => missionCard(m)).join("")}${v.bonus ? missionCard(v.bonus, true) : ""}</div>
  </div>`;
}

function missionsView(_c: Char) {
  const p = S!.progression;
  if (!p) return `<div class="card"><div class="empty">${icon("missao", "ico lg")}<b>Missões indisponíveis</b><p>Não deu para carregar a sua progressão agora. Recarregue a página.</p></div></div>`;
  const rp = p.rpGoal;
  const rpP = pct(rp.xp, rp.goal);
  const maxBlocks = RP_CONFIG.maxBlocksPerDay;
  return `
    <div class="card rp">
      <div class="ring ${rp.completed ? "ok" : ""}" style="--p:${rpP}"><div><b>${rpP}%</b><small>${num(rp.xp)}/${num(rp.goal)} XP</small></div></div>
      <div>
        <h2>${icon("faixa", "ico md")}Meta diária de RP ${rp.completed ? `<span class="tag" style="color:#86efac;border-color:#16653488">✓ Concluída</span>` : ""}</h2>
        <div class="muted" style="font-size:13px;line-height:1.5">Cada <b style="color:var(--text)">bloco de ${Math.round(RP_CONFIG.blockMs / 60000)} min</b> de RP válido rende <b style="color:var(--text)">${RP_CONFIG.blockXp} XP</b>, até ${maxBlocks} blocos por dia (${num(rp.maxXp)} XP).</div>
        <div class="blocks" title="${rp.blocks} de ${maxBlocks} blocos hoje">${Array.from({ length: maxBlocks }, (_, i) => `<i class="${i < rp.blocks ? "on" : ""}"></i>`).join("")}</div>
        <div class="muted" style="font-size:12px">${rp.blocks}/${maxBlocks} blocos hoje${rp.completed ? "" : ` · faltam ${num(Math.max(0, rp.goal - rp.xp))} XP para a meta`}</div>
      </div>
      <div class="rules-box">
        <div class="sec-title" style="margin:0 0 8px">O que conta como RP válido</div>
        <ul class="rules">
          <li>Mensagens com pelo menos ${RP_CONFIG.minChars} caracteres de texto (sem contar menções, links e emojis)</li>
          <li>Pelo menos ${RP_CONFIG.blockMinMessages} mensagens e ${RP_CONFIG.blockMinChars} caracteres dentro do bloco</li>
          <li>Intervalo de ${Math.round(RP_CONFIG.minIntervalMs / 1000)} s entre mensagens; texto repetido não conta</li>
          <li>Só nos canais de RP liberados pela staff</li>
        </ul>
      </div>
    </div>
    <div class="mis-grid">
      ${periodCard("Diárias", "calendario-evento", p.missions.daily, "renovam todo dia")}
      ${periodCard("Semanais", "trofeu-copa", p.missions.weekly, "renovam toda semana")}
    </div>`;
}

// ---------- flow ----------

const tracosPending = (c: Char) => !!c.traitPending || c.traits.length < c.traitSlots || (c.level >= FLOW_UNLOCK_LEVEL && !c.flows.equipped);

/** Fôlego da ficha (mesmo cálculo do motor). */
function staminaOf(c: Char) {
  const t = traitStamina(c.traits);
  const max = staminaMax(c.attrs.fisico, t.max);
  const regen = staminaRegen(c.attrs.fisico) + Math.min(STAMINA.regenExtraCap, t.regen);
  return { max, regen, rest: regen + STAMINA.restBonus, sprint: Math.max(5, STAMINA.sprintCost + t.sprint), tired: Math.ceil(max * STAMINA.tiredRatio), exhausted: Math.ceil(max * STAMINA.exhaustedRatio) };
}

/** Traço · Flow · Fôlego (coluna do retrato). */
function kit(c: Char) {
  const t = c.traits[0] ? getTrait(c.traits[0]) : undefined;
  const f = getFlow(c.flows.equipped);
  const st = staminaOf(c);
  const traitItem = c.traitPending
    ? `<div class="kit-item pending" data-tab="tracos" style="--kc:var(--mitica)"><span class="ki">${glyph("olho", "gl md")}</span><div><small>Traço</small><b>Traço Mítico!</b><p>Escolha 1 de 3 na aba Traços</p></div><span class="go">›</span></div>`
    : t
      ? `<div class="kit-item" data-tab="tracos" style="--kc:var(--${t.rarity})"><span class="ki">${glyph(ATTR_GLYPH[t.focus], "gl md")}</span><div><small>Traço · ${RARITY_LABEL[t.rarity]}${c.traits.length > 1 ? ` · +${c.traits.length - 1}` : ""}</small><b>${esc(t.name)}</b><p>${esc(t.desc)}</p></div><span class="go">›</span></div>`
      : `<div class="kit-item pending" data-tab="tracos" style="--kc:var(--accent)"><span class="ki">${glyph("traco", "gl md")}</span><div><small>Traço</small><b>Gire o seu traço</b><p>Você tem um giro de graça</p></div><span class="go">›</span></div>`;
  const flowItem = f
    ? `<div class="kit-item" data-tab="tracos" style="--kc:var(--cyan)"><span class="ki">${glyph("flow", "gl md")}</span><div><small>Flow · ${ATTR_LABEL[f.attr]}</small><b>${esc(f.name)}</b><p>${FLOW_TRIGGER_LABEL[f.trigger]}</p></div><span class="go">›</span></div>`
    : c.level >= FLOW_UNLOCK_LEVEL
      ? `<div class="kit-item pending" data-tab="tracos" style="--kc:var(--cyan)"><span class="ki">${glyph("flow", "gl md")}</span><div><small>Flow</small><b>Flow liberado!</b><p>Escolha o seu Flow inicial</p></div><span class="go">›</span></div>`
      : `<div class="kit-item" data-tab="tracos" style="--kc:#56648f"><span class="ki">${glyph("cadeado", "gl md")}</span><div><small>Flow</small><b>Libera no nível ${FLOW_UNLOCK_LEVEL}</b><p>Faltam ${FLOW_UNLOCK_LEVEL - c.level} nível(is)</p></div><span class="go">›</span></div>`;
  const ex = (st.exhausted / st.max) * 100, ti = (st.tired / st.max) * 100;
  const stam = `<div class="kit-item" style="--kc:var(--ok);cursor:default" title="Fôlego máximo = 80 + 2 × Físico + traços"><span class="ki">${glyph("folego", "gl md")}</span><div><small>Fôlego</small><b>${st.max} máx · +${st.regen}/turno</b><p>Parado recupera +${st.rest} · corrida custa ${st.sprint}</p>
      <div class="stam"><div class="stam-bar"><i class="z-ex" style="width:${ex}%"></i><i class="z-ti" style="left:${ex}%;width:${ti - ex}%"></i><i class="z-ok" style="left:${ti}%;right:0"></i></div>
      <div class="stam-legend"><span>Exausto &lt;${st.exhausted}</span><span>Cansado &lt;${st.tired}</span><span>${st.max}</span></div></div></div><span></span></div>`;
  return `<div class="card"><h2>${glyph("traco", "gl md")}Kit de jogo</h2><div class="kit">${traitItem}${flowItem}${stam}</div></div>`;
}

// ---------- traços & flow ----------

const RARS: Rarity[] = ["comum", "rara", "epica", "lendaria", "mitica"];
const pctTxt = (x: number) => `${(Math.round(x * 1000) / 10).toLocaleString("pt-BR")}%`;

function traitTile(t: TraitDef, n: number, extra = "") {
  return `<div class="tcard ${t.rarity}" style="${RVAR(t.rarity)}" data-n="${n}" ${extra}>
    <span class="tg">${glyph(ATTR_GLYPH[t.focus], "gl")}</span>
    <div><div class="meta"><span class="tag rar">${RARITY_LABEL[t.rarity]}</span><span class="tag" style="color:${ATTR_COLOR[t.focus]}">${glyph(ATTR_GLYPH[t.focus], "gl xs")} ${ATTR_LABEL[t.focus]}</span></div>
      <h3>${esc(t.name)}</h3><div class="fl">“${esc(t.flavor)}”</div><div class="rule">${esc(t.desc)}</div></div>
  </div>`;
}

function flowTile(f: FlowDef, c: Char) {
  const owned = (c.flows.owned[f.id] ?? 0) > 0;
  const on = c.flows.equipped === f.id;
  const lock = !owned;
  return `<div class="fcard ${on ? "on" : ""} ${lock ? "lock" : ""}" style="${RVAR(f.rarity)};--ac:${ATTR_COLOR[f.attr]}">
    ${owned && c.flows.owned[f.id] > 1 ? `<span class="cnt">×${c.flows.owned[f.id]}</span>` : ""}
    <div class="ft">${glyph(ATTR_GLYPH[f.attr], "gl sm")}<b>${esc(f.name)}</b></div>
    <small><span style="color:var(--rar)">${RARITY_LABEL[f.rarity]}</span> · ${ATTR_LABEL[f.attr]}${f.source === "passe" ? ` · ${glyph("coroa", "gl xs")} Passe` : ""}</small>
    <small>${glyph("alvo", "gl xs")} ${FLOW_TRIGGER_LABEL[f.trigger]}</small>
    <small>${flowBuffText(f, ATTR_LABEL[f.attr])}</small>
    ${on ? `<button class="btn sm" data-fact="unequip">Equipado ✓</button>` : owned ? `<button class="btn sm neon" data-fact="equip" data-id="${f.id}">Equipar</button>` : f.source === "passe" ? `<small>Exclusivo do passe de batalha</small>` : `<small>${glyph("cadeado", "gl xs")} Sai no giro</small>`}
  </div>`;
}

function tracosTab(c: Char) {
  const shards = S!.shards.balance;
  const to = traitOdds();
  const odds = `<div class="odds">${RARS.map((r) => `<div style="${RVAR(r)}"><b>${pctTxt(to[r])}</b><small>${RARITY_LABEL[r]}</small></div>`).join("")}</div>`;
  const slots: string[] = [];
  for (let i = 0; i < MAX_TRAIT_SLOTS; i++) {
    const id = c.traits[i];
    const t = id ? getTrait(id) : undefined;
    if (t) slots.push(traitTile(t, i + 1));
    else if (i < c.traitSlots)
      slots.push(`<div class="tcard empty" data-n="${i + 1}"><span class="tg">${glyph("mais", "gl")}</span><div><h3>Espaço ${i + 1}</h3><div class="fl">${c.traitPending ? "Escolha o seu Traço Mítico acima." : "Espaço livre: gire o traço dele."}</div></div>
        ${c.traitPending ? "" : `<button class="btn primary" data-tact="roll">${glyph("giro", "gl sm")}Girar traço</button>`}</div>`);
    else {
      const first = i === c.traitSlots;
      slots.push(`<div class="tcard locked" data-n="${i + 1}"><span class="tg">${glyph("cadeado", "gl")}</span><div><h3>Espaço ${i + 1}</h3><div class="fl">Compre um espaço e ganhe um giro de traço na hora.</div></div>
        ${first ? `<button class="btn prem" data-tact="buy" ${shards < TRAIT_SLOT_COST || c.traitPending || c.traits.length < c.traitSlots ? "disabled" : ""} title="${shards < TRAIT_SLOT_COST ? `Faltam ${num(TRAIT_SLOT_COST - shards)} Ego Shards` : ""}">${glyph("shard", "gl sm")}${num(TRAIT_SLOT_COST)}</button>` : ""}</div>`);
    }
  }
  const pending = c.traitPending
    ? `<div class="card" style="margin-bottom:16px;${RVAR("mitica")}"><h2>${glyph("olho", "gl md")}Traço Mítico! <small>escolha 1 de 3 · não dá para trocar depois</small></h2>
        <div class="choose">${c.traitPending.choices.map((id, k) => traitTile(getTrait(id)!, k + 1, `data-tact="choose" data-id="${id}" title="Escolher ${esc(getTrait(id)!.name)}"`)).join("")}</div></div>`
    : "";

  // modo teste: qualquer traço em qualquer espaço
  const testCat = c.testMode
    ? `<div class="card" style="margin-top:16px"><h2>${glyph("traco", "gl md")}Catálogo de traços <small>modo teste · escolha o espaço de cada um</small></h2>
        <div class="choose">${RARS.flatMap((r) => traitsOf(r)).map((t) => {
          const at = c.traits.indexOf(t.id);
          const btns = Array.from({ length: c.traitSlots }, (_, k) => `<button class="btn sm ${at === k ? "neon" : ""}" data-tact="test" data-id="${t.id}" data-slot="${k}">${at === k ? "✓ " : ""}Espaço ${k + 1}</button>`).join("");
          return `<div>${traitTile(t, at + 1)}<div class="row" style="margin-top:6px;gap:6px">${btns}${at >= 0 ? `<button class="btn sm" data-tact="test" data-slot="${at}">Tirar</button>` : ""}</div></div>`;
        }).join("")}</div></div>`
    : "";

  // Flow
  let flowHtml: string;
  if (c.level < FLOW_UNLOCK_LEVEL) {
    flowHtml = `<div class="card"><div class="locked-big">${glyph("cadeado", "gl xl")}<h2 style="justify-content:center">Flow libera no nível ${FLOW_UNLOCK_LEVEL}</h2>
      <p class="muted" style="margin:0;max-width:420px">O Flow é a sua "zona": ligado a <b>um atributo</b>, ativa sozinho na partida quando a condição dele acontece e dá um buff nesse atributo (1 vez por tempo).</p>
      <div class="lv-track"><i style="width:${pct(c.level, FLOW_UNLOCK_LEVEL)}%"></i></div><small class="muted">Nível ${c.level} de ${FLOW_UNLOCK_LEVEL}</small></div></div>`;
  } else {
    const f = getFlow(c.flows.equipped);
    const hasStarter = Object.keys(c.flows.owned).some((id) => getFlow(id)?.source === "inicial");
    const hero = f
      ? `<div class="flow-hero"><div class="fh-top"><span class="fh-ico">${glyph("flow", "gl")}</span><div><small class="muted">FLOW EQUIPADO · ${RARITY_LABEL[f.rarity].toUpperCase()}</small><h3>${esc(f.name)}</h3><div class="fl muted" style="font-style:italic">“${esc(f.flavor)}”</div></div></div>
          <div class="how"><div><small>Ativação</small>${FLOW_TRIGGER_LABEL[f.trigger]}</div><div><small>Buff em ${ATTR_LABEL[f.attr]}</small>${flowBuffText(f, ATTR_LABEL[f.attr])}</div></div></div>`
      : `<div class="flow-hero"><div class="fh-top"><span class="fh-ico">${glyph("flow", "gl")}</span><div><h3>Escolha o seu Flow</h3><div class="muted">Grátis: um Flow inicial por atributo. Depois, gire mais com Ego Shards.</div></div></div></div>`;
    const starter = hasStarter
      ? ""
      : `<div class="sec-title">Flow inicial (grátis, escolha 1)</div><div class="flows-grid">${starterFlows().map((s) => `<div class="fcard" style="${RVAR(s.rarity)};--ac:${ATTR_COLOR[s.attr]}"><div class="ft">${glyph(ATTR_GLYPH[s.attr], "gl sm")}<b>${esc(s.name)}</b></div><small>${ATTR_LABEL[s.attr]}</small><small>${glyph("alvo", "gl xs")} ${FLOW_TRIGGER_LABEL[s.trigger]}</small><small>${flowBuffText(s, ATTR_LABEL[s.attr])}</small><button class="btn sm primary" data-fact="starter" data-id="${s.id}">Escolher</button></div>`).join("")}</div>`;
    const fo = flowOdds();
    const roll = `<div class="roll-box">${glyph("giro", "gl lg")}<div><b>Giro de Flow</b> <span class="muted" style="font-size:12.5px">· repetido devolve parte dos Shards · Flows do passe nunca saem aqui</span>
        <div class="muted" style="font-size:12px;margin:4px 0 8px">${RARS.map((r) => `${RARITY_LABEL[r]} ${pctTxt(fo[r])}`).join(" · ")}</div>
        <div class="row"><button class="btn prem" data-fact="roll1" ${shards < FLOW_ROLL_COST ? "disabled" : ""}>Girar 1× · ${glyph("shard", "gl xs")}${num(FLOW_ROLL_COST)}</button>
        <button class="btn prem" data-fact="roll10" ${shards < FLOW_ROLL10_COST ? "disabled" : ""}>Girar 10× · ${glyph("shard", "gl xs")}${num(FLOW_ROLL10_COST)}</button>
        <span class="muted" style="font-size:12px">Saldo: ${num(shards)}</span></div></div></div>`;
    const order: Record<string, number> = { inicial: 0, giro: 1, passe: 2 };
    const coll = [...FLOWS].sort((a, b) => order[a.source] - order[b.source] || RARS.indexOf(a.rarity) - RARS.indexOf(b.rarity));
    flowHtml = `<div class="card">${hero}${starter}${roll}<div class="sec-title">Coleção (${Object.keys(c.flows.owned).length}/${FLOWS.length})</div><div class="flows-grid">${coll.map((x) => flowTile(x, c)).join("")}</div></div>`;
  }

  return `
    ${pending}
    <div class="tf-grid">
      <div>
        <div class="sec-head"><h1>${glyph("traco", "gl lg")} Traços</h1><p>Características natas. Somam até +2 por rolagem, sem brigar com as passivas da linhagem.</p></div>
        <div class="card"><div class="tslots">${slots.join("")}</div>
          <div class="sec-title">Chances do giro de traço</div>${odds}
          <p class="muted" style="font-size:12px;margin:10px 0 0">De Comum a Lendária o traço sai direto. Na Mítica você escolhe 1 de 3 Traços Míticos. Espaço extra: ${num(TRAIT_SLOT_COST)} Ego Shards (até ${MAX_TRAIT_SLOTS}).</p></div>
        ${testCat}
      </div>
      <div>
        <div class="sec-head"><h1>${glyph("flow", "gl lg")} Flow</h1><p>Um atributo, uma condição, um buff naquele atributo. Ativa sozinho, 1× por tempo.</p></div>
        ${flowHtml}
      </div>
    </div>`;
}

function revealModal() {
  const r = reveal!;
  return `<div class="modal" data-reveal="close"><div class="card" role="dialog" aria-label="${esc(r.title)}" style="width:min(860px,100%);text-align:center">
    <h2 style="justify-content:center">${glyph("giro", "gl md")}${esc(r.title)}</h2>
    <div class="reveal">${r.cards.map((x, i) => `<div class="rc" style="--i:${i};${RVAR(x.rarity)}"><div><div class="face">${glyph(x.glyph, "gl")}<small>${esc(x.sub)}</small><b>${esc(x.name)}</b>${x.dup ? `<span class="dup">repetido · Shards devolvidos</span>` : ""}</div><div class="face back"></div></div></div>`).join("")}</div>
    <button class="btn primary" data-reveal="close">${r.title.startsWith("TRAÇO") ? "Escolher agora" : "Fechar"}</button></div></div>`;
}

// ---------- shards ----------

const oddsLine = (o: Record<Rarity, number>) =>
  (["comum", "rara", "epica", "lendaria", "mitica"] as Rarity[]).map((r) => `<span style="${RVAR(r)};color:var(--rar)">${RARITY_LABEL[r]} ${(o[r] * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</span>`).join("");

/** Ego Shards: saldo · pacotes · card do Passe Premium · loja semanal (+ coleção, movimentações, FAQ). */
function shardsTab() {
  const w = S!.weekly;
  const hidden = w.visible ? hiddenCount(w) : 0;
  const subs = `<div class="subtabs" role="tablist">
    <button class="${shardSub === "geral" ? "on" : ""}" data-shsub="geral">${icon("moeda-premium", "ico xs")}Visão geral</button>
    ${w.visible ? `<button class="${shardSub === "semanal" ? "on" : ""}" data-shsub="semanal">${icon("loja", "ico xs")}Loja semanal${hidden ? ` <span class="badge hot">${hidden}</span>` : ""}</button>` : ""}
  </div>`;
  if (shardSub === "semanal" && w.visible) return subs + weeklyTab(w, S!.premium.balance, busy);
  return subs + shardsOverview();
}

function shardsOverview() {
  const p = S!.premium;
  const bal = p.balance;
  const LIVE: [string, string, string, number, string, Record<Rarity, number>][] = [
    ["traco", "Espaço de traço", "Mais um espaço de traço, com giro na hora.", TRAIT_SLOT_COST, `até ${MAX_TRAIT_SLOTS} espaços`, traitOdds()],
    ["flow", "Giro de Flow", `Novos Flows para equipar (nível ${FLOW_UNLOCK_LEVEL}). 10× por ${num(FLOW_ROLL10_COST)}.`, FLOW_ROLL_COST, "repetido devolve parte", flowOdds()],
  ];
  const active = p.sources.filter((s) => s.active);
  const later = p.sources.filter((s) => !s.active).map((s) => SHARD_SOURCES.find((x) => x.id === s.id)!.name);
  const sources = `<div class="src-list">${active
    .map((s) => {
      const def = SHARD_SOURCES.find((x) => x.id === s.id)!;
      return `<div class="src">${glyph(def.glyph, "gl md")}<div><b>${def.name}${s.amount ? ` · ${num(s.amount)}` : ""}</b><p>${esc(def.desc)}</p></div></div>`;
    })
    .join("")}</div>${later.length ? `<p class="muted" style="font-size:12px;margin:10px 0 0">Em definição: ${later.join(", ").toLowerCase()}.</p>` : ""}`;

  return `
    <div class="card shard-hero" style="margin-bottom:16px">
      <div class="big">${icon("moeda-premium", "ico xl")}<div><small>Seu saldo</small><b>${num(bal)}</b></div></div>
      <p><b>Ego Shards</b> são a moeda de apoio do EGO. O saldo é da sua conta do Discord: vale aqui e no bot (<b>/loja-premium</b>, <b>/passe</b>) e continua com você se a ficha for recriada. Não expira, não se transfere e não vira moeda comum.</p>
    </div>
    <div class="grid2 shop-top">
      ${packsSection(p, busy)}
      <div class="side-col">
        ${passCard(S!.pass)}
        <div class="card">
          <h2>${glyph("shard", "gl md")}Gastar no seu personagem</h2>
          <div class="shop">${LIVE.map(([g, t, d, pr, note, odds]) => `<div class="offer live" data-tab="tracos">${glyph(g, "gl lg")}<b>${t}</b><p>${d}</p><p class="odds"><span>Chances:</span>${oddsLine(odds)}</p><span class="price">${glyph("shard", "gl sm")}${num(pr)} <small class="muted" style="font-size:11px">${note}</small></span></div>`).join("")}</div>
        </div>
      </div>
    </div>
    ${weeklyTeaser(S!.weekly)}
    <div style="margin-top:16px" id="colecao">${collectionSection(p)}</div>
    <div class="grid2" style="margin-top:16px">
      <div class="card">
        <h2>${icon("calendario-evento", "ico md")}Movimentações</h2>
        ${p.history.length
          ? `<div class="ledger">${p.history.map((h) => `<div><span class="${h.delta >= 0 ? "pos" : "neg"}">${h.delta >= 0 ? "+" : ""}${num(h.delta)}</span><span style="flex:1">${esc(h.reason)}</span><small class="muted">${ago(h.createdAt)}</small></div>`).join("")}</div>`
          : `<div class="empty">${icon("moeda-premium", "ico lg")}<b>Nenhuma movimentação</b><p>Quando você receber ou gastar Shards, aparece aqui.</p></div>`}
      </div>
      <div class="card"><h2>${glyph("mais", "gl md")}Como conseguir</h2>${sources}</div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>${glyph("guia", "gl md")}Perguntas frequentes</h2>
      <div class="faq">${SHARD_FAQ.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
    </div>`;
}

function nodeState(c: Char, n: TreeNode): "owned" | "avail" | "locked" {
  if (c.tree.includes(n.id)) return "owned";
  return buyProblem({ level: c.level, lineages: c.lineages, tree: c.tree }, n.id) ? "locked" : "avail";
}

function nodeTitle(n: TreeNode, l: LineageDef): { name: string; kind: string; icon: string } {
  if (n.type === "talento") {
    const t = n.talent!;
    return { name: t.kind === "teto" ? `Teto de ${ATTR_LABEL[t.attr]} +1` : t.kind === "folego" ? `Fôlego +${Math.max(1, Math.round(t.valor / 10))}/turno` : "Recarga −1", kind: "Talento", icon: "xp" };
  }
  const t = getTechnique(n.tech!)!;
  if (n.type === "evolucao") {
    const i = Number(n.id.slice(-1)) - 1;
    return { name: t.evolutions?.[i]?.name ?? `Evolução ${i + 1}`, kind: `Evolução de ${t.name}`, icon: "material-ascensao" };
  }
  return { name: t.name, kind: KIND[t.kind], icon: t.kind === "despertar" ? "despertar" : rarityIcon(l.rarity) };
}

function nodeHtml(c: Char, n: TreeNode, l: LineageDef) {
  const st = nodeState(c, n);
  const t = nodeTitle(n, l);
  return `<div class="node ${st} ${n.type === "despertar" ? "awaken" : ""} ${selNode === n.id ? "sel" : ""}" data-node="${n.id}" style="${RVAR(l.rarity)}">
    <span class="cost">${st === "owned" ? "✓" : `${n.cost} pt`}</span>
    ${st === "locked" ? icon("area-trancada", "ico md") : icon(t.icon, "ico md")}
    <span class="nm">${esc(t.name)}</span><span class="kind">${t.kind}</span></div>`;
}

function tree(c: Char) {
  const s = S!;
  const ids = [...new Set([...c.lineages, ...Object.keys(c.owned)])];
  if (!treeLin || !ids.includes(treeLin)) treeLin = c.lineages[0];
  const l = getLineage(treeLin)!;
  const equipped = c.lineages.includes(l.id);
  const techs = l.techniques.filter((t) => t.kind !== "despertar");
  const aw = l.techniques.find((t) => t.kind === "despertar");
  const cols = techs.map((t) => {
    const nodes = l.tree.filter((n) => n.tech === t.id);
    return `<div class="col"><div class="col-title">${KIND[t.kind]}</div>${nodes.map((n) => nodeHtml(c, n, l)).join("")}</div>`;
  });
  if (aw) cols.push(`<div class="col"><div class="col-title">Despertar · nível 20</div>${l.tree.filter((n) => n.tech === aw.id).map((n) => nodeHtml(c, n, l)).join("")}</div>`);
  const talents = l.tree.filter((n) => n.type === "talento");
  return `
  <div class="lins">${ids
    .map((id) => {
      const x = getLineage(id)!;
      const on = c.lineages.includes(id);
      return `<button class="lin-tab ${treeLin === id ? "on" : ""} ${on ? "" : "off"}" data-lin="${id}" style="${RVAR(x.rarity)}">${icon(rarityIcon(x.rarity), "ico sm")}${x.name}${on ? "" : " · fora dos espaços"}</button>`;
    })
    .join("")}</div>
  <div class="grid2" style="grid-template-columns:1fr 340px">
    <div class="card" style="${RVAR(l.rarity)}">
      <h2>${icon(rarityIcon(l.rarity), "ico md")}${l.name} <small>${icon("despertar", "ico xs")} ${s.techPoints.free} de ${s.techPoints.total} pontos livres</small></h2>
      <div class="row" style="margin-bottom:10px">
        <span class="toggle ${c.autoTree ? "on" : ""}" data-act="autoTree"><i></i>Comprar sozinho ao subir de nível</span>
        <span class="spacer"></span>
        <button class="btn sm danger" data-act="resetTree">${s.treeResetCost ? `Refazer árvore (${num(s.treeResetCost)})` : "Refazer árvore (grátis)"}</button>
      </div>
      ${equipped ? "" : `<p class="muted">Coloque essa linhagem num espaço (aba Linhagens) para comprar os nós.</p>`}
      <div class="board">${cols.join("")}</div>
      ${talents.length ? `<div class="sec-title">Talentos</div><div class="talents">${talents.map((n) => nodeHtml(c, n, l)).join("")}</div>` : ""}
      <div class="sec-title">Passivas (sempre ligadas)</div>
      <ul class="fx">${l.passives.map((p) => `<li><b>${esc(p.name)}</b> — ${esc(p.desc)}</li>`).join("")}</ul>
    </div>
    <div class="drawer">${nodeDrawer(c, l)}</div>
  </div>`;
}

function nodeDrawer(c: Char, l: LineageDef) {
  const n = selNode ? l.tree.find((x) => x.id === selNode) : null;
  if (!n) return `<div class="card"><h2>${icon("despertar", "ico md")}Como funciona</h2><p class="muted" style="font-size:13.5px;line-height:1.5">Técnica custa <b>3</b> pontos, evolução <b>2</b>, talento <b>1</b> e Despertar <b>5</b>. Você ganha 1 ponto por nível (+2 no começo).<br><br>Clique num nó para ver a descrição e as regras. Nós com borda tracejada já podem ser comprados.</p></div>`;
  const st = nodeState(c, n);
  const t = nodeTitle(n, l);
  const prob = buyProblem({ level: c.level, lineages: c.lineages, tree: c.tree }, n.id);
  let body = "";
  if (n.tech) {
    const def = getTechnique(n.tech)!;
    const lvl = n.type === "evolucao" ? def.evolutions?.[Number(n.id.slice(-1)) - 1] : undefined;
    body = `<div class="desc">${esc(def.desc)}</div>`;
    if (lvl) {
      const ch: string[] = [];
      if (lvl.cost !== undefined) ch.push(`Custo de fôlego: <b>${def.cost} → ${lvl.cost}</b>`);
      if (lvl.cooldown !== undefined) ch.push(`Recarga: <b>${def.cooldown} → ${lvl.cooldown}</b>`);
      for (const e of lvl.effects ?? []) ch.push(`Novo: ${effectText(e)}`);
      body += `<div class="sec-title">O que a evolução muda</div><ul class="fx">${ch.map((x) => `<li>${x}</li>`).join("") || "<li>Melhora a técnica</li>"}</ul>`;
    }
    body += `<div class="sec-title">Efeitos e regras</div><ul class="fx">${techRules(def, lvl).map((x) => `<li>${x}</li>`).join("")}</ul>`;
  } else body = `<div class="desc">Bônus permanente enquanto a linhagem estiver num espaço.</div>`;
  return `<div class="card" style="${RVAR(n.type === "despertar" ? "lendaria" : l.rarity)}">
    <div class="row">${icon(t.icon, "ico lg")}<div><div class="muted" style="font-size:12px">${t.kind}</div><h3>${esc(t.name)}</h3></div></div>
    ${body}
    <div class="row" style="margin-top:14px">
      ${st === "owned" ? `<span class="chip" style="color:var(--ok)">✓ Comprado</span>` : `<button class="btn ${n.type === "despertar" ? "gold" : "primary"}" data-buy="${n.id}" ${prob ? "disabled" : ""}>Comprar · ${n.cost} pt</button>`}
      ${prob && st !== "owned" ? `<span class="muted" style="font-size:12px">${icon("area-trancada", "ico xs")} ${prob}</span>` : ""}
    </div>
  </div>`;
}

function loadout(c: Char) {
  const s = S!;
  const cur = draft ?? c.loadout;
  const usable = usableTechs({ level: c.level, lineages: c.lineages, tree: c.tree });
  const isAw = (id: string) => getTechnique(id)?.kind === "despertar";
  const actives = cur.filter((id) => !isAw(id));
  const aw = cur.find(isAw);
  const slot = (id: string | undefined, label: string, awk = false) => {
    if (!id) return `<div class="slot ${awk ? "aw" : ""}">${label}</div>`;
    const t = getTechnique(id)!;
    const l = getLineage(t.lineage)!;
    return `<div class="slot full ${awk ? "aw" : ""}" data-tech="${id}" style="${RVAR(l.rarity)}">${icon(awk ? "despertar" : rarityIcon(l.rarity), "ico md")}<b>${esc(t.name)}</b><small class="muted">${KIND[t.kind]}</small></div>`;
  };
  const slots = Array.from({ length: s.slots.actives }, (_, i) => slot(actives[i], `Espaço ${i + 1}`));
  slots.push(s.slots.awakening ? slot(aw, "Despertar", true) : `<div class="slot">${icon("area-trancada", "ico md")}Despertar no nível 20</div>`);
  for (let i = s.slots.actives; i < 4; i++) slots.splice(i, 0, `<div class="slot">${icon("area-trancada", "ico md")}Espaço ${i + 1} · nível ${[1, 5, 15, 25][i]}</div>`);
  const changed = draft && JSON.stringify(draft) !== JSON.stringify(c.loadout);
  return `<div class="card">
    <h2>${icon("check-in", "ico md")}Montagem da partida <small>até ${s.slots.actives} ativa(s) + 1 Despertar</small></h2>
    <div class="slots">${slots.join("")}</div>
    <div class="row" style="margin-bottom:12px"><span class="muted" style="font-size:13px">Clique numa técnica para pôr ou tirar.</span><span class="spacer"></span>
      ${changed ? `<button class="btn" data-act="cancelLoadout">Cancelar</button><button class="btn primary" data-act="saveLoadout">Salvar montagem</button>` : ""}</div>
    <div class="techs">${usable
      .map((id) => {
        const t = getTechnique(id)!;
        const l = getLineage(t.lineage)!;
        const on = cur.includes(id);
        const evo = c.techs[id] ?? 0;
        return `<div class="tech ${on ? "on" : ""}" data-tech="${id}" style="${RVAR(t.kind === "despertar" ? "lendaria" : l.rarity)}">
          <div class="t">${icon(t.kind === "despertar" ? "despertar" : rarityIcon(l.rarity), "ico sm")}${esc(t.name)}${evo ? ` <span class="chip">Evo ${"I".repeat(evo)}</span>` : ""}</div>
          <small>${KIND[t.kind]} · ${l.name} · ${t.cost} fôlego · recarga ${t.cooldown}</small><small>${esc(t.desc)}</small></div>`;
      })
      .join("") || `<p class="muted">Nenhuma técnica liberada. Compre na aba Árvore.</p>`}</div>
  </div>`;
}

function toggleTech(id: string) {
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
      if (actives.length >= S!.slots.actives) return toast(`Só ${S!.slots.actives} ativa(s) no seu nível`, "bad");
      cur.splice(actives.length, 0, id);
    }
  }
  draft = cur;
  render();
}

function lineagesTab(c: Char) {
  const s = S!;
  const order = ["mitica", "lendaria", "epica", "rara", "comum"];
  const owned = Object.keys(c.owned).map((id) => getLineage(id)!).filter(Boolean).sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
  const slots = [0, 1, 2]
    .map((i) => {
      const id = c.lineages[i];
      const l = id ? getLineage(id) : null;
      const lock = i >= s.slots.lineages;
      return `<div class="lslot ${l ? "full" : ""}" style="${l ? RVAR(l.rarity) : ""}">${lock ? icon("area-trancada", "ico lg") : l ? icon(rarityIcon(l.rarity), "ico lg") : icon("carta-virada", "ico lg")}
        <div><div class="muted" style="font-size:12px">${i === 0 ? "Principal (tetos e pontos extras)" : `Espaço ${i + 1} (+1 teto na especialidade)`}</div><b>${lock ? `Libera no nível ${i === 1 ? 10 : 30}` : l ? l.name : "Vazio"}</b></div></div>`;
    })
    .join("");
  return `<div class="card">
    <h2>${icon("carta-virada", "ico md")}Linhagens <small>${owned.length} na coleção · gire mais com /giro</small></h2>
    <div class="lslots">${slots}</div>
    <div class="coll">${owned
      .map((l) => {
        const at = c.lineages.indexOf(l.id);
        const res = Math.max(0, (c.owned[l.id] ?? 1) - 1);
        const canMain = l.position === c.position;
        return `<div class="lcard" style="${RVAR(l.rarity)}">
          <div class="top">${icon(rarityIcon(l.rarity), "ico md")}<div><b>${l.name}</b><div class="muted" style="font-size:12px">${RARITY_LABEL[l.rarity]} · ${l.position === "goleiro" ? "Goleiro" : "Linha"} · ${l.style}${res ? ` · Ressonância ${res}` : ""}</div></div></div>
          <ul>${l.passives.map((p) => `<li><b>${esc(p.name)}</b>: ${esc(p.desc)}</li>`).join("")}</ul>
          <div class="muted" style="font-size:12px">${l.techniques.map((t) => t.name).join(" · ")}</div>
          <div class="row">
            ${at === 0 ? `<span class="chip">Principal</span>` : `<button class="btn sm primary" data-lset="0" data-lid="${l.id}" ${canMain ? "" : "disabled title='A principal precisa ser da sua posição'"}>Principal</button>`}
            ${[1, 2].map((i) => (at === i ? `<span class="chip">Espaço ${i + 1}</span>` : `<button class="btn sm" data-lset="${i}" data-lid="${l.id}" ${i < s.slots.lineages ? "" : "disabled"}>Espaço ${i + 1}</button>`)).join("")}
            ${at > 0 ? `<button class="btn sm danger" data-lout="${l.id}">Tirar</button>` : ""}
            <button class="btn sm" data-tree="${l.id}">Árvore</button>
          </div></div>`;
      })
      .join("")}</div>
    <p class="muted" style="font-size:12px">Trocar linhagem devolve os pontos de atributo de graça (os tetos mudam).</p>
  </div>`;
}

function bag(c: Char) {
  const s = S!;
  const slotsList = (Object.keys(SLOTS) as GearSlot[]).filter((x) => !SLOTS[x].keeperOnly || c.position === "goleiro");
  const byId = new Map(s.items.map((i) => [i.id, i]));
  const equippedIds = new Set(Object.values(c.equipped));
  const equip = slotsList
    .map((sl) => {
      const it = c.equipped[sl] ? byId.get(c.equipped[sl]!) : undefined;
      return it
        ? `<div class="gear" data-item="${it.id}" style="${RVAR(it.rarity)}" title="${esc(itemName(it))}"><small>${SLOTS[sl].name}</small>${icon(slotIcon(sl))}${it.plus ? `<b>+${it.plus}</b>` : ""}</div>`
        : `<div class="gear empty"><small>${SLOTS[sl].name}</small>${icon(slotIcon(sl))}</div>`;
    })
    .join("");
  const order = ["lendaria", "epica", "rara", "comum"];
  const items = [...s.items].sort((a, b) => Number(equippedIds.has(b.id)) - Number(equippedIds.has(a.id)) || order.indexOf(a.rarity) - order.indexOf(b.rarity) || b.plus - a.plus);
  const mats = (Object.entries(c.materials) as [MaterialId, number][]).filter(([, q]) => q > 0);
  return `<div class="grid2" style="grid-template-columns:1fr 360px">
    <div class="card">
      <h2>${icon("bau", "ico md")}Mochila <small>${items.length} item(ns)</small></h2>
      <div class="equip">${equip}</div>
      <div class="mats" style="margin-bottom:14px">${mats.map(([m, q]) => `<span title="${MATERIAL_LABEL[m]}">${icon(MATERIAL_ICON[m], "ico sm")}<b>${q}</b> ${MATERIAL_LABEL[m]}</span>`).join("") || `<span class="muted">Sem materiais</span>`}</div>
      <div class="items">${items
        .map((it) => `<div class="gear ${selItem === it.id ? "sel" : ""}" data-item="${it.id}" style="${RVAR(it.rarity)}" title="${esc(itemName(it))}">${equippedIds.has(it.id) ? `<small>✓</small>` : ""}${icon(slotIcon(it.slot))}${it.plus ? `<b>+${it.plus}</b>` : ""}</div>`)
        .join("") || `<p class="muted">Nada ainda: jogue contra bots e treinos na Activity.</p>`}</div>
    </div>
    <div class="drawer">${itemDrawer(c)}</div>
  </div>`;
}

function itemDrawer(c: Char) {
  const it = selItem ? S!.items.find((x) => x.id === selItem) : null;
  if (!it) return `<div class="card"><h2>${icon("material-travas", "ico md")}Forja</h2><p class="muted" style="font-size:13.5px;line-height:1.5">Clique num item para ver os efeitos, equipar, aprimorar (+1 a +5 nunca falha), reforjar um efeito ou desmontar.</p></div>`;
  const equipped = c.equipped[it.slot] === it.id;
  const up = upgradeCost(it);
  const chance = upgradeChance(it);
  const rf = reforgeCost(it);
  const dm = dismantleYield(it);
  const canUp = it.plus < MAX_PLUS && c.coins >= up.coins && (c.materials[up.material] ?? 0) >= up.qty;
  const canRf = c.coins >= rf.coins && (c.materials.fragmento ?? 0) >= rf.qty;
  const keeperOnly = SLOTS[it.slot].keeperOnly && c.position !== "goleiro";
  return `<div class="card" style="${RVAR(it.rarity)}">
    <div class="row">${icon(slotIcon(it.slot), "ico xl")}<div><div class="muted" style="font-size:12px">${RARITY_LABEL[it.rarity]} · qualidade ${it.quality}%</div><h3 style="margin:2px 0">${esc(itemName(it))}</h3>${equipped ? `<span class="chip" style="color:var(--ok)">Equipado</span>` : ""}</div></div>
    <div class="sec-title">Efeitos</div>
    <ul class="fx">${itemStats(it).map((st) => `<li>${statLabel(st)}</li>`).join("")}${it.unique ? `<li>${icon("despertar", "ico xs")} <b>${UNIQUE_INFO[it.unique].name}</b>: ${UNIQUE_INFO[it.unique].desc}</li>` : ""}</ul>
    <div class="sec-title">Ações</div>
    <div style="display:grid;gap:8px;margin-top:8px">
      ${equipped ? `<button class="btn" data-unequip="${it.slot}">Desequipar</button>` : `<button class="btn primary" data-equip="${it.id}" ${keeperOnly ? "disabled" : ""}>Equipar</button>`}
      <button class="btn gold" data-up="${it.id}" ${canUp ? "" : "disabled"}>${it.plus >= MAX_PLUS ? "No máximo" : `Aprimorar +${it.plus + 1} · ${Math.round(chance * 100)}% · ${icon("moeda-jogo", "ico xs")}${up.coins} · ${icon(MATERIAL_ICON[up.material], "ico xs")}${up.qty}`}</button>
      ${it.secondaries.map((st, i) => `<button class="btn" data-reforge="${it.id}" data-index="${i}" ${canRf ? "" : "disabled"}>Reforjar "${statLabel(st)}" · ${icon("moeda-jogo", "ico xs")}${rf.coins} · ${icon("fragmento", "ico xs")}${rf.qty}</button>`).join("")}
      <button class="btn danger" data-dismantle="${it.id}">${confirmDismantle ? "Clique de novo para confirmar" : "Desmontar"} · rende ${Object.entries(dm).map(([m, q]) => `${icon(MATERIAL_ICON[m as MaterialId], "ico xs")}${q}`).join(" ")}</button>
    </div>
    ${it.fails ? `<p class="muted" style="font-size:12px">Garantia acumulada: +${it.fails * 15}% no próximo aprimoramento.</p>` : ""}
  </div>`;
}

// ---------- cliques ----------

document.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-reveal],[data-wkflip],[data-shsub],[data-shop],[data-pass],[data-pblock],[data-pfilter],[data-wk],[data-pack],[data-packm],[data-goto],[data-tact],[data-fact],[data-sub],[data-flow],[data-tab],[data-act],[data-step],[data-spend],[data-lin],[data-node],[data-buy],[data-tech],[data-lset],[data-lout],[data-tree],[data-item],[data-equip],[data-unequip],[data-up],[data-reforge],[data-dismantle]");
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
  if (d.pass === "claim") return void guarded({ type: "passClaim", level: Number(d.level), track: d.track }, undefined, (j) => toast(`Resgatado: ${j.claimed?.[0]?.label ?? "recompensa"}${j.claimed?.[0]?.note ? ` (${j.claimed[0].note})` : ""}`));
  if (d.pass === "claimAll") return void guarded({ type: "passClaimAll" }, undefined, (j) => toast(`${j.claimed?.length ?? 0} recompensa(s) resgatada(s)`));
  if (d.pblock !== undefined) { passBlock = Number(d.pblock); passOnly = false; tab = "perfil"; profSub = "passe"; render(); return; }
  if (d.pfilter === "only") { passOnly = !passOnly; render(); return; }
  if (d.wkflip) { flipCard(d.wkflip, S.weekly); return; }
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
  if (d.tact === "roll") return void act({ type: "traitRoll" });
  if (d.tact === "buy") return void act({ type: "traitBuySlot" }, "Espaço comprado");
  if (d.tact === "choose") return void act({ type: "traitChoose", id: d.id }, "Traço Mítico escolhido!");
  if (d.tact === "test") return void act({ type: "testTrait", slot: Number(d.slot), id: d.id ?? null }, d.id ? "Traço colocado" : "Traço tirado");
  if (d.fact === "starter") return void act({ type: "flowStarter", id: d.id }, "Flow inicial escolhido!");
  if (d.fact === "equip") return void act({ type: "flowEquip", id: d.id }, "Flow equipado");
  if (d.fact === "unequip") return void act({ type: "flowEquip", id: null }, "Flow tirado");
  if (d.fact === "roll1") return void act({ type: "flowRoll", count: 1 });
  if (d.fact === "roll10") return void act({ type: "flowRoll", count: 10 });
  if (d.flow) {
    if (d.flow === "open") flowOpen = true;
    else if (d.flow === "close" && (ev.target === el || el.tagName === "BUTTON")) flowOpen = false;
    else return;
    render();
    return;
  }
  if (d.sub) { profSub = d.sub as typeof profSub; tab = "perfil"; location.hash = profSub === "geral" ? "perfil" : profSub; render(); window.scrollTo({ top: 0 }); return; }
  if (d.tab) { tab = d.tab as Tab; if (tab === "perfil") profSub = "geral"; if (tab === "shards") shardSub = "geral"; location.hash = tab; draft = null; flowOpen = false; render(); return; }
  if (d.act === "sair") { void fetch("/api/site/sair", { method: "POST" }).then(() => loginScreen()); return; }
  if (d.act === "autoAttrs") return void act({ type: "autoAttrs", on: !c.autoAttrs });
  if (d.act === "resetAttrs") return void act({ type: "resetAttrs" }, "Pontos devolvidos");
  if (d.act === "autoTree") return void act({ type: "autoTree", on: !c.autoTree });
  if (d.act === "resetTree") return void act({ type: "resetTree" }, "Árvore refeita");
  if (d.act === "saveLoadout") { const ids = draft; draft = null; return void act({ type: "loadout", ids }, "Montagem salva"); }
  if (d.act === "cancelLoadout") { draft = null; render(); return; }
  if (d.step) { attrStep = Number(d.step); render(); return; }
  if (d.spend) return void act({ type: "spend", attr: d.spend, n: attrStep });
  if (d.lin) { treeLin = d.lin; selNode = null; render(); return; }
  if (d.buy) return void act({ type: "buy", node: d.buy }, "Nó comprado");
  if (d.node) { selNode = d.node; render(); return; }
  if (d.tech) return toggleTech(d.tech);
  if (d.lset) return void act({ type: "lineage", slot: Number(d.lset), id: d.lid }, "Linhagem trocada");
  if (d.lout) return void act({ type: "lineage", slot: c.lineages.indexOf(d.lout), id: null }, "Linhagem tirada");
  if (d.tree) { treeLin = d.tree; tab = "arvore"; location.hash = tab; selNode = null; render(); return; }
  if (d.equip) return void act({ type: "equip", item: d.equip }, "Equipado");
  if (d.unequip) return void act({ type: "unequip", slot: d.unequip }, "Desequipado");
  if (d.up) return void act({ type: "upgrade", item: d.up });
  if (d.reforge) return void act({ type: "reforge", item: d.reforge, index: Number(d.index) }, "Efeito reforjado");
  if (d.dismantle) {
    if (!confirmDismantle) { confirmDismantle = true; render(); return; }
    confirmDismantle = false;
    selItem = null;
    return void act({ type: "dismantle", item: d.dismantle }, "Desmontado: materiais na mochila");
  }
  if (d.item) { selItem = d.item; confirmDismantle = false; render(); return; }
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
  if (!S) { if (tab === "guias") { tab = "perfil"; loginScreen(); } return; }
  if (h === "missoes" || h === "passe") { if (tab !== "perfil" || profSub !== h) { tab = "perfil"; profSub = h; render(); } return; }
  if (h === "pacotes") { if (tab !== "shards" || shardSub !== "geral") { tab = "shards"; shardSub = "geral"; render(); } return; }
  if (h === "loja-semanal") { if (tab !== "shards" || shardSub !== "semanal") { tab = "shards"; shardSub = "semanal"; render(); } return; }
  if (h === "shards" && tab === "shards" && shardSub !== "geral") { shardSub = "geral"; render(); return; }
  if (TABS.some(([k]) => k === h) && (h !== tab || (h === "perfil" && profSub !== "geral"))) { tab = h as Tab; profSub = "geral"; render(); }
});

bindGuides(toast);
// prévia dos visuais no jogador da conta (loja semanal, compra e coleção)
bindTryOn(() => (S?.char ? { photo: photoUrl(), name: S.char.name } : null), getCosmetic);
document.addEventListener("click", (ev) => {
  if ((ev.target as HTMLElement).closest("[data-anon='entrar']")) { tab = "perfil"; window.history.replaceState(null, "", "#perfil"); loginScreen(); }
});

addEventListener("keydown", (e) => {
  if (e.key === "Escape" && (flowOpen || reveal || passAsk || wkAsk || wkReset || packAsk) && !busy) { flowOpen = false; reveal = null; passAsk = false; wkAsk = null; wkReset = null; packAsk = null; render(); }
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

void load();
