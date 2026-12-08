// Portal do EGO (fase 10): perfil e atributos, árvore de habilidades, montagem, linhagens e mochila.
// Toda mudança vai para /api/site/action e o servidor valida de novo; aqui só mostra.

import {
  AREA_LABEL,
  ATTR_LABEL,
  MATERIAL_LABEL,
  MAX_PLUS,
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
  type TechDef,
  type TechLevel,
  type TreeNode,
} from "@ego/content";
import { MATERIAL_ICON, RARITY_LABEL, icon, rarityIcon, slotIcon } from "../icons";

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
  matches: { id: number; mode: string; team: string; winner: string }[];
};

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const ATTR_ICON: Record<AttrKey, string> = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };
const RVAR = (r: string) => `--rar: var(--${r})`;

let S: State | null = null;
let tab = (location.hash.slice(1) || "perfil") as "perfil" | "arvore" | "montagem" | "linhagens" | "mochila";
let treeLin: string | null = null;
let selNode: string | null = null;
let selItem: string | null = null;
let draft: string[] | null = null;
let confirmDismantle = false;
let attrStep = 1;

// ---------- servidor ----------

async function load() {
  const r = await fetch("/api/site/state", { cache: "no-store" });
  if (r.status === 401) return loginScreen();
  S = (await r.json()) as State;
  render();
}

async function act(body: Record<string, unknown>, okMsg?: string) {
  const r = await fetch("/api/site/action", { method: "POST", headers: { "Content-Type": "application/json", "X-EGO": "1" }, body: JSON.stringify(body) });
  if (r.status === 401) return loginScreen();
  const j = await r.json();
  if (j.state) S = j.state;
  if (!j.ok) toast(j.error ?? "Não deu", "bad");
  else if (body.type === "upgrade") toast(j.success ? "Aprimorado!" : `Falhou (${Math.round((j.chance ?? 0) * 100)}%) — a garantia subiu`, j.success ? "good" : "bad");
  else if (okMsg) toast(okMsg, "good");
  render();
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
  $("#nav").innerHTML = "";
  $("#me").innerHTML = "";
  $("#app").innerHTML = `
    <div class="login card">
      ${icon("check-in", "ico xl")}
      <h2 style="justify-content:center">Entrar no portal</h2>
      ${err ? `<p style="color:var(--bad)">O link expirou ou já foi usado. Peça outro.</p>` : ""}
      <p class="muted">No Discord, use o comando <code>/site</code> e clique em <b>Abrir o portal</b>. O link é pessoal e vale por 10 minutos.</p>
      ${local ? `<form id="dev" class="row" style="justify-content:center"><input name="nome" placeholder="Nome de teste" style="background:var(--bg2);border:1px solid var(--line);border-radius:9px;padding:8px 10px;color:var(--text)"><button class="btn">Entrar (teste local)</button></form>` : ""}
    </div>`;
  const f = document.getElementById("dev") as HTMLFormElement | null;
  if (f) f.onsubmit = (e) => { e.preventDefault(); location.href = `/site/dev?nome=${encodeURIComponent(new FormData(f).get("nome") as string || "Dev")}`; };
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

const TABS: [typeof tab, string, string][] = [
  ["perfil", "Perfil", "xp"],
  ["arvore", "Árvore", "despertar"],
  ["montagem", "Montagem", "check-in"],
  ["linhagens", "Linhagens", "carta-virada"],
  ["mochila", "Mochila", "bau"],
];

function header(c: Char) {
  $("#nav").innerHTML = TABS.map(([k, l, ic]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${icon(ic, "ico sm")}${l}</button>`).join("");
  const l = getLineage(c.lineages[0]);
  $("#me").innerHTML = `${l ? icon(rarityIcon(l.rarity), "ico sm") : ""}<b>${esc(c.name)}</b><span class="chip hide-sm">${icon("xp", "ico xs")}Nv ${c.level}</span><span class="chip">${icon("moeda-jogo", "ico xs")}${num(c.coins)}</span><button class="ghost" data-act="sair">Sair</button>`;
}

// ---------- telas ----------

function render() {
  if (!S?.char) {
    $("#app").innerHTML = `<div class="login card">${icon("check-in", "ico xl")}<p>Você ainda não tem ficha. Use <b>/ficha</b> no Discord.</p></div>`;
    return;
  }
  header(S.char);
  const c = S.char;
  const html = tab === "perfil" ? profile(c) : tab === "arvore" ? tree(c) : tab === "montagem" ? loadout(c) : tab === "linhagens" ? lineagesTab(c) : bag(c);
  $("#app").innerHTML = html;
}

function profile(c: Char) {
  const s = S!;
  const l = getLineage(c.lineages[0])!;
  const keys: AttrKey[] = c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"];
  const res = s.matches.map((m) => (m.winner === "draw" ? `<span class="m d">E</span>` : m.winner === m.team ? `<span class="m w">V</span>` : `<span class="m l">D</span>`)).join("");
  return `
  <div class="grid2">
    <div class="card" style="${RVAR(l.rarity)}">
      <div class="hero">
        <div class="avatar">${icon(rarityIcon(l.rarity), "ico lg")}</div>
        <div><h1>${esc(c.name)}</h1><div class="muted">${l.name} · ${RARITY_LABEL[l.rarity]} · ${c.position === "goleiro" ? "Goleiro" : "Linha"}</div></div>
      </div>
      <div class="row" style="margin-top:14px"><b>Nível ${c.level}</b><span class="spacer"></span><span class="muted">${s.xpNeed ? `${c.xp}/${s.xpNeed} XP` : "nível máximo"}</span></div>
      <div class="xpbar"><div style="width:${s.xpNeed ? Math.round((c.xp / s.xpNeed) * 100) : 100}%"></div></div>
      <div class="stats">
        <div class="stat">${icon("moeda-jogo", "ico md")}<div><b>${num(c.coins)}</b><small>moedas</small></div></div>
        <div class="stat">${icon("trofeu-regional", "ico md")}<div><b>${AREA_LABEL[c.area]}</b><small>área</small></div></div>
        <div class="stat">${icon("despertar", "ico md")}<div><b>${s.techPoints.free}/${s.techPoints.total}</b><small>pontos de técnica</small></div></div>
        <div class="stat">${icon("estado-embalado", "ico md")}<div><b>${c.streak}</b><small>vitórias seguidas</small></div></div>
      </div>
      <div class="sec-title">Últimas partidas</div>
      <div class="matches" style="margin-top:6px">${res || `<span class="muted">nenhuma ainda</span>`}</div>
    </div>
    <div class="card">
      <h2>${icon("treino", "ico md")}Atributos <small>${c.freePoints} ponto(s) livre(s) de ${s.attrPoints}</small></h2>
      <div class="row" style="margin-bottom:6px">
        <span class="toggle ${c.autoAttrs ? "on" : ""}" data-act="autoAttrs"><i></i>Distribuir sozinho ao subir de nível</span>
        <span class="spacer"></span>
        ${[1, 5].map((n) => `<button class="btn sm ${attrStep === n ? "primary" : ""}" data-step="${n}">+${n}</button>`).join("")}
        <button class="btn sm danger" data-act="resetAttrs">${s.respecCost ? `Redistribuir (${num(s.respecCost)})` : "Redistribuir (grátis)"}</button>
      </div>
      ${keys
        .map((k) => {
          const v = c.attrs[k], cap = s.caps[k];
          return `<div class="attr">${icon(ATTR_ICON[k], "ico md")}<b>${ATTR_LABEL[k]}</b>
            <div class="capbar"><div class="fill" style="width:${(v / 20) * 100}%"></div><div class="cap" style="left:${(cap / 20) * 100}%"></div></div>
            <div class="val">${v}<small>/${cap}</small></div>
            <button class="btn sm primary" data-spend="${k}" ${!c.freePoints || v >= cap ? "disabled" : ""}>+${attrStep}</button></div>`;
        })
        .join("")}
      <p class="muted" style="font-size:12px;margin:10px 0 0">A linha dourada é o teto da linhagem principal (+1 da especialidade de cada secundária e dos talentos de teto).</p>
    </div>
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
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-tab],[data-act],[data-step],[data-spend],[data-lin],[data-node],[data-buy],[data-tech],[data-lset],[data-lout],[data-tree],[data-item],[data-equip],[data-unequip],[data-up],[data-reforge],[data-dismantle]");
  if (!el || !S) return;
  const d = el.dataset;
  const c = S.char!;
  if (d.tab) { tab = d.tab as typeof tab; location.hash = tab; draft = null; render(); return; }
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
  if (TABS.some(([k]) => k === h) && h !== tab) { tab = h as typeof tab; render(); }
});

void load();
