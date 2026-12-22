// Portal → Shards (saldo, pacotes, card do Passe Premium, loja semanal, coleção) e Perfil → Passe de Batalha.
// Só desenha: toda compra/resgate vai para /api/site/action e o servidor valida de novo (preço, dono, rotação...).

import {
  COSMETICS,
  COSMETIC_KINDS,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  brl,
  packIcon,
  chestText,
  firstPurchaseExtra,
  type MaterialId,
  packTotal,
  type CosmeticDef,
  type CosmeticKind,
  type OrderStatus,
  type PassReward,
  type PassXpConfig,
  type PaymentMethod,
  type ShardPack,
  type WeeklyShopConfig,
} from "@ego/content";
import { MATERIAL_ICON, RARITY_LABEL, icon, rarityIcon } from "../icons";
import { faiscas, festa } from "./festa";
import { cosArte, glyph, visualArte } from "./glyphs";
import { molduraUrl } from "./moldura";
import { revelar } from "./vitrine";

// ---------- tipos (o que o servidor manda) ----------

export type RewardState = "resgatado" | "disponivel" | "bloqueado" | "premium" | "vazio" | "expirado";
export type PassLevel = { level: number; free: { reward: PassReward | null; label: string; state: RewardState }; premium: { reward: PassReward | null; label: string; state: RewardState } };
export type PassView = {
  season: { id: string; name: string; startsAt: number; endsAt: number; claimUntil: number; premiumPrice: number; phase: "ativa" | "resgate" } | null;
  next: { id: string; name: string; startsAt: number } | null;
  level: number;
  xp: number;
  into: number;
  need: number;
  max: boolean;
  premium: boolean;
  premiumAt: number | null;
  canBuy: boolean;
  levels: PassLevel[];
  claimable: { free: number; premium: number };
  premiumUnlockNow: number;
  balance: number;
  hasChar: boolean;
  xpRules?: PassXpConfig;
};
export type WeeklyOffer = { id: string; slot: number; def: CosmeticDef; kindLabel: string; basePrice: number; discountPct: number; price: number; purchased: boolean };
export type WeeklyView = {
  enabled: boolean;
  visible: boolean;
  dev: boolean;
  rotation: { id: number; startsAt: number; endsAt: number; reason: string } | null;
  schedule: string;
  offers: WeeklyOffer[];
  emptyReason: "tudo" | "nada-publicado" | null;
  admin?: { config: WeeklyShopConfig; published: number; accounts: number; lastReset: { actor: string; at: number; prev: number | null; next: number } | null };
};
export type Order = { id: string; packName: string; base: number; bonus: number; firstBonus: number; amountCents: number; method: PaymentMethod; status: OrderStatus; checkoutUrl?: string | null; createdAt: number; updatedAt: number };
export type StorePremium = {
  balance: number;
  collection: { def: CosmeticDef; equipped: boolean }[];
  equipped: Partial<Record<CosmeticKind, string>>;
  packs: ShardPack[];
  firstPurchase: { enabled: boolean; percent: number; used: boolean };
  payments: { enabled: boolean; methods: PaymentMethod[] };
  orders: Order[];
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (n: number) => n.toLocaleString("pt-BR");
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 100);

/** "3d 4h", "5h 12min", "8 min" (atualizado pelo relógio da página em [data-until]). */
export function left(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, "0")}min`;
  return s < 60 ? "menos de 1 min" : `${m} min`;
}
const until = (ts: number) => `<span data-until="${ts}">${left(ts - Date.now())}</span>`;
const dateBR = (ts: number) => new Date(ts).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Prévia do visual: degradê nas cores do item, com o desenho do tipo. */
export function cosPreview(def: CosmeticDef, size = "", tryIt = false) {
  // tryIt: passar o mouse/tocar abre a prévia no jogador da conta (tryon.ts)
  const t = tryIt ? ` data-try="${def.id}" tabindex="0" role="button" aria-label="Ver ${esc(def.name)} no seu jogador"` : "";
  return `<div class="cos-prev ${def.kind} fx-${def.fx} ${def.arte ? "com-arte" : ""} ${size}"${t} style="--c1:${def.preview.colors[0]};--c2:${def.preview.colors[1]}">${def.arte ? `<img class="mold-mini" src="${molduraUrl(def)}" alt="" draggable="false">` : cosArte(def, "gl")}${tryIt ? `<span class="try-hint">Experimentar</span>` : ""}</div>`;
}

// ---------- Passe de Batalha (a trilha fica em passe.ts) ----------

/** Confirmação da compra do premium (a mesma no Perfil e na loja). */
export function passBuyModal(p: PassView, busy: boolean) {
  const s = p.season;
  if (!s) return "";
  const after = p.balance - s.premiumPrice;
  const short = after < 0;
  return `<div class="modal" data-pass="cancel"><div class="card" role="dialog" aria-label="Ativar Passe Premium">
    <h2>${icon("passe-temporada", "ico md")}Ativar Passe Premium</h2>
    <p style="margin:0 0 10px">${esc(s.name)} · trilha premium dos 50 níveis.${p.premiumUnlockNow ? ` Você já está no nível <b>${p.level}</b>: <b>${p.premiumUnlockNow}</b> recompensa${p.premiumUnlockNow > 1 ? "s" : ""} premium fica${p.premiumUnlockNow > 1 ? "m" : ""} disponíve${p.premiumUnlockNow > 1 ? "is" : "l"} na hora.` : ""}</p>
    <div class="buy-facts">
      <div><small>Preço</small><b>${glyph("shard", "gl sm")}${num(s.premiumPrice)}</b></div>
      <div><small>Seu saldo</small><b>${num(p.balance)}</b></div>
      <div><small>Depois</small><b class="${short ? "neg" : ""}">${num(after)}</b></div>
    </div>
    ${short ? `<p class="bp-short">${glyph("alvo", "gl xs")}Faltam <b>${num(-after)}</b> Ego Shards.</p>` : `<p class="muted" style="font-size:12.5px">O valor sai do saldo e o premium ativa na mesma operação. Vale só para esta temporada.</p>`}
    <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
      <button class="btn" data-pass="cancel">Cancelar</button>
      ${short ? `<button class="btn prem" data-goto="pacotes">Ver pacotes de Shards</button>` : `<button class="btn prem" data-pass="buy" data-season="${s.id}" ${busy ? "disabled" : ""}>${busy ? "Ativando…" : `Ativar por ${num(s.premiumPrice)}`}</button>`}
    </div>
  </div></div>`;
}

// ---------- Ego Shards ----------

export function packsSection(p: StorePremium, busy: boolean) {
  const fp = p.firstPurchase;
  // quanto cada pacote rende por real em relação ao menor (conta feita com os preços de verdade)
  const rende = (k: ShardPack) => (k.priceCents ? packTotal(k) / k.priceCents : 0);
  const menor = p.packs.length ? Math.min(...p.packs.map(rende)) : 0;
  const cards = p.packs
    .map((k, i) => {
      const first = fp.enabled && !fp.used ? Math.floor((k.base * fp.percent) / 100) : 0;
      const mais = menor ? Math.round((rende(k) / menor - 1) * 100) : 0;
      const extra = fp.enabled && !fp.used ? firstPurchaseExtra(k.priceCents) : null;
      return `<button class="pack" style="--i:${i}" data-pack="${k.id}" ${p.payments.enabled && !busy ? "" : "disabled"}>
        ${mais >= 5 ? `<span class="pk-mais">Rende ${mais}% mais</span>` : ""}
        <span class="pk-arte">${icon(packIcon(packTotal(k)))}</span>
        <b class="pk-nome">${esc(k.name)}</b>
        <span class="pk-total">${first ? `<s>${num(packTotal(k))}</s>` : ""}${icon("moeda-premium")}${num(packTotal(k) + first)}</span>
        ${k.bonus ? `<small>${num(k.base)} + ${num(k.bonus)} de bônus</small>` : ""}
        ${extra ? `<span class="pk-gift"><em>Só na 1ª compra</em>
          <span class="pg-l">${icon("moeda-premium")}<b>+${num(first)}</b> Shards</span>
          <span class="pg-l">${icon("moeda-jogo")}<b>+${num(extra.coins)}</b> Moedas</span>
          <span class="pg-l">${icon("bau")}<b>${esc(extra.chest.name)}</b></span>
          <span class="pg-m" title="${esc(chestText(extra))}">${(Object.entries(extra.chest.materials) as [MaterialId, number][]).map(([m, q]) => `<i>${icon(MATERIAL_ICON[m])}${q}</i>`).join("")}</span>
        </span>` : ""}
        <span class="pk-price">${brl(k.priceCents)}</span>
      </button>`;
    })
    .join("");
  const note = p.payments.enabled
    ? `Pagamento por ${p.payments.methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(" ou ")} (Mercado Pago). O saldo entra só depois que o pagamento é confirmado.`
    : "A venda de Ego Shards ainda não abriu. Quando abrir, será por PIX ou cartão (Mercado Pago), e o saldo entra só depois da confirmação do pagamento.";
  const maior = p.packs.map((k) => firstPurchaseExtra(k.priceCents)?.coins ?? 0).reduce((a, b) => Math.max(a, b), 0);
  const promo = fp.enabled && !fp.used && p.packs.length
    ? `<div class="promo1"><div class="promo1-num"><small>Primeira compra</small><b>+${fp.percent}%</b><span>de Ego Shards</span></div>
        <div class="promo1-txt"><h2>E ainda leva Moedas e um baú</h2><p>Vale uma vez por conta, em qualquer pacote. Quanto maior o pacote, melhor o baú.</p>
          <div class="promo1-it"><span>${icon("moeda-jogo")}Até ${num(maior)} Moedas</span><span>${icon("essencia-lendaria")}Até essências lendárias</span><span>${icon("material-ascensao")}Cristais de ascensão</span></div></div>
        ${icon("bau", "ico promo1-bau")}</div>`
    : "";
  return `<div class="card" id="pacotes">
    ${promo}
    <h2>Pegue mais Shards</h2>
    ${p.packs.length ? `<div class="packs">${cards}</div>` : `<div class="empty">${icon("moeda-premium", "ico lg")}<b>Pacotes em definição</b><p>Os pacotes ainda não foram configurados.</p></div>`}
    <p class="muted" style="font-size:12.5px;margin:12px 0 0">${note}</p>
    ${promo ? `<p class="muted" style="font-size:12.5px;margin:6px 0 0">O conteúdo do baú é fixo, sem sorteio. Moedas e baú caem na sua ficha assim que o pagamento é aprovado.</p>` : ""}
    ${ordersList(p.orders)}
  </div>`;
}

function ordersList(orders: Order[]) {
  if (!orders.length) return "";
  return `<h3 style="margin:16px 0 8px;font-size:14px">Seus pedidos</h3><div class="ledger">${orders
    .map(
      (o) => `<div><span class="ord ${o.status}">${ORDER_STATUS_LABEL[o.status]}</span><span style="flex:1">${esc(o.packName)} · ${num(o.base + o.bonus + o.firstBonus)} Shards · ${brl(o.amountCents)} · ${PAYMENT_METHOD_LABEL[o.method]}</span>${
        o.status === "pendente" && o.checkoutUrl ? `<a class="btn sm" href="${esc(o.checkoutUrl)}" rel="noopener">Continuar pagamento</a>` : ""
      }</div>`,
    )
    .join("")}</div>`;
}

/** Escolha da forma de pagamento antes de ir para o checkout. */
export function packModal(p: StorePremium, packId: string, busy: boolean) {
  const k = p.packs.find((x) => x.id === packId);
  if (!k) return "";
  const novo = p.firstPurchase.enabled && !p.firstPurchase.used;
  const first = novo ? Math.floor((k.base * p.firstPurchase.percent) / 100) : 0;
  const extra = novo ? firstPurchaseExtra(k.priceCents) : null;
  return `<div class="modal" data-packm="cancel"><div class="card" role="dialog" aria-label="Comprar Ego Shards">
    <h2>${icon("moeda-premium", "ico md")}${esc(k.name)}</h2>
    <div class="buy-facts"><div><small>Você recebe</small><b>${icon("moeda-premium", "ico sm")}${num(packTotal(k) + first)}</b></div><div><small>Valor</small><b>${brl(k.priceCents)}</b></div></div>
    ${first ? `<p style="font-size:13.5px"><b>Bônus da 1ª compra:</b> +${num(first)} Shards (já somados)${extra ? `, ${num(extra.coins)} Moedas e ${esc(extra.chest.name)} (${esc(chestText(extra))})` : ""}.</p>` : ""}
    <p class="muted" style="font-size:12.5px">Você vai para a página do Mercado Pago. O saldo entra só depois que o pagamento for aprovado; o status aparece em "Seus pedidos".</p>
    <div class="row" style="justify-content:flex-end;gap:8px;flex-wrap:wrap">
      <button class="btn" data-packm="cancel">Cancelar</button>
      ${p.payments.methods.map((m) => `<button class="btn prem" data-packm="pay" data-method="${m}" data-pack="${k.id}" data-price="${k.priceCents}" data-shards="${packTotal(k)}" ${busy ? "disabled" : ""}>${PAYMENT_METHOD_LABEL[m]}</button>`).join("")}
    </div>
  </div></div>`;
}

// ---------- Loja semanal ("Vitrine Secreta"): sub-aba própria em Shards ----------
//
// Cada oferta chega como carta virada (só a cor da raridade aparece). O jogador vira uma por uma; o que já foi
// revelado fica guardado no navegador (localStorage) e volta revelado nas próximas visitas e re-renderizações.
// Revelar é só apresentação: preço, item e compra vêm do servidor (a compra é validada lá de novo).

const REV_KEY = "ego.wk.revealed";

export function revealedOffers(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(REV_KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

/** Marca uma carta como revelada; guarda só as ofertas que ainda existem (a lista não cresce para sempre). */
export function markRevealed(id: string, current: string[]) {
  const set = revealedOffers();
  set.add(id);
  try {
    localStorage.setItem(REV_KEY, JSON.stringify([...set].filter((x) => current.includes(x))));
  } catch {
    /* navegador sem armazenamento: revela só nesta tela */
  }
}

/** Ofertas ainda viradas (badge da sub-aba). */
export const hiddenCount = (w: WeeklyView) => {
  const rev = revealedOffers();
  return w.offers.filter((o) => !o.purchased && !rev.has(o.id)).length;
};

const KIND_CURTO: Record<string, string> = { aura: "Aura", trilha: "Trilha", moldura: "Moldura", entrada: "Entrada", comemoracao: "Comemoração" };

function marketCard(o: WeeklyOffer, i: number, shown: boolean, balance: number, busy: boolean) {
  const short = !o.purchased && balance < o.price;
  const rar = RARITY_LABEL[o.def.rarity] ?? o.def.rarity;
  const action = o.purchased
    ? `<button class="vt-acao tem" data-shsub="geral" data-goto-col="1">${icon("concluido")}Na coleção</button>`
    : `<button class="vt-acao" data-wk="ask" data-offer="${o.id}" ${short || busy ? "disabled" : ""}>${short ? `Faltam ${num(o.price - balance)}` : "Comprar"}</button>`;
  return `<div class="vt-card r-${o.def.rarity} ${shown ? "shown" : ""} ${o.purchased ? "bought" : ""}" style="--i:${i};--rar:var(--${o.def.rarity})" data-mkcard="${o.id}" data-def="${o.def.id}">
    <div class="vt-tilt"><div class="vt-inner">
      <button class="vt-face vt-back" data-wkflip="${o.id}" aria-label="Revelar carta ${rar}" ${shown ? 'tabindex="-1" aria-hidden="true"' : ""}>
        <img class="vt-verso" src="/arte/verso.webp" alt="" draggable="false"><span class="vt-tinta"></span><span class="vt-luz"></span>
        <span class="vt-foil"></span><span class="vt-glare"></span>
        <span class="vt-plaq"><b>${rar}</b><em>Toque para revelar</em></span>
      </button>
      <div class="vt-face vt-front" ${shown ? "" : 'aria-hidden="true"'}>
        <div class="vt-palco"><canvas class="vt-cv" aria-hidden="true"></canvas><span class="vt-tipo">${esc(KIND_CURTO[o.def.kind] ?? o.kindLabel)}</span><span class="vt-rar">${rar}</span>${o.purchased ? `<span class="vt-selo">É seu</span>` : ""}</div>
        <div class="vt-info"><b>${esc(o.def.name)}</b><small>${esc(o.def.desc)}</small></div>
        <div class="vt-preco">${o.discountPct ? `<em>-${o.discountPct}%</em><s>${num(o.basePrice)}</s>` : ""}<span>${icon("moeda-premium")}${num(o.price)}</span></div>
        ${action}
        <span class="vt-foil"></span><span class="vt-glare"></span>
      </div>
    </div></div>
  </div>`;
}

/** Contas da vitrine: quantas faltam e o tempo da troca. */
const pips = (w: WeeklyView, rev: Set<string>) =>
  w.offers.map((o) => `<i class="${o.purchased || rev.has(o.id) ? "on" : ""}" style="--rar:var(--${o.def.rarity})"></i>`).join("");

/** Sub-aba Shards → Loja semanal: direto nas cartas. */
export function weeklyTab(w: WeeklyView, balance: number, busy: boolean) {
  if (!w.visible)
    return `<div class="empty">${icon("loja", "ico xl")}<b>A loja semanal ainda não abriu</b><p>Quando abrir, sua seleção de visuais aparece aqui toda semana.</p></div>`;
  const rev = revealedOffers();
  const shownN = w.offers.filter((o) => o.purchased || rev.has(o.id)).length;
  const faltam = w.offers.length - shownN;
  const devNote = w.dev && !w.enabled ? `<p class="wk-dev-off">Desligada para os jogadores: só a conta de dev vê esta aba.</p>` : "";
  const empty = `<div class="empty">${icon("loja", "ico xl")}${w.emptyReason === "tudo" ? "<b>Você já tem todos os visuais</b><p>Novos visuais entram na rotação quando forem publicados.</p>" : "<b>Nenhum visual publicado ainda</b><p>A seleção aparece quando houver visuais à venda.</p>"}</div>`;
  return `<section class="vt-topo">${faiscas(14)}<span class="vt-topo-luz" aria-hidden="true"></span><div class="vt-tit"><small>Seleção só sua</small><h1>Vitrine Secreta</h1><p>${w.offers.length || 5} visuais sorteados para você. A cor do verso mostra a raridade; vire para ver o efeito no seu jogador.</p></div>
      <div class="vt-tempo"><small>Troca em</small><b>${w.rotation ? until(w.rotation.endsAt) : "breve"}</b></div></section>
    ${devNote}
    ${w.offers.length ? `<div class="vt-barra"><span class="vt-pips" data-mk-pips>${pips(w, rev)}</span><span class="vt-cont" data-mk-count>${shownN} de ${w.offers.length} reveladas</span>${faltam > 1 ? `<button class="vt-todas" data-wkflipall="1">Revelar todas</button>` : ""}<span class="vt-saldo">${icon("moeda-premium")}<b>${num(balance)}</b></span></div>
    <div class="vt-mesa"><div class="vt-grid">${w.offers.map((o, i) => marketCard(o, i, o.purchased || rev.has(o.id), balance, busy)).join("")}</div></div>` : empty}
    ${devPanel(w)}`;
}

/** Vira a carta (sem re-renderizar a página): carrega, gira com mola e o efeito aparece. */
export function flipCard(id: string, w: WeeklyView) {
  const el = document.querySelector<HTMLElement>(`[data-mkcard="${CSS.escape(id)}"]`);
  if (!el || el.classList.contains("shown") || el.classList.contains("flipping")) return;
  markRevealed(id, w.offers.map((o) => o.id));
  const rar = w.offers.find((o) => o.id === id)?.def.rarity ?? "comum";
  const rev = revealedOffers();
  const n = w.offers.filter((o) => o.purchased || rev.has(o.id)).length;
  const c = document.querySelector("[data-mk-count]");
  if (c) c.textContent = `${n} de ${w.offers.length} reveladas`;
  if (n >= w.offers.length - 1) document.querySelector("[data-wkflipall]")?.remove();
  revelar(
    el,
    rar,
    () => {
      // a festa cresce com a raridade e estoura quando a frente aparece
      festa({ comum: 10, rara: 18, epica: 30, lendaria: 48, mitica: 72 }[rar], [rarityIcon(rar)]);
      const p = document.querySelector("[data-mk-pips]");
      if (p) p.innerHTML = pips(w, revealedOffers());
    },
    () => {
      el.querySelector(".vt-back")?.setAttribute("tabindex", "-1");
      el.querySelector(".vt-back")?.setAttribute("aria-hidden", "true");
      el.querySelector(".vt-front")?.removeAttribute("aria-hidden");
    },
  );
}

/** Revela as que faltam, uma depois da outra. */
export function flipAll(w: WeeklyView, cada: () => void) {
  const rev = revealedOffers();
  const falta = w.offers.filter((o) => !o.purchased && !rev.has(o.id));
  falta.forEach((o, i) => setTimeout(() => { flipCard(o.id, w); cada(); }, i * 420));
}

/** Leque de cartas da vitrine no topo da loja. */
function leque(w: WeeklyView) {
  if (!w.visible || !w.offers.length) return "";
  const hidden = hiddenCount(w);
  return `<button class="leque" data-shsub="semanal"><span class="lq-c">${w.offers.slice(0, 5).map((o, i) => `<i style="--i:${i};--rar:var(--${o.def.rarity})"><img src="/arte/verso.webp" alt=""></i>`).join("")}</span>
    <b>Vitrine Secreta</b><span>${hidden ? `${hidden} ${hidden === 1 ? "carta" : "cartas"} para revelar` : "Sua seleção da semana"}</span><small>Troca em ${w.rotation ? until(w.rotation.endsAt) : "breve"}</small></button>`;
}

export type Compra = { nome: string; preco: number };

/** Topo da loja: cofre, saldo e o que falta para a próxima compra. */
export function lojaHero(balance: number, alvos: Compra[], w: WeeklyView) {
  const prox = [...alvos].sort((a, b) => a.preco - b.preco).find((x) => x.preco > balance);
  const da = alvos.filter((x) => x.preco <= balance);
  return `<section class="lj-hero">${faiscas(16)}
    <span class="chuva" aria-hidden="true">${Array.from({ length: 13 }, (_, i) => `<i style="--x:${(i * 41 + 5) % 100}%;--s:${22 + ((i * 11) % 26)}px;--t:${(4.5 + ((i * 7) % 30) / 10).toFixed(1)}s;--a:-${((i * 19) % 70) / 10}s">${icon("moeda-premium")}</i>`).join("")}</span>
    <div class="lj-tx"><h1>Loja de Shards</h1>
      <p class="lj-sal">${icon("moeda-premium")}<b data-conta="${balance}">${num(balance)}</b><span>Ego Shards</span></p>
      ${prox ? `<div class="lj-meta"><div class="xpbar alta"><div style="width:${pct(balance, prox.preco)}%"></div></div><p>Faltam <b>${num(prox.preco - balance)}</b> para ${esc(prox.nome)}</p></div>` : `<p class="lj-da">Seu saldo já dá para ${esc(da.map((x) => x.nome).join(", ").replace(/, ([^,]*)$/, " e $1"))}.</p>`}
      <button class="btn ouro brilha" data-goto="pacotes">Pegar mais Shards</button></div>
    <div class="lj-cofre"><span class="pal-raio"></span>${icon("pacote-cofre")}</div>
    ${leque(w)}</section>`;
}

/** Onde gastar: três cartazes (passe, espaço de traço e giro de Flow). */
export function cartazes(p: PassView, figura: string, traco: { preco: number; livre: boolean }, flow: { preco: number; nivel: number; ok: boolean }) {
  const s = p.season;
  const preco = (n: number) => `<em>${icon("moeda-premium")}${num(n)}</em>`;
  return `<section class="cz"><h2>Use no seu jogador</h2><div>
    <button class="cz-c passe" ${p.canBuy ? 'data-pass="ask"' : 'data-tab="passe"'}><img class="cz-fig" src="${figura}" alt=""><span><b>Passe Premium</b>${s ? (p.premium ? "Ativo nesta temporada" : p.premiumUnlockNow ? `${p.premiumUnlockNow} ${p.premiumUnlockNow === 1 ? "prêmio" : "prêmios"} na hora` : `50 níveis, ${esc(s.name)}`) : "Volta na próxima temporada"}</span>${s && p.canBuy ? preco(s.premiumPrice) : `<em>Ver o passe</em>`}</button>
    <button class="cz-c traco" data-tab="tracos"><img class="cz-emb" src="/arte/emblema.webp" alt="">${icon("giro", "cz-ic")}<span><b>Espaço de traço</b>${traco.livre ? "Mais um dom para o seu jogador" : "Todos os espaços abertos"}</span>${traco.livre ? preco(traco.preco) : "<em>Ver traços</em>"}</button>
    <button class="cz-c flow" data-tab="flow"><span class="pal-raio"></span>${icon("fluxo", "cz-ic grande-ic")}<span><b>Giro de Flow</b>${flow.ok ? "Pode sair o Flow Absoluto" : `Libera no nível ${flow.nivel}`}</span>${preco(flow.preco)}</button>
  </div></section>`;
}

function devPanel(w: WeeklyView) {
  if (!w.dev || !w.admin || !w.rotation) return "";
  const a = w.admin;
  const c = a.config;
  return `<div class="wk-admin">
    <h3>${glyph("montagem", "gl sm")}Configuração (dev)</h3>
    <div class="wk-facts">
      <div><small>Vitrine</small><b>${c.enabled ? "Ligada" : "Desligada"}</b></div>
      <div><small>Ofertas por conta</small><b>${c.slots}</b></div>
      <div><small>Giro</small><b>${esc(w.schedule)}</b></div>
      <div><small>Desconto</small><b>${c.discount.enabled ? `${c.discount.minPct}–${c.discount.maxPct}%` : "desligado"}</b></div>
      <div><small>Raridade</small><b>${c.rarity.guaranteeLegendary ? "1 Lendária garantida" : "sem Lendária garantida"} · Mítica ${c.rarity.mythicChancePct}%</b></div>
      <div><small>Visuais publicados</small><b>${a.published}</b></div>
      <div><small>Rotação</small><b>#${w.rotation.id} · ${w.rotation.reason === "reset" ? "reset manual" : "calendário"}</b></div>
      <div><small>Contas com seleção nesta rotação</small><b>${a.accounts}</b></div>
      <div><small>Último reset</small><b>${a.lastReset ? `${dateBR(a.lastReset.at)} (#${a.lastReset.prev ?? "—"} → #${a.lastReset.next})` : "nunca"}</b></div>
    </div>
    <p class="muted" style="font-size:12px">Ligar, desconto, raridade, dia/horário e publicação dos itens: <code>/admin loja-semanal</code> e <code>/admin loja-item</code> no Discord.</p>
    <button class="btn danger" data-wk="resetAsk">Resetar rotação semanal</button>
  </div>`;
}

export function weeklyBuyModal(w: WeeklyView, offerId: string, balance: number, busy: boolean, equippedKind: boolean) {
  const o = w.offers.find((x) => x.id === offerId);
  if (!o) return "";
  const after = balance - o.price;
  return `<div class="modal" data-wk="cancel"><div class="card" role="dialog" aria-label="Confirmar compra">
    <h2>${icon("loja", "ico md")}Confirmar compra</h2>
    <div class="buy-row">${cosPreview(o.def, "lg", true)}<div><b style="font-size:17px">${esc(o.def.name)}</b><div class="muted" style="font-size:12.5px">${esc(o.kindLabel)}</div><p style="margin:6px 0 0;font-size:13px">${esc(o.def.desc)}</p></div></div>
    <div class="buy-facts">
      <div><small>Preço</small><b>${o.discountPct ? `<s class="muted" style="font-size:13px">${num(o.basePrice)}</s> ` : ""}${glyph("shard", "gl sm")}${num(o.price)}</b></div>
      <div><small>Saldo depois</small><b class="${after < 0 ? "neg" : ""}">${num(after)}</b></div>
    </div>
    <p class="muted" style="font-size:12.5px">${glyph("alvo", "gl xs")}${esc(COSMETIC_KINDS.find((k) => k.id === o.def.kind)!.dest)} O item vai para a sua coleção${equippedKind ? "" : " e já fica equipado"}.</p>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" data-wk="cancel">Cancelar</button>${after < 0 ? `<button class="btn prem" data-goto="pacotes">Ver pacotes de Shards</button>` : `<button class="btn prem" data-wk="buy" data-offer="${o.id}" ${busy ? "disabled" : ""}>${busy ? "Comprando…" : `Comprar por ${num(o.price)}`}</button>`}</div>
  </div></div>`;
}

export function resetModal(w: WeeklyView, preview: { rotationId: number; accounts: number }, busy: boolean) {
  return `<div class="modal" data-wk="cancel"><div class="card" role="dialog" aria-label="Resetar rotação semanal">
    <h2>${glyph("giro", "gl md")}Resetar rotação semanal?</h2>
    <p>As ofertas atuais <b>expiram na hora para todos</b> (rotação #${preview.rotationId}). <b>${num(preview.accounts)}</b> conta${preview.accounts === 1 ? "" : "s"} já ${preview.accounts === 1 ? "recebeu" : "receberam"} seleção nesta rotação. Cada jogador ganha uma seleção nova na próxima vez que abrir a loja.</p>
    <p class="muted" style="font-size:12.5px">Compras concluídas, visuais adquiridos e saldos não mudam. O próximo giro do calendário continua ${w.rotation ? `em ${dateBR(w.rotation.endsAt)}` : "o mesmo"}.</p>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" data-wk="cancel">Cancelar</button><button class="btn danger" data-wk="reset" data-rotation="${preview.rotationId}" ${busy ? "disabled" : ""}>${busy ? "Resetando…" : "Resetar agora"}</button></div>
  </div></div>`;
}

/** Visuais da conta, com os controles de equipar (a compra avulsa é só pela loja semanal). */
export function collectionSection(p: StorePremium) {
  const total = COSMETICS.filter((c) => c.live).length;
  const n = p.collection.length;
  return `<section class="col"><header><h2>Sua coleção</h2><div class="xpbar"><div style="width:${pct(n, total)}%"></div></div><b>${n} de ${total}</b></header>
    <div class="col-t">${COSMETIC_KINDS.map((k) => {
      const items = p.collection.filter((x) => x.def.kind === k.id);
      return `<div class="col-k ${items.length ? "" : "vazia"}"><h3>${visualArte(k.id)}<span>${k.label}<small>${items.length ? `${items.length} ${items.length === 1 ? "visual" : "visuais"}` : "Nenhum ainda"}</small></span></h3>
        ${items.map((x) => `<div class="cos ${x.equipped ? "eq" : ""}" style="--rar:var(--${x.def.rarity})">${cosPreview(x.def, "", true)}<b>${esc(x.def.name)}</b>${x.equipped ? `<button class="btn sm" data-shop="unequip" data-kind="${x.def.kind}">Tirar</button>` : `<button class="btn primary sm" data-shop="equip" data-id="${x.def.id}">Equipar</button>`}</div>`).join("")}</div>`;
    }).join("")}</div></section>`;
}
