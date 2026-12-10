// Portal → Shards (saldo, pacotes, card do Passe Premium, loja semanal, coleção) e Perfil → Passe de Batalha.
// Só desenha: toda compra/resgate vai para /api/site/action e o servidor valida de novo (preço, dono, rotação...).

import {
  COSMETIC_KINDS,
  ORDER_STATUS_LABEL,
  PASS_REWARD_ICON,
  PASS_XP_LABEL,
  PAYMENT_METHOD_LABEL,
  brl,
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
import { RARITY_LABEL, icon } from "../icons";
import { glyph } from "./glyphs";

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
  const k = COSMETIC_KINDS.find((x) => x.id === def.kind)!;
  // tryIt: passar o mouse/tocar abre a prévia no jogador da conta (tryon.ts)
  const t = tryIt ? ` data-try="${def.id}" tabindex="0" role="button" aria-label="Ver ${esc(def.name)} no seu jogador"` : "";
  return `<div class="cos-prev ${def.kind} fx-${def.fx} ${size}"${t} style="--c1:${def.preview.colors[0]};--c2:${def.preview.colors[1]}">${glyph(k.glyph, "gl")}${tryIt ? `<span class="try-hint">${glyph("olho", "gl")}Experimentar</span>` : ""}</div>`;
}

// ---------- Passe de Batalha ----------

const REWARD_STATE_LABEL: Record<RewardState, string> = { resgatado: "Resgatado", disponivel: "Resgatar", bloqueado: "Bloqueado", premium: "Premium", vazio: "", expirado: "Expirado" };

function rewardCell(lv: number, track: "free" | "premium", c: PassLevel["free"], busy: boolean) {
  if (!c.reward) return `<div class="bp-cell empty"><span class="muted">—</span></div>`;
  const ic = icon(PASS_REWARD_ICON[c.reward.type], "ico sm");
  const btn =
    c.state === "disponivel"
      ? `<button class="btn ${track === "premium" ? "prem" : "primary"} sm" data-pass="claim" data-level="${lv}" data-track="${track}" ${busy ? "disabled" : ""}>Resgatar</button>`
      : `<span class="bp-st ${c.state}">${c.state === "resgatado" ? glyph("olho", "gl xs") : c.state === "premium" || c.state === "bloqueado" ? glyph("cadeado", "gl xs") : ""}${REWARD_STATE_LABEL[c.state]}</span>`;
  return `<div class="bp-cell ${track} ${c.state}">${ic}<span class="bp-lbl">${esc(c.label)}</span>${btn}</div>`;
}

/** Card do Passe Premium (página de Shards): preço, status e acesso ao passe. */
export function passCard(p: PassView) {
  if (!p.season)
    return `<div class="card bp-card">
      <h2>${icon("passe-temporada", "ico md")}Passe de Batalha</h2>
      <div class="empty">${icon("passe-temporada", "ico lg")}<b>Nenhuma temporada ativa</b><p>${p.next ? `A próxima, <b>${esc(p.next.name)}</b>, começa em ${until(p.next.startsAt)}.` : "A próxima temporada ainda não foi anunciada."}</p></div>
    </div>`;
  const s = p.season;
  const status = p.premium
    ? `<span class="bp-badge on">${glyph("olho", "gl xs")}Premium ativo</span>`
    : s.phase === "resgate"
      ? `<span class="bp-badge">Temporada encerrada · resgate até ${dateBR(s.claimUntil)}</span>`
      : `<span class="bp-badge">Trilha gratuita</span>`;
  return `<div class="card bp-card ${p.premium ? "is-prem" : ""}">
    <h2>${icon("passe-temporada", "ico md")}Passe de Batalha Premium <small>${esc(s.name)}</small></h2>
    <div class="bp-card-body">
      <div class="bp-card-lv"><small>Seu nível</small><b>${p.level}<span>/50</span></b></div>
      <div class="bp-card-txt">
        ${status}
        <p>Libera a trilha premium dos 50 níveis, inclusive os que você já alcançou. ${s.phase === "ativa" ? `Termina em ${until(s.endsAt)}.` : ""}</p>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          ${p.canBuy ? `<button class="btn prem" data-pass="ask">${glyph("shard", "gl sm")}Ativar por ${num(s.premiumPrice)}</button>` : ""}
          <button class="btn" data-sub="passe">Ver o passe ›</button>
        </div>
      </div>
    </div>
  </div>`;
}

/** Perfil → Passe de Batalha. `block` = bloco de 10 níveis aberto; `only` = só resgatáveis. */
export function passTab(p: PassView, ui: { block: number; only: boolean; busy: boolean }) {
  if (!p.season)
    return `<div class="card"><div class="empty">${icon("passe-temporada", "ico xl")}<b>Nenhuma temporada do Passe de Batalha agora</b><p>${p.next ? `<b>${esc(p.next.name)}</b> começa em ${until(p.next.startsAt)}.` : "Quando a staff publicar a próxima temporada, ela aparece aqui e no /passe."}</p></div></div>`;
  const s = p.season;
  const total = p.claimable.free + p.claimable.premium;
  const xpP = p.max ? 100 : pct(p.into, p.need);
  const hero = `
  <div class="card bp-hero ${p.premium ? "is-prem" : ""}">
    <div class="bp-hero-top">
      <div>
        <small class="bp-kicker">${icon("passe-temporada", "ico xs")}Passe de Batalha</small>
        <h1>${esc(s.name)}</h1>
        <div class="muted" style="font-size:13px">${s.phase === "ativa" ? `Termina em <b>${until(s.endsAt)}</b>` : `Encerrada · resgate o que já desbloqueou até <b>${dateBR(s.claimUntil)}</b> (${until(s.claimUntil)})`}</div>
      </div>
      <div class="bp-prem">
        ${p.premium ? `<span class="bp-badge on">${glyph("olho", "gl xs")}Premium ativo</span>` : p.canBuy ? `<button class="btn prem" data-pass="ask">${glyph("shard", "gl sm")}Ativar Premium · ${num(s.premiumPrice)}</button>` : `<span class="bp-badge">Trilha gratuita</span>`}
      </div>
    </div>
    <div class="bp-lvl">
      <div class="lvl-badge"><div><small>NÍVEL</small><b>${p.level}</b></div></div>
      <div class="lvl-txt">
        <div class="row"><b>${p.max ? "Nível máximo" : `Rumo ao nível ${p.level + 1}`}</b><span class="spacer"></span><span class="xpnum">${p.max ? "50/50" : `${num(p.into)}/${num(p.need)} XP`}</span></div>
        <div class="xpbar ${p.max ? "max" : ""}"><div style="width:${xpP}%"></div></div>
        <div class="muted" style="font-size:12px;margin-top:4px">${p.max ? "Você completou o passe." : `Faltam ${num(Math.max(0, p.need - p.into))} XP · XP do passe é separado do XP do personagem.`}</div>
      </div>
    </div>
    <div class="bp-claimbar">
      <span>${total ? `<b>${total}</b> recompensa${total > 1 ? "s" : ""} para resgatar` : "Nada para resgatar agora"}${!p.premium && p.premiumUnlockNow ? ` · <span class="prem-txt">${p.premiumUnlockNow} premium esperando o Premium</span>` : ""}</span>
      <span class="spacer"></span>
      ${total ? `<button class="btn primary" data-pass="claimAll" ${ui.busy ? "disabled" : ""}>Resgatar tudo</button>` : ""}
    </div>
    ${!p.hasChar ? `<p class="muted" style="font-size:12.5px;margin:8px 0 0">Crie sua ficha com <b>/ficha</b> para progredir e resgatar.</p>` : ""}
  </div>`;

  // navegação: blocos de 10 níveis (com marcador do que dá para resgatar) + filtro + atalho para o nível atual
  const blocks = [0, 1, 2, 3, 4].map((b) => {
    const ls = p.levels.slice(b * 10, b * 10 + 10);
    const n = ls.filter((l) => l.free.state === "disponivel" || l.premium.state === "disponivel").length;
    const reached = p.level > b * 10;
    return `<button class="bp-blk ${ui.block === b && !ui.only ? "on" : ""} ${reached ? "reached" : ""}" data-pblock="${b}">${b * 10 + 1}–${b * 10 + 10}${n ? `<span class="dot">${n}</span>` : ""}</button>`;
  });
  const nav = `<div class="bp-nav">
    <div class="bp-blocks" role="tablist">${blocks.join("")}</div>
    <div class="bp-filters">
      <button class="chip ${ui.only ? "on" : ""}" data-pfilter="only">${glyph("alvo", "gl xs")}Resgatáveis${total ? ` (${total})` : ""}</button>
      <button class="chip" data-pblock="${Math.min(4, Math.floor((p.level - 1) / 10))}">${glyph("nivel", "gl xs")}Meu nível</button>
    </div>
  </div>`;

  const rows = (ui.only ? p.levels.filter((l) => l.free.state === "disponivel" || l.premium.state === "disponivel") : p.levels.slice(ui.block * 10, ui.block * 10 + 10))
    .map((l) => `<div class="bp-row ${l.level <= p.level ? "reached" : ""} ${l.level === p.level ? "cur" : ""}">
      <div class="bp-lv"><b>${l.level}</b>${l.level === p.level ? "<small>você</small>" : ""}</div>
      ${rewardCell(l.level, "free", l.free, ui.busy)}
      ${rewardCell(l.level, "premium", l.premium, ui.busy)}
    </div>`)
    .join("");
  const list = `<div class="card bp-list">
    <div class="bp-head"><span>Nível</span><span>${glyph("bola", "gl xs")}Gratuita</span><span class="prem-txt">${glyph("shard", "gl xs")}Premium</span></div>
    ${rows || `<div class="empty"><b>Nada para resgatar</b><p>Jogue partidas, treine e conclua missões para subir de nível.</p></div>`}
  </div>`;

  const rules = p.xpRules
    ? `<div class="card"><h2>${glyph("mais", "gl md")}Como ganhar XP do passe</h2><div class="bp-rules">${(Object.keys(PASS_XP_LABEL) as (keyof PassXpConfig)[])
        .filter((k) => p.xpRules![k] > 0)
        .map((k) => `<div><span>${PASS_XP_LABEL[k]}</span><b>+${num(p.xpRules![k])}</b></div>`)
        .join("")}</div><p class="muted" style="font-size:12px;margin:10px 0 0">Cada partida, treino, cena ou missão conta uma vez. O mesmo progresso aparece no <b>/passe</b> do Discord.</p></div>`
    : "";
  return `${hero}${nav}${list}${rules}`;
}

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
  const cards = p.packs
    .map((k) => {
      const first = fp.enabled && !fp.used ? Math.floor((k.base * fp.percent) / 100) : 0;
      return `<div class="pack">
        ${icon("moeda-premium", "ico lg")}
        <div class="pk-total">${num(packTotal(k) + first)}</div>
        <small>Ego Shards${k.bonus ? ` · ${num(k.base)} + ${num(k.bonus)} bônus` : ""}${first ? ` · +${num(first)} 1ª compra` : ""}</small>
        <span class="pk-price">${brl(k.priceCents)}</span>
        <button class="btn prem" data-pack="${k.id}" ${p.payments.enabled && !busy ? "" : "disabled"} title="${p.payments.enabled ? "" : "Venda ainda não aberta"}">${p.payments.enabled ? "Comprar" : "Em breve"}</button>
      </div>`;
    })
    .join("");
  const note = p.payments.enabled
    ? `Pagamento por ${p.payments.methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(" ou ")} (Mercado Pago). O saldo entra só depois que o pagamento é confirmado.`
    : "A venda de Ego Shards ainda não abriu. Quando abrir, será por PIX ou cartão (Mercado Pago), e o saldo entra só depois da confirmação do pagamento.";
  return `<div class="card" id="pacotes">
    <h2>${icon("moeda-premium", "ico md")}Pacotes de Ego Shards ${fp.enabled && !fp.used ? `<small>1ª compra: +${fp.percent}%</small>` : ""}</h2>
    ${p.packs.length ? `<div class="packs">${cards}</div>` : `<div class="empty">${icon("moeda-premium", "ico lg")}<b>Pacotes em definição</b><p>Os pacotes ainda não foram configurados.</p></div>`}
    <p class="muted" style="font-size:12.5px;margin:12px 0 0">${note}</p>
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
  return `<div class="modal" data-packm="cancel"><div class="card" role="dialog" aria-label="Comprar Ego Shards">
    <h2>${icon("moeda-premium", "ico md")}Comprar ${num(packTotal(k))} Ego Shards</h2>
    <div class="buy-facts"><div><small>Pacote</small><b>${esc(k.name)}</b></div><div><small>Valor</small><b>${brl(k.priceCents)}</b></div></div>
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

/** Desenho do verso da carta: losangos encaixados e linhas de circuito, na cor da raridade (currentColor). */
const CARD_BACK = `<svg class="mk-art" viewBox="0 0 120 200" fill="none" stroke="currentColor" aria-hidden="true">
  <path d="M60 0v36l-10 10v12M60 36l10 10v12" stroke-width=".7" opacity=".45"/>
  <path d="M8 0l52 52L112 0" stroke-width=".6" opacity=".25"/>
  <path d="M60 128v72" stroke-width=".7" opacity=".4"/>
  <path d="M60 52l48 48-48 48-48-48z" stroke-width=".8" opacity=".55"/>
  <path d="M60 74l26 26-26 26-26-26z" stroke-width="2.2"/>
  <path d="M60 84l16 16-16 16-16-16zM60 84v32" stroke-width=".8" opacity=".7"/>
  <path d="M60 60l4 4-4 4-4-4z" fill="currentColor" stroke="none"/>
  <path d="M44 62l5 4M76 62l-5 4M44 182l5-4M76 182l-5-4" stroke-width="1.6" opacity=".8"/>
  <circle cx="60" cy="54" r="1" fill="currentColor" stroke="none"/>
</svg>`;

function marketCard(o: WeeklyOffer, i: number, shown: boolean, balance: number, busy: boolean) {
  const short = !o.purchased && balance < o.price;
  const rar = RARITY_LABEL[o.def.rarity] ?? o.def.rarity;
  const action = o.purchased
    ? `<button class="btn mk-owned" data-shsub="geral" data-goto-col="1">${glyph("olho", "gl xs")}Comprado · ver coleção</button>`
    : `<button class="btn prem mk-buy" data-wk="ask" data-offer="${o.id}" ${short || busy ? "disabled" : ""}>${short ? `Faltam ${num(o.price - balance)}` : "Comprar"}</button>`;
  return `<div class="mk-card sr ${shown ? "shown" : ""} ${o.purchased ? "bought" : ""}" style="--i:${i};--rar:var(--${o.def.rarity})" data-mkcard="${o.id}">
    <div class="mk-inner">
      <button class="mk-face mk-back" data-wkflip="${o.id}" aria-label="Revelar carta ${rar}" ${shown ? 'tabindex="-1" aria-hidden="true"' : ""}>
        ${CARD_BACK}
        <span class="mk-rar">${rar}</span>
        <span class="mk-tap">${glyph("olho", "gl xs")}Revelar</span>
      </button>
      <div class="mk-face mk-front" ${shown ? "" : 'aria-hidden="true"'}>
        <span class="mk-rar">${rar}</span>
        ${cosPreview(o.def, "mk", shown)}
        <div class="mk-txt"><small>${esc(o.kindLabel)}</small><b>${esc(o.def.name)}</b><p>${esc(o.def.desc)}</p></div>
        <div class="mk-price">${o.discountPct ? `<em>-${o.discountPct}%</em><s>${num(o.basePrice)}</s>` : ""}<span>${glyph("shard", "gl sm")}${num(o.price)}</span></div>
        ${action}
      </div>
    </div>
    <i class="mk-burst" aria-hidden="true"></i>
  </div>`;
}

/** Sub-aba Shards → Loja semanal. */
export function weeklyTab(w: WeeklyView, balance: number, busy: boolean) {
  if (!w.visible)
    return `<div class="card"><div class="empty">${icon("loja", "ico lg")}<b>A loja semanal ainda não abriu</b><p>Quando abrir, sua seleção de visuais aparece aqui toda semana.</p></div></div>`;
  const rev = revealedOffers();
  const shownN = w.offers.filter((o) => o.purchased || rev.has(o.id)).length;
  const anyDiscount = w.offers.some((o) => o.discountPct);
  const devNote = w.dev && !w.enabled ? `<div class="wk-dev-off sr">${glyph("cadeado", "gl xs")}Desligada para os jogadores — só a conta de dev vê esta aba.</div>` : "";
  const empty =
    w.emptyReason === "tudo"
      ? `<div class="empty sr">${icon("loja", "ico lg")}<b>Você já tem todos os visuais disponíveis</b><p>Novos visuais entram na rotação quando forem publicados.</p></div>`
      : `<div class="empty sr">${icon("loja", "ico lg")}<b>Nenhum visual publicado ainda</b><p>A seleção aparece quando houver visuais à venda.</p></div>`;
  return `<div class="mk" data-mk>
    <section class="mk-hero">
      <div class="mk-kicker sr">${icon("loja", "ico xs")}Loja semanal · só sua</div>
      <h1 class="mk-title sr">Vitrine<span>.</span>Secreta</h1>
      <div class="mk-ends sr"><i></i><span>Termina em <b>${w.rotation ? until(w.rotation.endsAt) : "—"}</b></span><i></i></div>
      <p class="mk-how sr">Toda semana a vitrine separa até ${w.offers.length || 5} visuais <b>só para você</b>, sorteados entre os que você ainda não tem. As cartas chegam viradas: a cor mostra a raridade. Revele uma por uma, compre com Ego Shards e o visual vai direto para a sua coleção. A seleção troca ${esc(w.schedule.replace(/ \(.*\)$/, ""))}.</p>
      <div class="mk-steps">
        <div class="sr" style="--i:0"><b>1</b><span>Revele</span><small>toque em cada carta</small></div>
        <div class="sr" style="--i:1"><b>2</b><span>Compre</span><small>${anyDiscount ? "com desconto, " : ""}preço fixo até o giro</small></div>
        <div class="sr" style="--i:2"><b>3</b><span>Equipe</span><small>na sua coleção, quando quiser</small></div>
      </div>
      <div class="mk-scroll sr" aria-hidden="true"><span>Suas cartas</span><i></i></div>
    </section>
    ${devNote}
    <section class="mk-deck">
      ${w.offers.length ? `<div class="mk-deck-head sr"><span>${glyph("shard", "gl sm")}Saldo <b>${num(balance)}</b></span><span data-mk-count>${shownN}/${w.offers.length} reveladas</span></div>
      <div class="mk-grid">${w.offers.map((o, i) => marketCard(o, i, o.purchased || rev.has(o.id), balance, busy)).join("")}</div>` : empty}
    </section>
    ${devPanel(w) ? `<div class="sr">${devPanel(w)}</div>` : ""}
  </div>`;
}

/** Vira a carta (sem re-renderizar a página): brilho, giro e o item aparece. */
export function flipCard(id: string, w: WeeklyView) {
  const el = document.querySelector<HTMLElement>(`[data-mkcard="${CSS.escape(id)}"]`);
  if (!el || el.classList.contains("shown")) return;
  markRevealed(id, w.offers.map((o) => o.id));
  el.classList.add("flipping");
  const done = () => {
    el.classList.remove("flipping");
    el.classList.add("shown");
    el.querySelector(".mk-back")?.setAttribute("tabindex", "-1");
    el.querySelector(".mk-back")?.setAttribute("aria-hidden", "true");
    el.querySelector(".mk-front")?.removeAttribute("aria-hidden");
    const prev = el.querySelector<HTMLElement>(".mk-front .cos-prev");
    const off = w.offers.find((o) => o.id === id);
    if (prev && off && !prev.dataset.try) prev.outerHTML = cosPreview(off.def, "mk", true);
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) done();
  else el.querySelector(".mk-inner")!.addEventListener("animationend", done, { once: true });
  const rev = revealedOffers();
  const n = w.offers.filter((o) => o.purchased || rev.has(o.id)).length;
  const c = document.querySelector("[data-mk-count]");
  if (c) c.textContent = `${n}/${w.offers.length} reveladas`;
}

let mkObserver: IntersectionObserver | null = null;

/**
 * Animação de rolagem: cada bloco .sr entra ao aparecer na tela e sai (para cima) quando passa do topo.
 * `instant`: re-renderização da mesma aba (compra, saldo): o que já está na tela aparece sem animar de novo.
 */
export function bindMarket(instant: boolean) {
  mkObserver?.disconnect();
  mkObserver = null;
  const root = document.querySelector<HTMLElement>("[data-mk]");
  if (!root) return;
  const els = [...root.querySelectorAll<HTMLElement>(".sr")];
  if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    root.classList.add("mk-instant");
    const vh = innerHeight;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) el.classList.add("in");
    }
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("mk-instant")));
  }
  mkObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        // entra com ~1/3 visível (ou se for maior que a tela); sai quando sobra menos que isso
        const big = e.boundingClientRect.height > (e.rootBounds?.height ?? innerHeight) * 0.8;
        if (e.isIntersecting && (e.intersectionRatio >= 0.34 || big)) {
          el.classList.add("in");
          el.classList.remove("up");
        } else {
          el.classList.remove("in");
          el.classList.toggle("up", e.boundingClientRect.top < 0);
        }
      }
    },
    { rootMargin: "-64px 0px -6% 0px", threshold: [0, 0.34, 0.6, 1] },
  );
  els.forEach((el) => mkObserver!.observe(el));
}

/** Chamada da loja semanal na visão geral de Shards. */
export function weeklyTeaser(w: WeeklyView) {
  if (!w.visible || !w.offers.length) return "";
  const hidden = hiddenCount(w);
  return `<button class="mk-teaser" data-shsub="semanal">
    <div class="mk-teaser-cards">${w.offers.slice(0, 5).map((o) => `<i style="--rar:var(--${o.def.rarity})"></i>`).join("")}</div>
    <div><small>Loja semanal · troca em ${w.rotation ? until(w.rotation.endsAt) : "—"}</small><b>Vitrine Secreta</b><p>${hidden ? `${hidden} carta${hidden === 1 ? "" : "s"} esperando para ser revelada${hidden === 1 ? "" : "s"}.` : "Sua seleção desta semana."}</p></div>
    <span class="go">›</span>
  </button>`;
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
  const groups = COSMETIC_KINDS.map((k) => ({ k, items: p.collection.filter((x) => x.def.kind === k.id) })).filter((g) => g.items.length);
  const body = groups.length
    ? groups
        .map(({ k, items }) => `<div class="cos-group">
          <h3>${glyph(k.glyph, "gl sm")}${k.label} <small>${items.length}</small></h3>
          <p class="dest">${glyph("alvo", "gl xs")}${esc(k.dest)}</p>
          <div class="cos-grid">${items
            .map(
              (x) => `<div class="cos owned ${x.equipped ? "eq" : ""}" style="--c1:${x.def.preview.colors[0]}">${cosPreview(x.def, "", true)}<div class="cos-txt"><b>${esc(x.def.name)}</b><p>${esc(x.def.desc)}</p></div>
              <div class="cos-foot">${x.equipped ? `<span class="cos-st on">${glyph("olho", "gl xs")}Equipado</span><button class="btn" data-shop="unequip" data-kind="${x.def.kind}">Tirar</button>` : `<span class="cos-st own">Na coleção</span><button class="btn" data-shop="equip" data-id="${x.def.id}">Equipar</button>`}</div></div>`,
            )
            .join("")}</div>
        </div>`)
        .join("")
    : `<div class="empty">${icon("loja", "ico lg")}<b>Nenhum visual ainda</b><p>Visuais vêm da loja semanal e do Passe de Batalha.</p></div>`;
  return `<div class="card"><h2>${glyph("olho", "gl md")}Sua coleção <small>equipe e troque quando quiser</small></h2>${body}</div>`;
}
