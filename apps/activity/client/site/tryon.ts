// Prévia "no seu jogador": passar o mouse (ou tocar, no celular) no ícone de um visual abre um cartão com uma cena
// curta mostrando o efeito no jogador da conta (foto da ficha ou avatar). Cada estilo (fx) tem a sua animação, nas
// cores do item, imitando o que a Activity desenha em campo (aura, trilha, entrada, comemoração) e a moldura do Perfil.
// Só apresentação: não muda nada na conta.

import { COSMETIC_KINDS, type CosmeticDef } from "@ego/content";
import { RARITY_LABEL } from "../icons";

export type TryMe = { photo: string | null; name: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const rep = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");

/** O jogador: foto redonda com o nome embaixo (a inicial, sem foto). */
function token(me: TryMe, extra = "") {
  const face = me.photo ? `<img src="${me.photo}" alt="" draggable="false">` : `<span>${esc(me.name.trim()[0]?.toUpperCase() ?? "?")}</span>`;
  return `<div class="t-tok ${extra}"><div class="t-face">${face}</div><small>${esc(me.name)}</small></div>`;
}

function auraLayer(fx: string) {
  switch (fx) {
    case "chamas":
      return `<div class="t-aura chamas"><i class="ring"></i>${rep(12, (i) => `<b style="--a:${i * 30}deg;--d:${(i * 0.13) % 0.9}s"></b>`)}</div>`;
    case "agua":
      return `<div class="t-aura agua"><i class="ring"></i><div class="orbit">${rep(9, (i) => `<b style="--a:${i * 40}deg;--d:${i * 0.2}s"></b>`)}</div></div>`;
    case "faiscas-ouro":
      return `<div class="t-aura ouro"><i class="ring"></i><i class="ring r2"></i>${rep(10, (i) => `<b style="--x:${Math.round(Math.cos(i * 0.63) * 44)}px;--d:${(i * 0.21) % 1.6}s"></b>`)}</div>`;
    case "eclipse":
      return `<div class="t-aura eclipse"><i class="ring"></i><i class="arc"></i></div>`;
    default: // vortice
      return `<div class="t-aura vortice"><i class="ring"></i>${rep(14, (i) => `<b style="--a:${i * 25.7}deg;--d:${(i % 7) * 0.26}s"></b>`)}</div>`;
  }
}

function trailLayer(fx: string) {
  if (fx === "raio")
    return `<svg class="t-trail raio" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="120,20 100,8 86,30 66,12 50,28 30,10 14,24 0,16"/><polyline class="b" points="120,22 104,30 88,14 70,32 52,12 36,26 18,14 0,22"/></svg>`;
  if (fx === "cometa") return `<div class="t-trail cometa"><i></i><i class="core"></i></div>`;
  return `<div class="t-trail faiscas">${rep(12, (i) => `<b style="--y:${((i * 37) % 26) - 13}px;--d:${(i * 0.09).toFixed(2)}s"></b>`)}</div>`;
}

function stage(def: CosmeticDef, me: TryMe) {
  const fx = def.fx;
  switch (def.kind) {
    case "aura":
      return `<div class="t-stage pitch">${auraLayer(fx)}${token(me)}</div>`;
    case "trilha":
      return `<div class="t-stage pitch run"><div class="t-runner">${trailLayer(fx)}${token(me)}</div></div>`;
    case "entrada":
      return fx === "pilar"
        ? `<div class="t-stage pitch"><div class="t-pillar"><i class="col"></i><i class="in"></i><i class="base"></i>${rep(10, (i) => `<b style="--x:${((i * 23) % 60) - 30}px;--d:${(i * 0.17).toFixed(2)}s"></b>`)}</div>${token(me, "enter")}</div>`
        : `<div class="t-stage pitch"><div class="t-spot"><i class="cone"></i><i class="pool"></i><i class="wave"></i></div>${token(me, "enter")}</div>`;
    case "comemoracao":
      return `<div class="t-stage pitch goal"><i class="t-net"></i><i class="t-ball"></i><span class="t-gol">GOL!</span>${
        fx === "confete"
          ? `<div class="t-confetti">${rep(26, (i) => `<b style="--x:${((i * 41) % 200) - 100}px;--r:${(i * 67) % 360}deg;--d:${((i * 0.07) % 0.6).toFixed(2)}s;--c:${["var(--c1)", "var(--c2)", "#fff", "#ff4d5e", "#4ade80"][i % 5]}"></b>`)}</div>`
          : `<svg class="t-crown" viewBox="0 0 64 44" aria-hidden="true"><path d="M4 40 L8 10 L22 26 L32 4 L42 26 L56 10 L60 40 Z"/><circle cx="8" cy="10" r="3.5"/><circle cx="32" cy="4" r="3.5"/><circle cx="56" cy="10" r="3.5"/></svg>`
      }${token(me, "cele")}</div>`;
    default: {
      // moldura: o retrato do Perfil com o contorno do item
      const face = me.photo ? `<img src="${me.photo}" alt="" draggable="false">` : `<span>${esc(me.name.trim()[0]?.toUpperCase() ?? "?")}</span>`;
      return `<div class="t-stage plain"><div class="t-portrait fx-${fx}"><div class="ph">${face}</div>${brilhoMoldura(fx)}<small>${esc(me.name)}</small></div></div>`;
    }
  }
}

/** Camadas extras da Moldura Prisma (clarão, reflexo na foto e brilho nas pontas); as outras molduras são só o contorno. */
export const brilhoMoldura = (fx?: string) => (fx === "prisma" ? `<i class="pz-luz"></i><i class="pz-vidro"></i>${["a", "b", "c", "d"].map((k) => `<i class="pz-est ${k}"></i>`).join("")}` : "");

export function tryOnHtml(def: CosmeticDef, me: TryMe, footer = "") {
  const kind = COSMETIC_KINDS.find((k) => k.id === def.kind)!;
  return `<div class="try-card" style="--c1:${def.preview.colors[0]};--c2:${def.preview.colors[1]};--rar:var(--${def.rarity})" role="dialog" aria-label="Prévia de ${esc(def.name)} no seu jogador">
    <div class="try-head"><small>Prévia no seu jogador · ${esc(RARITY_LABEL[def.rarity] ?? "")}</small><b>${esc(def.name)}</b></div>
    ${stage(def, me)}
    <p>${esc(kind.dest)}</p>${footer}
  </div>`;
}

// ---------- abrir e fechar ----------

let pop: HTMLDivElement | null = null;
let anchor: HTMLElement | null = null;
let hideTimer = 0;
let lastPointer = "mouse";

export function hideTryOn() {
  clearTimeout(hideTimer);
  pop?.remove();
  pop = null;
  anchor = null;
}

function show(el: HTMLElement, me: TryMe, find: (id: string) => CosmeticDef | undefined, touch: boolean) {
  const def = find(el.dataset.try ?? "");
  if (!def) return;
  clearTimeout(hideTimer);
  if (anchor === el && pop) return;
  hideTryOn();
  anchor = el;
  pop = document.createElement("div");
  pop.className = `try-pop ${touch ? "touch" : ""}`;
  pop.innerHTML = tryOnHtml(def, me, touch ? `<button class="try-x" aria-label="Fechar prévia">Fechar</button>` : "");
  document.body.appendChild(pop);
  place();
}

/** Ao lado do ícone (direita, senão esquerda); sem espaço dos lados (celular), centralizado acima/abaixo. */
function place() {
  if (!pop || !anchor) return;
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const gap = 12;
  let left: number;
  let top: number;
  if (r.right + gap + w <= innerWidth - 8) {
    left = r.right + gap;
    top = r.top + r.height / 2 - h / 2;
  } else if (r.left - gap - w >= 8) {
    left = r.left - gap - w;
    top = r.top + r.height / 2 - h / 2;
  } else {
    left = (innerWidth - w) / 2;
    top = r.bottom + gap + h <= innerHeight - 8 ? r.bottom + gap : r.top - gap - h;
  }
  pop.style.left = `${Math.round(Math.max(8, Math.min(left, innerWidth - w - 8)))}px`;
  pop.style.top = `${Math.round(Math.max(8, Math.min(top, innerHeight - h - 8)))}px`;
}

/** Liga a prévia em todo elemento [data-try="<id do visual>"] (delegação: vale para o que for desenhado depois). */
export function bindTryOn(me: () => TryMe | null, find: (id: string) => CosmeticDef | undefined) {
  const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-try]") : null);
  document.addEventListener("pointerdown", (e) => (lastPointer = e.pointerType || "mouse"), true);
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const el = target(e);
    const m = me();
    if (el && m) show(el, m, find, false);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse" || !anchor) return;
    const to = e.relatedTarget as Node | null;
    if (to && (anchor.contains(to) || pop?.contains(to))) return;
    if (target(e) !== anchor) return;
    hideTimer = window.setTimeout(hideTryOn, 120);
  });
  // toque (celular) ou clique: abre/fecha; tocar fora fecha
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (pop?.contains(t)) {
      if (t.closest(".try-x")) hideTryOn();
      return;
    }
    const el = target(e);
    const m = me();
    if (el && m) {
      if (anchor === el && pop && lastPointer !== "mouse") return hideTryOn();
      show(el, m, find, lastPointer !== "mouse");
      return;
    }
    if (pop) hideTryOn();
  });
  // teclado: foco mostra, saída esconde
  document.addEventListener("focusin", (e) => {
    const el = target(e);
    const m = me();
    if (el && m && lastPointer === "mouse") show(el, m, find, false);
  });
  document.addEventListener("focusout", (e) => {
    if (target(e) === anchor && lastPointer === "mouse") hideTimer = window.setTimeout(hideTryOn, 120);
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && hideTryOn());
  addEventListener("scroll", () => pop && !pop.classList.contains("touch") ? hideTryOn() : place(), { passive: true });
  addEventListener("resize", () => place());
}
