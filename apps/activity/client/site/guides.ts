// Aba Guias do portal: central pública (não precisa de login) para começar a jogar e consultar regras.
// O conteúdo vem de @ego/content (guides.ts), com os números das mesmas constantes que o jogo usa.
// Rotas: #guias (início) · #guias/<slug> (artigo). A busca filtra por nome do sistema, comando e texto.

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
import { glyph } from "./glyphs";

let slug: string | null = null;
let query = "";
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
      return `<h3>${md(b.text)}</h3>`;
    case "p":
      return `<p>${md(b.text)}</p>`;
    case "list":
      return `<ul class="g-list">${b.items.map((x) => `<li>${md(x)}</li>`).join("")}</ul>`;
    case "steps":
      return `<ol class="g-steps">${b.items.map((x) => `<li>${md(x)}</li>`).join("")}</ol>`;
    case "table":
      return `<div class="g-table"><table><thead><tr>${b.head.map((h) => `<th>${md(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    case "tip":
      return `<div class="g-tip">${glyph("alvo", "gl sm")}<p>${md(b.text)}</p></div>`;
    case "example":
      return `<div class="g-example"><small>${esc(b.title)}</small><p>${md(b.text)}</p></div>`;
    case "commands":
      return commandsTable(!!b.staff);
  }
}

// ---------- telas ----------

function side(): string {
  // no celular o menu começa recolhido (a página inicial já lista tudo); no computador, sempre aberto
  const compact = typeof matchMedia === "function" && matchMedia("(max-width: 900px)").matches;
  const open = !compact;
  return `<aside class="g-side card">
    <label class="g-search">${glyph("busca", "gl sm")}<input id="gq" type="search" placeholder="Buscar sistema ou comando…" value="${esc(query)}" autocomplete="off" aria-label="Buscar nos guias"></label>
    <details class="g-menu" ${open ? "open" : ""}><summary>${glyph("guia", "gl sm")}Categorias</summary>
    <div class="g-cats" role="navigation" aria-label="Categorias">
      <a href="#guias" class="g-home ${!slug ? "on" : ""}">${glyph("guia", "gl sm")}Início dos guias</a>
      ${GUIDE_CATEGORIES.map((c) => `<div class="g-cat"><b>${glyph(c.glyph, "gl sm")}${esc(c.title)}</b>${GUIDES.filter((g) => g.cat === c.id)
        .map((g) => `<a href="#guias/${g.slug}" class="${slug === g.slug ? "on" : ""}">${esc(g.title)}${g.status !== "ativo" ? ` <i class="dot ${g.status}" title="${GUIDE_STATUS_LABEL[g.status]}"></i>` : ""}</a>`)
        .join("")}</div>`).join("")}
    </div></details>
  </aside>`;
}

function results(q: string): string {
  const hits = search(q);
  if (!hits.length) return `<div class="empty">${glyph("busca", "gl lg")}<b>Nada encontrado para “${esc(q)}”</b><p>Tente o nome do sistema (fôlego, giro, maestria) ou um comando (/treino, /mochila).</p></div>`;
  return `<p class="muted g-count">${hits.length} guia${hits.length > 1 ? "s" : ""} para “${esc(q)}”</p><div class="g-results">${hits
    .map((g) => `<a class="g-hit" href="#guias/${g.slug}"><small>${glyph(catOf(g).glyph, "gl xs")}${esc(catOf(g).title)}</small><b>${esc(g.title)} ${statusChip(g)}</b><span>${md(g.summary)}</span></a>`)
    .join("")}</div>`;
}

function home(): string {
  const start = ["primeiros-passos", "criar-ficha", "tutorial"].map((s) => getGuide(s)!);
  return `<div class="card g-hero">
      <div>${glyph("guia", "gl xl")}</div>
      <div><h1>Guias do EGO PROJECT</h1><p>Tudo para começar a jogar e para consultar as regras no meio de uma partida ou montando a build. Os números vêm direto do jogo.</p></div>
    </div>
    <div class="card g-start"><h2>${glyph("bola", "gl md")}Comece por aqui</h2><div class="g-start-list">${start
      .map((g, k) => `<a href="#guias/${g.slug}"><span class="n">${k + 1}</span><div><b>${esc(g.title)}</b><small>${md(g.summary)}</small></div></a>`)
      .join("")}</div></div>
    <div class="g-grid">${GUIDE_CATEGORIES.filter((c) => c.id !== "inicio")
      .map((c) => `<div class="card g-catcard"><h2>${glyph(c.glyph, "gl md")}${esc(c.title)}</h2><p class="muted">${esc(c.blurb)}</p><ul>${GUIDES.filter((g) => g.cat === c.id)
        .map((g) => `<li><a href="#guias/${g.slug}">${esc(g.title)}</a>${g.status !== "ativo" ? statusChip(g) : ""}</li>`)
        .join("")}</ul></div>`).join("")}</div>`;
}

function article(g: Guide): string {
  const cat = catOf(g);
  const sib = GUIDES.filter((x) => x.cat === g.cat);
  const k = sib.indexOf(g);
  const prev = sib[k - 1];
  const next = sib[k + 1];
  const related = (g.related ?? []).map(getGuide).filter((x): x is Guide => !!x);
  return `<article class="card g-art">
    <div class="g-crumb"><a href="#guias">Guias</a> › <span>${esc(cat.title)}</span></div>
    <div class="g-title"><h1>${esc(g.title)}</h1>${statusChip(g)}<button class="ghost" data-gcopy title="Copiar o link deste guia">Copiar link</button></div>
    <dl class="g-facts">
      <div><dt>O que faz</dt><dd>${md(g.summary)}</dd></div>
      <div><dt>Onde acessar</dt><dd>${md(g.where)}</dd></div>
      <div><dt>Requisitos</dt><dd>${g.reqs.length ? g.reqs.map(md).join("<br>") : "Nenhum"}</dd></div>
    </dl>
    ${g.status !== "ativo" ? `<div class="g-tip warn">${glyph("cadeado", "gl sm")}<p>${g.status === "futuro" ? "<b>Em breve:</b> este sistema ainda está em definição. O que está aqui pode mudar." : "<b>Em parte:</b> parte deste sistema ainda está em definição; o que está descrito abaixo já vale no jogo."}</p></div>` : ""}
    <div class="g-body">${g.body.map(block).join("")}</div>
    ${related.length ? `<div class="g-related"><small>Veja também</small>${related.map((r) => `<a href="#guias/${r.slug}">${esc(r.title)}</a>`).join("")}</div>` : ""}
    <div class="g-pager">${prev ? `<a href="#guias/${prev.slug}">‹ ${esc(prev.title)}</a>` : "<span></span>"}${next ? `<a href="#guias/${next.slug}">${esc(next.title)} ›</a>` : ""}</div>
  </article>`;
}

function main(): string {
  if (query.trim()) return results(query);
  const g = slug ? getGuide(slug) : null;
  return g ? article(g) : home();
}

export function guidesTab(): string {
  return `<div class="guides">${side()}<section class="g-main" id="gmain">${main()}</section></div>`;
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
    const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-gcopy]");
    if (!el) return;
    const url = location.href;
    void navigator.clipboard?.writeText(url).then(
      () => toast("Link copiado", "good"),
      () => toast(url, "good"),
    );
  });
}
