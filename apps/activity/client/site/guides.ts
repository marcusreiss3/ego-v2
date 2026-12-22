// Aba Guias do portal: central pública (não precisa de login) para começar a jogar e consultar regras.
// O conteúdo vem de @ego/content (guides.ts), com os números das mesmas constantes que o jogo usa.
// Rotas: #guias (capa: busca, primeiros passos e os guias do assunto escolhido) · #guias/<slug> (um guia, em seções).
// A busca filtra por nome do sistema, comando e texto.

import {
  COMMAND_REFERENCE,
  GUIDES,
  GUIDE_CATEGORIES,
  GUIDE_STATUS_LABEL,
  foldText,
  getGuide,
  guideSearchText,
  type Guide,
  type GuideBlock,
} from "@ego/content";
import { icon } from "../icons";
import { faiscas } from "./festa";
import { glyph } from "./glyphs";

let slug: string | null = null;
let query = "";
/** Assunto aberto na capa. */
let assunto = "personagem";
const INDEX = GUIDES.map((g) => ({ g, text: guideSearchText(g), title: foldText(g.title) }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** **negrito** e `código` (o resto é escapado). */
const md = (s: string) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

/** Lê a rota do hash ("guias" ou "guias/<slug>"). Devolve true se mudou de artigo. */
export function setGuideRoute(hash: string): boolean {
  const s = hash.split("/")[1] ?? null;
  const next = s && getGuide(decodeURIComponent(s)) ? decodeURIComponent(s) : null;
  const changed = next !== slug;
  slug = next;
  const cat = next ? getGuide(next)!.cat : "inicio";
  if (cat !== "inicio") assunto = cat;
  // navegar (clicar num resultado ou no menu) fecha a busca
  query = "";
  return changed;
}

export const isGuideHash = (h: string) => h === "guias" || h.startsWith("guias/");

const statusChip = (g: Guide) => `<span class="g-status ${g.status}">${GUIDE_STATUS_LABEL[g.status]}</span>`;
const catOf = (g: Guide) => GUIDE_CATEGORIES.find((c) => c.id === g.cat)!;

function search(q: string): Guide[] {
  const words = foldText(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return INDEX.filter((x) => words.every((w) => x.text.includes(w)))
    .sort((a, b) => Number(words.some((w) => b.title.includes(w))) - Number(words.some((w) => a.title.includes(w))))
    .map((x) => x.g);
}

// ---------- blocos ----------

function commandsTable(staff: boolean): string {
  const rows = COMMAND_REFERENCE.filter((c) => !!c.staff === staff);
  return `<div class="g-table"><table><thead><tr><th>Comando</th><th>O que faz</th><th>Requisitos</th></tr></thead><tbody>${rows
    .map((c) => `<tr id="cmd-${esc(c.name.slice(1).split(" ")[0])}"><td><a href="#guias/${c.guide}"><code>${esc(c.name)}</code></a></td><td>${md(c.what)}</td><td>${md(c.reqs)}</td></tr>`)
    .join("")}</tbody></table></div>`;
}

function block(b: GuideBlock): string {
  switch (b.t) {
    case "h":
      return ""; // vira o título da seção (secoes)
    case "p":
      return `<p>${md(b.text)}</p>`;
    case "list":
      return `<ul class="g-list">${b.items.map((x) => `<li>${md(x)}</li>`).join("")}</ul>`;
    case "steps":
      return `<ol class="g-steps">${b.items.map((x) => `<li>${md(x)}</li>`).join("")}</ol>`;
    case "table":
      return `<div class="g-table"><table><thead><tr>${b.head.map((h) => `<th>${md(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    case "tip":
      return `<div class="g-tip">${icon("aviso")}<p>${md(b.text)}</p></div>`;
    case "example":
      return `<div class="g-example"><small>${esc(b.title)}</small><p>${md(b.text)}</p></div>`;
    case "commands":
      return commandsTable(!!b.staff);
  }
}

// ---------- telas ----------

/** Sala de fundo de cada assunto (public/arte). */
const SALA: Record<string, string> = { personagem: "sala-linhagens", progressao: "sala-treino", partidas: "sala-estadio", habilidades: "sala-giro", economia: "sala-loja", comandos: "sala-perfil" };
/** Ícone de cada guia (assets/icons). */
const ICONE: Record<string, string> = {
  "primeiros-passos": "bola", "criar-ficha": "ficha-nome", tutorial: "apito",
  atributos: "acao-chute", linhagens: "ficha-linhagem", raridades: "raridade-mitica", giros: "giro", tracos: "ficha-traco", arvore: "despertar",
  evoluir: "trofeu-copa", "xp-e-niveis": "xp", "rp-automatico": "editar", treino: "treino", missoes: "missao", maestria: "ranking", builds: "check-in", recompensas: "presente", materiais: "essencia-rara",
  activity: "portal", controles: "relogio", acoes: "acao-desarme", goleiro: "luvas-goleiro", folego: "folego", efeitos: "estado-desequilibrado", eventos: "trofeu-regional", "blue-lock": "trofeu-bluelock",
  tecnicas: "estado-embalado", "fluxo-e-despertar": "estado-em-fluxo", flow: "fluxo",
  mochila: "chuteira", moedas: "moeda-jogo", "ego-shards": "moeda-premium", cosmeticos: "visual-aura", "passe-de-batalha": "passe-temporada", comandos: "guia",
};
const arteGuia = (g: Guide) => icon(ICONE[g.slug] ?? "guia");
const doAssunto = (id: string) => GUIDES.filter((g) => g.cat === id);
const busca = () => `<label class="g-busca"><span>Buscar</span><input id="gq" type="search" placeholder="Ex.: fôlego, giro, /treino" value="${esc(query)}" autocomplete="off" aria-label="Buscar nos guias"></label>`;
const ficha = (g: Guide, i = 0) => `<a class="g-ficha" href="#guias/${g.slug}" style="--i:${i}">${arteGuia(g)}<span><b>${esc(g.title)}</b>${statusChip(g)}<small>${md(g.summary)}</small></span></a>`;

function results(q: string): string {
  const hits = search(q);
  if (!hits.length) return `<div class="empty">${icon("guia", "ico xl")}<b>Nada encontrado para “${esc(q)}”</b><p>Tente o nome do sistema (fôlego, giro, maestria) ou um comando (/treino, /mochila).</p></div>`;
  return `<section class="g-lista"><h2>${hits.length} guia${hits.length > 1 ? "s" : ""} para “${esc(q)}”</h2><div>${hits.map((g) => ficha(g)).join("")}</div></section>`;
}

function home(): string {
  const cat = GUIDE_CATEGORIES.find((c) => c.id === assunto)!;
  return `<section class="g-passos"><h2>Novo por aqui? Siga esta ordem</h2><div>${doAssunto("inicio")
      .map((g, k) => `<a href="#guias/${g.slug}" style="--i:${k}"><i>${k + 1}</i>${arteGuia(g)}<span><b>${esc(g.title)}</b><small>${md(g.summary)}</small></span></a>`)
      .join("")}</div></section>
    <section class="g-ass"><h2>Escolha um assunto</h2>
      <div class="g-cats" role="group" aria-label="Assuntos">${GUIDE_CATEGORIES.filter((c) => c.id !== "inicio")
        .map((c, k) => `<button data-gcat="${c.id}" aria-pressed="${c.id === cat.id}" style="--i:${k}"><img class="g-sala" src="/arte/${SALA[c.id]}.webp" alt="">${glyph(c.glyph, "gl")}<b>${esc(c.title)}</b><small>${doAssunto(c.id).length} guia${doAssunto(c.id).length > 1 ? "s" : ""}</small></button>`)
        .join("")}</div>
      <div class="g-lista" id="glista"><div>${doAssunto(cat.id).map(ficha).join("")}</div></div></section>`;
}

/** Corta o texto do guia nas seções que ele já tem (cada subtítulo abre uma). */
function secoes(g: Guide): { titulo: string | null; blocos: GuideBlock[] }[] {
  const out: { titulo: string | null; blocos: GuideBlock[] }[] = [];
  for (const b of g.body) {
    if (b.t === "h") out.push({ titulo: b.text, blocos: [] });
    else if (out.length) out.at(-1)!.blocos.push(b);
    else out.push({ titulo: null, blocos: [b] });
  }
  return out;
}

function article(g: Guide): string {
  const cat = catOf(g);
  const irmaos = doAssunto(g.cat);
  const k = irmaos.indexOf(g);
  const prev = irmaos[k - 1], next = irmaos[k + 1];
  const related = (g.related ?? []).map(getGuide).filter((x): x is Guide => !!x);
  const ss = secoes(g);
  const titulos = ss.filter((s) => s.titulo).length;
  return `<article class="g-art">
    ${irmaos.length > 1 ? `<nav class="g-irmaos" aria-label="${esc(cat.title)}">${irmaos.map((x) => `<a href="#guias/${x.slug}" ${x === g ? `aria-current="page"` : ""}>${arteGuia(x)}${esc(x.title)}</a>`).join("")}</nav>` : ""}
    <header class="g-capa"><span class="pal-raio" aria-hidden="true"></span>${faiscas(8)}<div class="g-ic">${arteGuia(g)}</div>
      <div><h1>${esc(g.title)}</h1>${statusChip(g)}<p>${md(g.summary)}</p></div></header>
    <dl class="g-fatos"><div>${icon("portal")}<dt>Onde fica</dt><dd>${md(g.where)}</dd></div>
      <div>${icon("check-in")}<dt>O que precisa</dt><dd>${g.reqs.length ? g.reqs.map(md).join("<br>") : "Nada, é só usar"}</dd></div></dl>
    ${g.status !== "ativo" ? `<div class="g-tip warn">${glyph("cadeado", "ico")}<p>${g.status === "futuro" ? "<b>Em breve:</b> este sistema ainda está em definição. O que está aqui pode mudar." : "<b>Em parte:</b> parte deste sistema ainda está em definição; o que está descrito abaixo já vale no jogo."}</p></div>` : ""}
    ${titulos > 1 ? `<div class="g-indice" role="group" aria-label="Neste guia">${ss.map((s, n) => (s.titulo ? `<button data-gsec="${n}">${md(s.titulo)}</button>` : "")).join("")}</div>` : ""}
    <div class="g-body">${ss.map((s, n) => `<section id="gsec-${n}">${s.titulo ? `<h2>${md(s.titulo)}</h2>` : ""}${s.blocos.map(block).join("")}</section>`).join("")}</div>
    ${related.length ? `<section class="g-lista"><h2>Veja também</h2><div>${related.map(ficha).join("")}</div></section>` : ""}
    <div class="g-pager">${prev ? `<a href="#guias/${prev.slug}">${icon("anterior")}<span><small>Anterior</small>${esc(prev.title)}</span></a>` : "<span></span>"}${next ? `<a class="prox" href="#guias/${next.slug}"><span><small>Próximo</small>${esc(next.title)}</span>${icon("proxima")}</a>` : ""}</div>
  </article>`;
}

function main(): string {
  if (query.trim()) return results(query);
  const g = slug ? getGuide(slug) : null;
  return g ? article(g) : home();
}

export function guidesTab(): string {
  const g = slug ? getGuide(slug) : null;
  const topo = g
    ? `<div class="g-barra"><a class="btn" href="#guias">${icon("anterior")}Todos os guias</a>${busca()}<button class="ghost" data-gcopy title="Copiar o link deste guia">Copiar link</button></div>`
    : `<header class="g-hero"><span class="pal-raio" aria-hidden="true"></span>${faiscas(12)}<div class="g-ic">${icon("guia")}</div><div><h1>Guias do jogo</h1><p>Procure uma regra ou escolha um assunto. Os números vêm direto do jogo.</p>${busca()}</div></header>`;
  return `<div class="guides">${topo}<div id="gmain">${main()}</div></div>`;
}

/** Busca ao digitar e "copiar link" (ligado uma vez; funciona com ou sem login). */
export function bindGuides(toast: (msg: string, tone?: "good" | "bad") => void) {
  document.addEventListener("input", (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el.id !== "gq") return;
    query = el.value;
    const m = document.getElementById("gmain");
    if (m) m.innerHTML = main();
  });
  document.addEventListener("click", (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-gcopy],[data-gcat],[data-gsec]");
    if (!el) return;
    if (el.dataset.gsec) return void document.getElementById(`gsec-${el.dataset.gsec}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (el.dataset.gcat) {
      // só troca a lista: os cartões de assunto ficam no lugar (sem piscar as imagens)
      assunto = el.dataset.gcat;
      document.querySelectorAll<HTMLElement>("[data-gcat]").forEach((b) => b.setAttribute("aria-pressed", String(b === el)));
      const l = document.getElementById("glista");
      if (l) l.innerHTML = `<div class="nova">${doAssunto(assunto).map(ficha).join("")}</div>`;
      return;
    }
    const url = location.href;
    void navigator.clipboard?.writeText(url).then(
      () => toast("Link copiado", "good"),
      () => toast(url, "good"),
    );
  });
}
