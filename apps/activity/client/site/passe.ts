// Passe de batalha do portal: temporada, nível, próximo prêmio grande e a trilha horizontal dos 50 níveis.
// Só desenha: o resgate e a compra vão para /api/site/action, e o servidor confere de novo.

import { FREE_ROLL_ICON, FREE_ROLL_SHORT, MATERIAL_LABEL, PASS_XP_LABEL, SLOTS, getCosmetic, getFlow, type PassReward, type PassXpConfig } from "@ego/content";
import { MATERIAL_ICON, RARITY_LABEL, icon, slotIcon } from "../icons";
import { faiscas } from "./festa";
import { flowArte } from "./glyphs";
import { cosPreview, left, type PassLevel, type PassView } from "./store";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const ate = (ts: number) => `<span data-until="${ts}">${left(ts - Date.now())}</span>`;

export type Premio = { arte: string; icone: string; nome: string; qtd: number | null; rar: string };

/** Como cada recompensa aparece: arte, nome curto, quantidade e cor da raridade. */
export function premio(r: PassReward): Premio {
  switch (r.type) {
    case "moedas":
      return { arte: icon("moeda-jogo"), icone: "moeda-jogo", nome: "Moedas", qtd: r.amount, rar: "comum" };
    case "shards":
      return { arte: icon("moeda-premium"), icone: "moeda-premium", nome: "Ego Shards", qtd: r.amount, rar: "rara" };
    case "xp":
      return { arte: icon("xp"), icone: "xp", nome: "XP", qtd: r.amount, rar: "comum" };
    case "giro":
      return { arte: icon(FREE_ROLL_ICON[r.kind]), icone: FREE_ROLL_ICON[r.kind], nome: r.amount === 1 ? `Giro de ${FREE_ROLL_SHORT[r.kind]}` : `Giros de ${FREE_ROLL_SHORT[r.kind]}`, qtd: r.amount, rar: r.kind === "linhagem" ? "rara" : "epica" };
    case "material":
      return { arte: icon(MATERIAL_ICON[r.material]), icone: MATERIAL_ICON[r.material], nome: MATERIAL_LABEL[r.material], qtd: r.amount, rar: "comum" };
    case "item": {
      const ic = r.slot ? slotIcon(r.slot) : "bau";
      return { arte: icon(ic), icone: ic, nome: `${r.slot ? SLOTS[r.slot].name : "Peça"} ${RARITY_LABEL[r.rarity].toLowerCase()}`, qtd: null, rar: r.rarity };
    }
    case "flow": {
      const f = getFlow(r.id);
      return { arte: flowArte(r.id), icone: `flow-${r.id}`, nome: f?.name ?? "Flow", qtd: null, rar: f?.rarity ?? "lendaria" };
    }
    case "cosmetico": {
      const c = getCosmetic(r.id);
      return { arte: c ? cosPreview(c) : icon("loja"), icone: "premium", nome: c?.name ?? "Visual", qtd: null, rar: c?.rarity ?? "epica" };
    }
  }
}

/** Prêmio que merece destaque (visual, Flow ou peça épica/lendária). */
const grande = (r: PassReward | null) => !!r && (r.type === "cosmetico" || r.type === "flow" || (r.type === "item" && (r.rarity === "epica" || r.rarity === "lendaria")));

function celula(nv: number, trilha: "free" | "premium", c: PassLevel["free"], p: PassView, busy: boolean) {
  if (!c.reward) return `<div class="pr vazio" aria-hidden="true"></div>`;
  const x = premio(c.reward);
  const corpo = `<span class="pr-arte">${x.arte}</span><b>${x.qtd === null ? esc(x.nome) : num(x.qtd)}</b>${x.qtd === null ? "" : `<small>${esc(x.nome)}</small>`}`;
  const cls = `pr ${c.state} ${grande(c.reward) ? "grande-pr" : ""}`;
  const cor = `style="--rar:var(--${x.rar})"`;
  if (c.state === "disponivel") return `<button class="${cls}" ${cor} data-pass="claim" data-level="${nv}" data-track="${trilha}" ${busy ? "disabled" : ""} aria-label="Resgatar ${esc(c.label)}, nível ${nv}">${corpo}<em>Resgatar</em></button>`;
  const selo = c.state === "resgatado" ? `<span class="selo">${icon("concluido")}</span>` : c.state === "premium" || c.state === "bloqueado" ? `<span class="selo">${icon("area-trancada")}</span>` : "";
  if (c.state === "premium" && p.canBuy) return `<button class="${cls}" ${cor} data-pass="ask" aria-label="${esc(c.label)}, nível ${nv}: precisa do Premium">${corpo}${selo}</button>`;
  return `<div class="${cls}" ${cor} title="${esc(c.label)}${c.state === "expirado" ? " (expirado)" : ""}">${corpo}${selo}</div>`;
}

function coluna(l: PassLevel, p: PassView, busy: boolean) {
  const feito = l.level < p.level || p.max;
  const atual = l.level === p.level && !p.max;
  const enche = atual && p.need ? Math.round((p.into / p.need) * 100) : 0;
  return `<div class="nv ${feito ? "feito" : ""} ${atual ? "atual" : ""} ${l.level % 10 === 0 ? "marco" : ""}" data-nv="${l.level}" style="--e:${enche}%">
    ${celula(l.level, "premium", l.premium, p, busy)}
    <div class="nd"><b>${l.level}</b></div>
    ${celula(l.level, "free", l.free, p, busy)}
  </div>`;
}

export function passTab(p: PassView, ui: { busy: boolean; figura: string; saldo: string }) {
  if (!p.season)
    return `<section class="pa-hero sem"><div class="pa-txt"><h2>${p.next ? esc(p.next.name) : "A próxima temporada vem aí"}</h2>
      <p>${p.next ? `Começa em <b>${ate(p.next.startsAt)}</b>. Prepare o seu jogador.` : "Quando ela abrir, os 50 níveis de recompensas aparecem aqui e no /passe."}</p></div>
      <img class="pa-fig" src="${ui.figura}" alt="">${faiscas(14)}</section>`;
  const s = p.season;
  const total = p.claimable.free + p.claimable.premium;
  const alvo = p.levels.flatMap((l) => [{ l, r: l.premium.reward, pr: true }, { l, r: l.free.reward, pr: false }]).find((x) => x.l.level > p.level && grande(x.r));
  const a = alvo?.r ? premio(alvo.r) : null;
  const passos = Array.from({ length: 10 }, (_, i) => `<i style="--v:${p.max ? 100 : Math.max(0, Math.min(100, (p.into / Math.max(1, p.need)) * 1000 - i * 100))}%"></i>`).join("");
  return `
  <section class="pa-hero ${p.premium ? "prem" : ""} ${a ? "com-alvo" : ""}">
    ${faiscas(16)}${ui.saldo}
    <div class="pa-nivel"><img src="/arte/emblema.webp" alt=""><b data-conta="${p.level}">${p.level}</b></div>
    <div class="pa-txt">
      <p class="pa-marca">Passe de batalha</p><h1>${esc(s.name)}</h1>
      <p>${s.phase === "ativa" ? `Termina em <b>${ate(s.endsAt)}</b>` : `Encerrada. Resgate em até <b>${ate(s.claimUntil)}</b>`}</p>
      <div class="pa-xp"><div class="passos">${passos}</div><span>${p.max ? "Passe completo" : `<b>${num(Math.max(0, p.need - p.into))} XP</b> para o nível ${p.level + 1}`}</span></div>
      <div class="row">
        ${total ? `<button class="btn primary brilha" data-pass="claimAll" ${ui.busy ? "disabled" : ""}>Resgatar ${total > 1 ? `${total} prêmios` : "prêmio"}</button>` : ""}
        ${p.premium ? `<span class="nota">${icon("premium")}Premium ativo</span>` : p.canBuy ? `<button class="btn ouro" data-pass="ask">Ativar Premium ${icon("moeda-premium")}${num(s.premiumPrice)}</button>` : ""}
      </div>
      ${!p.premium && p.premiumUnlockNow ? `<p class="pa-iscas">${icon("premium")}<span>Com o Premium, <b>${p.premiumUnlockNow}</b> ${p.premiumUnlockNow > 1 ? "prêmios ficam seus" : "prêmio fica seu"} na hora.</span></p>` : ""}
      ${p.hasChar ? "" : `<p>Crie sua ficha com <b>/ficha</b> para progredir e resgatar.</p>`}
    </div>
    <img class="pa-fig" src="${ui.figura}" alt="">
    ${a && alvo ? `<button class="pa-alvo" style="--rar:var(--${a.rar})" data-pir="${alvo.l.level}"><span class="pr-arte">${a.arte}</span><span>Próximo prêmio grande<b>${esc(a.nome)}</b><small>${alvo.pr ? "Premium, " : ""}nível ${alvo.l.level}, faltam ${alvo.l.level - p.level}</small></span></button>` : ""}
  </section>

  <div class="trilha-cx"><div class="tr-rot"><span class="${p.premium ? "on" : ""}">${icon("premium")}Premium</span><span class="on">${icon("bola")}Gratuita</span></div>
    <div class="trilha" data-rola="trilha" tabindex="0" aria-label="Níveis do passe">${p.levels.map((l) => coluna(l, p, ui.busy)).join("")}</div>
    <button class="pa-seta" data-prola="-1" aria-label="Voltar na trilha">${icon("anterior")}</button><button class="pa-seta d" data-prola="1" aria-label="Avançar na trilha">${icon("proxima")}</button></div>

  ${p.xpRules ? `<section class="pa-xpr"><h2>Suba mais rápido</h2><div>${(Object.keys(PASS_XP_LABEL) as (keyof PassXpConfig)[]).filter((k) => p.xpRules![k] > 0).map((k) => `<span><b>+${num(p.xpRules![k])}</b>${PASS_XP_LABEL[k]}</span>`).join("")}</div></section>` : ""}`;
}

/** Leva a trilha até um nível (no meio da tela). */
export function irNivel(n: number, suave = true) {
  const t = document.querySelector<HTMLElement>(".trilha");
  const c = t?.querySelector<HTMLElement>(`[data-nv="${n}"]`);
  if (t && c) t.scrollTo({ left: c.offsetLeft - t.clientWidth / 2 + c.offsetWidth / 2, behavior: suave && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
}
export const rolarTrilha = (lado: number) => {
  const t = document.querySelector<HTMLElement>(".trilha");
  t?.scrollBy({ left: lado * t.clientWidth * 0.8, behavior: "smooth" });
};

/** Arrastar com o mouse (no toque o navegador já rola sozinho). */
export function ligarTrilha() {
  const t = document.querySelector<HTMLElement>(".trilha");
  if (!t) return;
  let x0 = 0, s0 = 0, ativo = false, moveu = false;
  t.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button === 0) { ativo = true; moveu = false; x0 = e.clientX; s0 = t.scrollLeft; } });
  t.addEventListener("pointermove", (e) => {
    if (!ativo) return;
    if (!(e.buttons & 1)) { ativo = false; t.classList.remove("arrasta"); return; }
    const d = e.clientX - x0;
    if (Math.abs(d) > 6) { moveu = true; t.classList.add("arrasta"); }
    if (moveu) t.scrollLeft = s0 - d;
  });
  const solta = () => { ativo = false; t.classList.remove("arrasta"); };
  t.addEventListener("pointerup", solta);
  t.addEventListener("pointerleave", solta);
  // arrastar não conta como clique no prêmio
  t.addEventListener("click", (e) => { if (moveu) { e.stopPropagation(); e.preventDefault(); moveu = false; } }, true);
  t.addEventListener("dragstart", (e) => e.preventDefault());
}
