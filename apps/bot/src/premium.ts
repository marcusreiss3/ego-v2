// /loja-premium: o mesmo saldo de Ego Shards da página Shards do portal, com o Passe Premium, os pacotes, a loja
// semanal da conta (a mesma seleção do portal) e a coleção de visuais (equipar/tirar). Visual avulso se compra só
// pela loja semanal; o passe pelo /passe ou pelo portal.
// Também ficam aqui os subcomandos da staff (/admin loja-*): preço-base e publicação, pacotes, fontes, bônus e a
// loja semanal (ligar, desconto, dia/horário do giro).

import {
  COSMETICS,
  COSMETIC_KINDS,
  FLOW_ROLL10_COST,
  FLOW_ROLL_COST,
  MAX_TRAIT_SLOTS,
  ORDER_STATUS_LABEL,
  WEEKDAY_LABEL,
  WEEKLY_LIMITS,
  weeklyScheduleLabel,
  PAYMENT_METHOD_LABEL,
  PREMIUM_LIMITS,
  SHARD_FAQ,
  SHARD_SOURCES,
  brl,
  getCosmetic,
  chestText,
  firstPurchaseExtra,
  packTotal,
  type CosmeticKind,
  type PremiumConfig,
  type ShardSourceId,
} from "@ego/content";
import type { Repo } from "@ego/db";
import {
  ApplicationCommandOptionType,
  ButtonBuilder,
  type APIApplicationCommandSubcommandOption,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type StringSelectMenuInteraction,
} from "discord.js";
import { publicBase } from "./guides";
import { faixaArt, faixaFixa, lojaArt, pacotesArt } from "./art/telas";
import { RAR } from "./art/kit";
import { ButtonStyle, OK, btn, comArte, e, emo, emojiUrl, mostrar, notice, num, row, section, select, sep, text, type Cena, type Part } from "./ui";

/** Roxo da moeda de apoio (o mesmo do portal). */
export const PREMIUM_COLOR = 0x8b5cf6;

const pid = (owner: string, action: string, ...args: (string | number)[]) => ["lp", owner, action, ...args].join("|");
const kindOf = (k: CosmeticKind) => COSMETIC_KINDS.find((x) => x.id === k)!;
const shard = () => e("moeda-premium") || "💎";

/** Link pessoal para a aba Shards do portal (login de uso único), ou null sem endereço público. */
function siteButton(repo: Repo, uid: string): ButtonBuilder | null {
  const base = publicBase(repo);
  if (!base) return null;
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`${base}/site/entrar?t=${repo.createLoginToken(uid)}&aba=shards`).setLabel("Abrir no portal");
  const em = emo("moeda-premium");
  if (em) b.setEmoji(em);
  return b;
}

const RARITY_NAME: Record<string, string> = { comum: "Comum", rara: "Rara", epica: "Épica", lendaria: "Lendária", mitica: "Mítica" };

// ---------- telas ----------

const ICONE_VISUAL: Record<CosmeticKind, string> = { aura: "fluxo", moldura: "ficha-aparencia", trilha: "acao-corrida", entrada: "portal", comemoracao: "trofeu-copa" };

export const homeScene = (repo: Repo, uid: string, msg = ""): Promise<Cena> => comArte("loja", `Loja Premium: saldo de ${num(repo.premium.view(uid, 0).balance)} Ego Shards`, () => lojaArt(repo, uid), (art) => home(repo, uid, msg, art));
export const sourcesScene = (repo: Repo, uid: string): Promise<Cena> => comArte("pacotes", "Pacotes de Ego Shards", () => pacotesArt(repo, uid), (art) => sources(repo, uid, art));
export const faqScene = (uid: string): Promise<Cena> => comArte("perguntas", "Perguntas frequentes da loja", () => faixaFixa("loja:faq", { icone: "guia", rotulo: "Loja Premium", titulo: "Perguntas frequentes", cor: "#8B5CF6", cenario: "bg-loja" }), (art) => faq(uid, art));
export function detailScene(repo: Repo, uid: string, id: string, msg = ""): Promise<Cena> {
  const x = repo.premium.view(uid, 0).collection.find((c) => c.def.id === id);
  if (!x) return homeScene(repo, uid, "Esse visual não está na sua coleção.");
  const k = kindOf(x.def.kind);
  return comArte("visual", `${k.label}: ${x.def.name}`, () => faixaArt({ icone: ICONE_VISUAL[x.def.kind], rotulo: `${k.label} · ${RARITY_NAME[x.def.rarity]}${x.equipped ? " · equipado" : ""}`, titulo: x.def.name, resumo: x.def.desc, cor: RAR[x.def.rarity], cenario: "bg-loja" }), (art) => detail(repo, uid, id, msg, art));
}

export function home(repo: Repo, uid: string, msg = "", art?: Part): Part[] {
  const v = repo.premium.view(uid, 5);
  const pass = repo.pass.view(uid);
  const wk = repo.weekly.view(uid);
  const parts: Part[] = art ? [art] : [
    section(
      `## ${shard()} Loja Premium\nSaldo: **${num(v.balance)} Ego Shards**\n-# Moeda de apoio da sua conta: a mesma do portal, não expira e não se transfere. Nada aqui muda atributos em campo.`,
      emojiUrl("moeda-premium"),
    ),
  ];
  if (msg) parts.push(text(msg));
  if (!art) parts.push(sep());
  // Passe Premium
  const passLine = !pass.season
    ? "Nenhuma temporada ativa agora."
    : pass.premium
      ? `**${pass.season.name}** · 💜 Premium ativo · nível ${pass.level}/50`
      : `**${pass.season.name}** · Premium por ${shard()} **${num(pass.season.premiumPrice)}** · você está no nível ${pass.level}/50`;
  if (!art) parts.push(text(`### ${e("passe-temporada")} Passe de Batalha\n${passLine}`));
  // loja semanal (a mesma seleção do portal)
  if (wk.visible && art) parts.push(text(`${wk.offers.length ? "" : `${wk.emptyReason === "tudo" ? "Você já tem todos os visuais disponíveis." : "Nenhum visual publicado ainda."}\n`}-# Vitrine só sua${wk.enabled ? "" : " · desligada (só o dev vê)"} · novo giro ${wk.rotation ? `<t:${Math.floor(wk.rotation.endsAt / 1000)}:R>` : ""} · nada aqui muda atributos em campo`));
  else if (wk.visible) {
    const lines = wk.offers.length
      ? wk.offers.map((o) => (o.purchased ? `▸ **${o.def.name}** · ${o.kindLabel} — ✅ comprado` : `▸ Carta **${RARITY_NAME[o.def.rarity]}** (virada) — ${o.discountPct ? `~~${num(o.basePrice)}~~ ` : ""}${shard()} ${num(o.price)}`)).join("\n")
      : wk.emptyReason === "tudo"
        ? "Você já tem todos os visuais disponíveis."
        : "Nenhum visual publicado ainda.";
    parts.push(text(`### ${e("loja")} Loja semanal${wk.enabled ? "" : " · desligada (só o dev vê)"}\n${lines}\n-# Sua seleção, preços fixos até o giro ${wk.rotation ? `<t:${Math.floor(wk.rotation.endsAt / 1000)}:R>` : ""}. As cartas chegam viradas: revele e compre no portal.`));
  }
  // coleção
  const owned = v.collection;
  parts.push(text(`### Sua coleção · ${owned.length}\n${owned.length ? COSMETIC_KINDS.map((k) => { const it = owned.filter((x) => x.def.kind === k.id); return it.length ? `**${k.label}:** ${it.map((x) => (x.equipped ? `**${x.def.name}** (equipado)` : x.def.name)).join(", ")}` : ""; }).filter(Boolean).join("\n") : "Nenhum visual ainda: eles vêm da loja semanal e do Passe de Batalha."}`));
  if (owned.length)
    parts.push(row(select(pid(uid, "item"), "Equipar ou tirar um visual", owned.map((x) => ({ label: x.def.name, value: x.def.id, description: `${kindOf(x.def.kind).label}${x.equipped ? " · equipado" : ""}`, icon: "loja" })))));
  const buttons = [btn(`bp|${uid}|pag`, "Passe de Batalha", { icon: "passe-temporada" }), btn(pid(uid, "fontes"), "Pacotes e como conseguir", { icon: "moeda-premium" }), btn(pid(uid, "faq"), "Perguntas", { icon: "missao" })];
  const site = siteButton(repo, uid);
  if (site) buttons.push(site);
  parts.push(row(...buttons));
  if (v.history.length) parts.push(text(`-# Últimas movimentações: ${v.history.slice(0, 3).map((h) => `${h.delta > 0 ? "+" : ""}${num(h.delta)} ${h.reason}`).join(" · ")}`));
  return parts;
}

export function detail(repo: Repo, uid: string, id: string, msg = "", art?: Part): Part[] {
  const v = repo.premium.view(uid, 0);
  const x = v.collection.find((c) => c.def.id === id);
  if (!x) return home(repo, uid, "Esse visual não está na sua coleção.");
  const k = kindOf(x.def.kind);
  const parts: Part[] = art ? [art, text(`**Onde aparece:** ${k.dest}`)] : [text(`-# Sua coleção · ${k.label}\n## ${x.def.name}\n${x.def.desc}\n**Onde aparece:** ${k.dest}\n**Situação:** ${x.equipped ? "✅ equipado" : "na coleção"}`)];
  if (msg) parts.push(text(msg));
  parts.push(sep());
  parts.push(row(x.equipped ? btn(pid(uid, "tirar", x.def.kind, id), "Tirar") : btn(pid(uid, "equipar", id), "Equipar", { style: ButtonStyle.Primary }), btn(pid(uid, "ver"), "Voltar")));
  return parts;
}

export function sources(repo: Repo, uid: string, art?: Part): Part[] {
  const v = repo.premium.view(uid, 0);
  const active = v.sources.filter((s) => s.active).map((s) => {
    const d = SHARD_SOURCES.find((x) => x.id === s.id)!;
    return `▸ **${d.name}**${s.amount ? ` · ${num(s.amount)}` : ""} — ${d.desc}`;
  });
  const later = v.sources.filter((s) => !s.active).map((s) => SHARD_SOURCES.find((x) => x.id === s.id)!.name.toLowerCase());
  const fp = v.firstPurchase;
  const packs = v.packs.length
    ? v.packs
        .map((p) => {
          const first = fp.enabled && !fp.used ? Math.floor((p.base * fp.percent) / 100) : 0;
          return `▸ **${p.name}** — ${num(p.base)}${p.bonus ? ` + ${num(p.bonus)} bônus` : ""}${first ? ` + ${num(first)} 1ª compra` : ""} = **${num(packTotal(p) + first)}** · ${brl(p.priceCents)}`;
        })
        .join("\n")
    : "Pacotes em definição.";
  const extras = fp.enabled && !fp.used
    ? `### ${e("presente")} Só na primeira compra\n${v.packs.map((p) => ({ p, x: firstPurchaseExtra(p.priceCents) })).filter((o) => o.x).map(({ p, x }) => `**${p.name}** · ${e("moeda-jogo")} ${num(x!.coins)} · ${e("bau")} ${x!.chest.name}\n-# ${chestText(x!)}`).join("\n")}`
    : "";
  const pay = v.payments.enabled
    ? `-# Pagamento por ${v.payments.methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(" ou ")} (Mercado Pago) no portal. O saldo entra só depois da confirmação.`
    : "-# A venda de Ego Shards ainda não abriu. Quando abrir: PIX ou cartão (Mercado Pago) no portal, com crédito só depois da confirmação do pagamento.";
  const orders = v.orders.length ? `\n### Seus pedidos\n${v.orders.slice(0, 5).map((o) => `▸ ${o.packName} · ${brl(o.amountCents)} — **${ORDER_STATUS_LABEL[o.status]}**`).join("\n")}` : "";
  if (art)
    return [
      art,
      ...(extras ? [text(extras), sep()] : []),
      text(`${pay}${orders}`),
      sep(),
      text(`### Como conseguir Ego Shards\n${active.join("\n")}${later.length ? `\n-# Em definição: ${later.join(", ")}.` : ""}`),
      row(btn(pid(uid, "ver"), "Voltar à loja", { icon: "loja" })),
    ];
  return [
    text(`-# Loja Premium\n## Como conseguir Ego Shards\n${active.join("\n")}${later.length ? `\n-# Em definição: ${later.join(", ")}.` : ""}`),
    sep(),
    text(`### Pacotes de Ego Shards${fp.enabled && !fp.used ? ` · 1ª compra +${fp.percent}%` : ""}\n${packs}${extras ? `\n${extras}` : ""}\n${pay}${orders}`),
    row(btn(pid(uid, "ver"), "Voltar ao catálogo")),
  ];
}

export function faq(uid: string, art?: Part): Part[] {
  return [...(art ? [art] : []), text(`${art ? "" : "-# Loja Premium\n## Perguntas frequentes\n"}${SHARD_FAQ.map((f) => `**${f.q}**\n${f.a}`).join("\n\n")}`), row(btn(pid(uid, "ver"), "Voltar ao catálogo"))];
}

// ---------- comando e botões ----------

export const PREMIUM_COMMAND = { name: "loja-premium", description: "Ego Shards: saldo, Passe Premium, loja semanal, coleção e pacotes" } as const;

export function setupPremium(repo: Repo) {
  return {
    onCommand(i: ChatInputCommandInteraction) {
      return mostrar(i, PREMIUM_COLOR, () => homeScene(repo, i.user.id));
    },

    async onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
      const [, owner, action, ...args] = i.customId.split("|");
      if (owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/loja-premium** você mesmo."));
      const uid = owner;
      let cena: () => Promise<Cena>;
      switch (action) {
        case "item": {
          const id = i.isStringSelectMenu() ? i.values[0] : args[0];
          cena = () => detailScene(repo, uid, id);
          break;
        }
        case "equipar": {
          const r = repo.premium.equip(uid, args[0]);
          cena = () => detailScene(repo, uid, args[0], r.ok ? "Visual equipado." : `**Não deu:** ${r.error}`);
          break;
        }
        case "tirar": {
          const r = repo.premium.unequip(uid, args[0] as CosmeticKind);
          cena = () => detailScene(repo, uid, args[1], r.ok ? "Visual tirado." : `**Não deu:** ${r.error}`);
          break;
        }
        case "fontes":
          cena = () => sourcesScene(repo, uid);
          break;
        case "faq":
          cena = () => faqScene(uid);
          break;
        default:
          cena = () => homeScene(repo, uid);
      }
      return mostrar(i, PREMIUM_COLOR, cena, { noLugar: true });
    },
  };
}

// ---------- staff: configuração da loja ----------

const itemChoices = COSMETICS.map((c) => ({ name: `${c.name} (${kindOf(c.kind).label}${c.live ? "" : ", em produção"})`.slice(0, 100), value: c.id }));
const WEEKDAY_CHOICES = WEEKDAY_LABEL.map((name, value) => ({ name, value }));

export const PREMIUM_ADMIN_SUBCOMMANDS: APIApplicationCommandSubcommandOption[] = [
  {
    name: "loja-item",
    description: "Loja semanal: preço-base e publicação de um visual (sem opções: mostra a configuração)",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "item", description: "Visual", type: ApplicationCommandOptionType.String, choices: itemChoices },
      { name: "preco", description: `Preço-base em Ego Shards (0 = a definir; até ${PREMIUM_LIMITS.itemPrice})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.itemPrice },
      { name: "a_venda", description: "Publicar na loja semanal (precisa de preço e visual pronto)", type: ApplicationCommandOptionType.Boolean },
    ],
  },
  {
    name: "loja-pacote",
    description: "Loja Premium: cria, altera ou remove um pacote de Ego Shards",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "id", description: "Id curto (ex.: inicial, medio)", type: ApplicationCommandOptionType.String, required: true, max_length: 30 },
      { name: "nome", description: "Nome mostrado", type: ApplicationCommandOptionType.String, max_length: 40 },
      { name: "base", description: "Quantidade-base de Ego Shards", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packShards },
      { name: "bonus", description: "Bônus de Ego Shards", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packShards },
      { name: "preco_centavos", description: "Preço em centavos de real (ex.: 1990 = R$ 19,90)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packPriceCents },
      { name: "ordem", description: "Ordem de exibição (menor primeiro)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 1000 },
      { name: "ligado", description: "Mostrar o pacote", type: ApplicationCommandOptionType.Boolean },
      { name: "remover", description: "Apaga o pacote", type: ApplicationCommandOptionType.Boolean },
    ],
  },
  {
    name: "loja-semanal",
    description: "Loja semanal: ligar, ofertas por conta, desconto e dia/horário do giro (sem opções: mostra)",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "ligada", description: "Mostrar a vitrine e liberar compras para os jogadores", type: ApplicationCommandOptionType.Boolean },
      { name: "ofertas", description: `Ofertas por conta (até ${WEEKLY_LIMITS.slots})`, type: ApplicationCommandOptionType.Integer, min_value: 1, max_value: WEEKLY_LIMITS.slots },
      { name: "dia", description: "Dia do giro", type: ApplicationCommandOptionType.Integer, choices: WEEKDAY_CHOICES },
      { name: "hora", description: "Hora do giro (0–23)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 23 },
      { name: "minuto", description: "Minuto do giro", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 59 },
      { name: "fuso", description: "Fuso (ex.: America/Sao_Paulo)", type: ApplicationCommandOptionType.String, max_length: 60 },
      { name: "desconto", description: "Sortear desconto em cada oferta", type: ApplicationCommandOptionType.Boolean },
      { name: "desconto_min", description: "Desconto mínimo (%)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: WEEKLY_LIMITS.maxDiscount },
      { name: "desconto_max", description: "Desconto máximo (%)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: WEEKLY_LIMITS.maxDiscount },
      { name: "mitica_chance", description: "Chance (%) de uma Mítica aparecer na seleção de cada conta", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 100 },
      { name: "lendaria_garantida", description: "Toda seleção traz pelo menos 1 Lendária", type: ApplicationCommandOptionType.Boolean },
    ],
  },
  {
    name: "loja-fonte",
    description: "Loja Premium: liga/desliga uma fonte de Ego Shards mostrada no portal e no bot",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "fonte", description: "Fonte", type: ApplicationCommandOptionType.String, required: true, choices: SHARD_SOURCES.map((s) => ({ name: s.name, value: s.id })) },
      { name: "ativa", description: "Mostrar como fonte ativa", type: ApplicationCommandOptionType.Boolean, required: true },
    ],
  },
  {
    name: "loja-bonus",
    description: "Loja Premium: bônus na primeira compra de saldo da conta",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "ligado", description: "Bônus ligado", type: ApplicationCommandOptionType.Boolean, required: true },
      { name: "porcentagem", description: `% da quantidade-base (até ${PREMIUM_LIMITS.firstPurchasePercent})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.firstPurchasePercent },
    ],
  },
];

function configSummary(c: PremiumConfig): string {
  const items = COSMETICS.map((d) => {
    const it = c.items[d.id];
    return `▸ \`${d.id}\` ${d.name} — ${it?.price ? `${num(it.price)}` : "preço a definir"}${it?.enabled ? " · **publicado**" : ""}${d.live ? "" : " · em produção"}`;
  }).join("\n");
  const packs = c.packs.length ? c.packs.map((p) => `▸ ${p.order}. \`${p.id}\` ${p.name} — ${num(p.base)} + ${num(p.bonus)} · ${brl(p.priceCents)}${p.enabled ? " · **ligado**" : " · desligado"}`).join("\n") : "nenhum";
  const src = SHARD_SOURCES.map((s) => `${s.name}: ${(c.sources[s.id] ?? s.defaultOn) ? "ativa" : "desligada"}`).join(" · ");
  return `## ${e("moeda-premium")} Configuração da Loja Premium\n**Visuais (preço-base · loja semanal)**\n${items}\n**Pacotes**\n${packs}\n**1ª compra:** ${c.firstPurchase.enabled ? `+${c.firstPurchase.percent}%` : "desligado"}\n**Fontes:** ${src}\n**Compra de saldo (dinheiro real):** ${c.payments.enabled ? "ligada" : "desligada (integração de pagamento não está pronta)"}`.slice(0, 3900);
}

/** Trata /admin loja-*. Devolve null se o subcomando não é da loja. */
export function onPremiumAdmin(repo: Repo, i: ChatInputCommandInteraction, sub: string, audit: (action: string, target: string | null, data: unknown) => void) {
  if (sub === "loja-item") {
    const id = i.options.getString("item");
    const price = i.options.getInteger("preco");
    const sale = i.options.getBoolean("a_venda");
    if (!id || (price === null && sale === null)) return i.reply(notice(configSummary(repo.premium.config()), PREMIUM_COLOR));
    const r = repo.premium.setItem(id, { ...(price !== null ? { price: price || null } : {}), ...(sale !== null ? { enabled: sale } : {}) });
    if (!r.ok) return i.reply(notice(r.error));
    audit("loja-item", null, { id, ...r.config.items[id] });
    const it = r.config.items[id];
    return i.reply(notice(`${e("loja")} **${getCosmetic(id)!.name}**: ${it?.price ? `${num(it.price)} Ego Shards` : "preço a definir"} · ${it?.enabled ? "**publicado** (entra no sorteio da loja semanal)" : "fora da loja semanal"}.\n-# Ofertas já sorteadas nesta rotação mantêm o preço gravado.`, OK));
  }
  if (sub === "loja-pacote") {
    const id = i.options.getString("id", true).trim().toLowerCase();
    if (i.options.getBoolean("remover")) {
      const r = repo.premium.removePack(id);
      if (!r.ok) return i.reply(notice(r.error));
      audit("loja-pacote", null, { id, removido: true });
      return i.reply(notice(`${e("moeda-premium")} Pacote \`${id}\` removido.`, OK));
    }
    const r = repo.premium.setPack({
      id,
      ...(i.options.getString("nome") !== null ? { name: i.options.getString("nome")! } : {}),
      ...(i.options.getInteger("base") !== null ? { base: i.options.getInteger("base")! } : {}),
      ...(i.options.getInteger("bonus") !== null ? { bonus: i.options.getInteger("bonus")! } : {}),
      ...(i.options.getInteger("preco_centavos") !== null ? { priceCents: i.options.getInteger("preco_centavos")! } : {}),
      ...(i.options.getInteger("ordem") !== null ? { order: i.options.getInteger("ordem")! } : {}),
      ...(i.options.getBoolean("ligado") !== null ? { enabled: i.options.getBoolean("ligado")! } : {}),
    });
    if (!r.ok) return i.reply(notice(r.error));
    const p = r.config.packs.find((x) => x.id === id)!;
    audit("loja-pacote", null, p);
    return i.reply(notice(`${e("moeda-premium")} Pacote **${p.name}** (\`${p.id}\`): ${num(p.base)} + ${num(p.bonus)} = **${num(packTotal(p))}** Ego Shards · ${brl(p.priceCents)} · ${p.enabled ? "ligado" : "desligado"}.\n-# A compra com dinheiro real continua desligada até a integração de pagamento ficar pronta; o pacote aparece só como informação.`, OK));
  }
  if (sub === "loja-semanal") {
    const o = i.options;
    const patch: Parameters<Repo["weekly"]["setConfig"]>[0] = {};
    if (o.getBoolean("ligada") !== null) patch.enabled = o.getBoolean("ligada")!;
    if (o.getInteger("ofertas") !== null) patch.slots = o.getInteger("ofertas")!;
    const rot: Record<string, unknown> = {};
    if (o.getInteger("dia") !== null) rot.weekday = o.getInteger("dia");
    if (o.getInteger("hora") !== null) rot.hour = o.getInteger("hora");
    if (o.getInteger("minuto") !== null) rot.minute = o.getInteger("minuto");
    if (o.getString("fuso") !== null) rot.tz = o.getString("fuso");
    if (Object.keys(rot).length) patch.rotation = rot;
    const disc: Record<string, unknown> = {};
    if (o.getBoolean("desconto") !== null) disc.enabled = o.getBoolean("desconto");
    if (o.getInteger("desconto_min") !== null) disc.minPct = o.getInteger("desconto_min");
    if (o.getInteger("desconto_max") !== null) disc.maxPct = o.getInteger("desconto_max");
    if (Object.keys(disc).length) patch.discount = disc;
    const rar: Record<string, unknown> = {};
    if (o.getInteger("mitica_chance") !== null) rar.mythicChancePct = o.getInteger("mitica_chance");
    if (o.getBoolean("lendaria_garantida") !== null) rar.guaranteeLegendary = o.getBoolean("lendaria_garantida");
    if (Object.keys(rar).length) patch.rarity = rar;
    const changed = Object.keys(patch).length > 0;
    const r = changed ? repo.weekly.setConfig(patch) : { ok: true as const, config: repo.weekly.config() };
    if (!r.ok) return i.reply(notice(r.error));
    if (changed) audit("loja-semanal", null, r.config);
    const c = r.config;
    const pub = repo.premium.catalog("").filter((x) => x.onSale).length;
    return i.reply(notice(`## ${e("loja")} Loja semanal\n**Vitrine:** ${c.enabled ? "ligada para todos" : "desligada (só o dev vê e testa)"}\n**Ofertas por conta:** ${c.slots}\n**Giro:** ${weeklyScheduleLabel(c.rotation)}\n**Desconto:** ${c.discount.enabled ? `${c.discount.minPct}–${c.discount.maxPct}%` : "desligado"}\n**Raridade:** ${c.rarity.guaranteeLegendary ? "1 Lendária garantida" : "sem Lendária garantida"} · Mítica com ${c.rarity.mythicChancePct}% de chance\n**Visuais publicados:** ${pub}${pub < c.slots ? ` (menos que ${c.slots}: cada conta vê só os que houver)` : ""}\n-# Mudanças no horário valem a partir do próximo giro; o reset manual fica no portal (conta de dev).`, OK));
  }
  if (sub === "loja-fonte") {
    const id = i.options.getString("fonte", true) as ShardSourceId;
    const on = i.options.getBoolean("ativa", true);
    repo.premium.setSource(id, on);
    audit("loja-fonte", null, { id, on });
    return i.reply(notice(`${e("moeda-premium")} Fonte **${SHARD_SOURCES.find((s) => s.id === id)!.name}** ${on ? "ativa" : "desligada"} no portal e no bot.`, OK));
  }
  if (sub === "loja-bonus") {
    const on = i.options.getBoolean("ligado", true);
    const pct = i.options.getInteger("porcentagem") ?? undefined;
    const c = repo.premium.setFirstPurchase(on, pct);
    audit("loja-bonus", null, c.firstPurchase);
    return i.reply(notice(`${e("moeda-premium")} Bônus de primeira compra: ${c.firstPurchase.enabled ? `**+${c.firstPurchase.percent}%** da quantidade-base` : "desligado"}${on && !c.firstPurchase.enabled ? " (defina uma porcentagem maior que zero)" : ""}.`, OK));
  }
  return null;
}
