// /loja-premium: o mesmo catálogo e saldo de Ego Shards da aba Shards do portal. A compra chama repo.premium.buy
// (desconta e entrega na mesma transação), então site e bot mostram a mesma coisa e nada duplica.
// Também ficam aqui os subcomandos da staff que configuram a loja (/admin loja-*): preços, pacotes, fontes, bônus.

import {
  COSMETICS,
  COSMETIC_KINDS,
  FLOW_ROLL10_COST,
  FLOW_ROLL_COST,
  MAX_TRAIT_SLOTS,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PREMIUM_LIMITS,
  SHARD_FAQ,
  SHARD_SOURCES,
  TRAIT_SLOT_COST,
  brl,
  getCosmetic,
  packTotal,
  type CosmeticKind,
  type PremiumConfig,
  type ShardSourceId,
} from "@ego/content";
import type { CatalogEntry, Repo } from "@ego/db";
import {
  ApplicationCommandOptionType,
  ButtonBuilder,
  type APIApplicationCommandSubcommandOption,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type StringSelectMenuInteraction,
} from "discord.js";
import { publicBase } from "./guides";
import { BAD, ButtonStyle, OK, btn, card, e, edit, emo, emojiUrl, notice, num, row, section, select, sep, text, view, type Part } from "./ui";

/** Roxo da moeda de apoio (o mesmo do portal). */
export const PREMIUM_COLOR = 0x8b5cf6;

const pid = (owner: string, action: string, ...args: (string | number)[]) => ["lp", owner, action, ...args].join("|");
const kindOf = (k: CosmeticKind) => COSMETIC_KINDS.find((x) => x.id === k)!;
const shard = () => e("moeda-premium") || "💎";

function statusOf(x: CatalogEntry): string {
  if (x.owned) return x.equipped ? "✅ equipado" : "na coleção";
  if (!x.def.live) return "em produção";
  if (!x.onSale || !x.price) return "preço a definir";
  return `${shard()} **${num(x.price)}**`;
}

/** Link pessoal para a aba Shards do portal (login de uso único), ou null sem endereço público. */
function siteButton(repo: Repo, uid: string): ButtonBuilder | null {
  const base = publicBase(repo);
  if (!base) return null;
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`${base}/site/entrar?t=${repo.createLoginToken(uid)}&aba=shards`).setLabel("Abrir no portal");
  const em = emo("moeda-premium");
  if (em) b.setEmoji(em);
  return b;
}

// ---------- telas ----------

export function home(repo: Repo, uid: string, msg = ""): Part[] {
  const v = repo.premium.view(uid, 5);
  const parts: Part[] = [
    section(
      `## ${shard()} Loja Premium\nSaldo: **${num(v.balance)} Ego Shards**\n-# Moeda de apoio da sua conta: a mesma do portal, não expira e não se transfere. Tudo aqui é visual — nada muda em campo.`,
      emojiUrl("moeda-premium"),
    ),
  ];
  if (msg) parts.push(text(msg));
  parts.push(sep());
  parts.push(
    text(
      `### Gastar agora\n${e("giro")} **Espaço de traço** · ${shard()} ${num(TRAIT_SLOT_COST)} (até ${MAX_TRAIT_SLOTS}) · **Giro de Flow** · ${shard()} ${num(FLOW_ROLL_COST)} (10× ${num(FLOW_ROLL10_COST)})\n-# Ficam na aba Traços & Flow do portal, com as chances de cada raridade antes do giro.`,
    ),
  );
  parts.push(sep());
  const lines = COSMETIC_KINDS.map((k) => {
    const items = v.catalog.filter((x) => x.def.kind === k.id);
    if (!items.length) return "";
    return `**${k.label}** · ${items.filter((x) => x.owned).length}/${items.length}\n${items.map((x) => `▸ ${x.def.name} — ${statusOf(x)}`).join("\n")}`;
  }).filter(Boolean);
  parts.push(text(`### Catálogo\n${lines.join("\n")}`));
  parts.push(
    row(
      select(
        pid(uid, "item"),
        "Ver um visual (prévia, destino, comprar)",
        v.catalog.map((x) => ({ label: x.def.name, value: x.def.id, description: `${kindOf(x.def.kind).label} · ${x.owned ? (x.equipped ? "equipado" : "na coleção") : !x.def.live ? "em produção" : x.onSale && x.price ? `${x.price} Ego Shards` : "preço a definir"}`, icon: "loja" })),
      ),
    ),
  );
  const buttons = [btn(pid(uid, "fontes"), "Como conseguir e pacotes", { icon: "moeda-premium" }), btn(pid(uid, "faq"), "Perguntas", { icon: "missao" })];
  const site = siteButton(repo, uid);
  if (site) buttons.push(site);
  parts.push(row(...buttons));
  if (v.history.length) parts.push(text(`-# Últimas movimentações: ${v.history.slice(0, 3).map((h) => `${h.delta > 0 ? "+" : ""}${num(h.delta)} ${h.reason}`).join(" · ")}`));
  return parts;
}

export function detail(repo: Repo, uid: string, id: string, msg = "", confirm = false): Part[] {
  const v = repo.premium.view(uid, 0);
  const x = v.catalog.find((c) => c.def.id === id);
  if (!x) return home(repo, uid, "Visual não encontrado.");
  const k = kindOf(x.def.kind);
  const [c1, c2] = x.def.preview.colors;
  const parts: Part[] = [
    text(`-# Loja Premium · ${k.label}\n## ${x.def.name}\n${x.def.desc}\n-# Cores: \`${c1}\` → \`${c2}\``),
    text(`**Destino:** ${k.dest}\n**Situação:** ${statusOf(x)}\n**Seu saldo:** ${num(v.balance)} Ego Shards`),
  ];
  if (x.def.odds) parts.push(text(`**Chances:** ${x.def.odds.map((o) => `${o.label} ${(o.chance * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`).join(" · ")}`));
  if (msg) parts.push(text(msg));
  parts.push(sep());
  const buttons: ButtonBuilder[] = [];
  if (confirm && x.price) {
    const after = v.balance - x.price;
    parts.push(text(`### Confirmar compra?\n${shard()} **${num(x.price)}** sai do saldo (fica **${num(after)}**) e **${x.def.name}** entra na sua coleção${v.equipped[x.def.kind] ? "" : " já equipado"}. A compra não tem volta.`));
    buttons.push(btn(pid(uid, "comprar", id), `Comprar por ${num(x.price)}`, { style: ButtonStyle.Success, icon: "moeda-premium", disabled: after < 0 }), btn(pid(uid, "item", id), "Cancelar"));
  } else if (x.owned) {
    buttons.push(x.equipped ? btn(pid(uid, "tirar", x.def.kind, id), "Tirar") : btn(pid(uid, "equipar", id), "Equipar", { style: ButtonStyle.Primary }));
  } else if (x.onSale && x.price) {
    buttons.push(btn(pid(uid, "confirmar", id), v.balance < x.price ? `Faltam ${num(x.price - v.balance)} Shards` : "Comprar", { style: ButtonStyle.Primary, icon: "moeda-premium", disabled: v.balance < x.price }));
  }
  buttons.push(btn(pid(uid, "ver"), "Voltar ao catálogo"));
  parts.push(row(...buttons));
  return parts;
}

export function sources(repo: Repo, uid: string): Part[] {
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
    : "Quantidades, bônus e preços ainda em definição.";
  const pay = v.payments.enabled
    ? `-# Pagamento por ${v.payments.methods.map((m) => PAYMENT_METHOD_LABEL[m]).join(" ou ")} (Mercado Pago) no portal. O saldo entra só depois da confirmação.`
    : "-# A compra de saldo com dinheiro real ainda não está disponível. Quando abrir: PIX ou cartão (Mercado Pago), com crédito só depois da confirmação do pagamento.";
  const orders = v.orders.length ? `\n### Seus pedidos\n${v.orders.slice(0, 5).map((o) => `▸ ${o.packName} · ${brl(o.amountCents)} — **${ORDER_STATUS_LABEL[o.status]}**`).join("\n")}` : "";
  return [
    text(`-# Loja Premium\n## Como conseguir Ego Shards\n${active.join("\n")}${later.length ? `\n-# Em definição: ${later.join(", ")}.` : ""}`),
    sep(),
    text(`### Pacotes de apoio${fp.enabled && !fp.used ? ` · 1ª compra +${fp.percent}%` : ""}\n${packs}\n${pay}${orders}`),
    row(btn(pid(uid, "ver"), "Voltar ao catálogo")),
  ];
}

export function faq(uid: string): Part[] {
  return [text(`-# Loja Premium\n## Perguntas frequentes\n${SHARD_FAQ.map((f) => `**${f.q}**\n${f.a}`).join("\n\n")}`), row(btn(pid(uid, "ver"), "Voltar ao catálogo"))];
}

// ---------- comando e botões ----------

export const PREMIUM_COMMAND = { name: "loja-premium", description: "Ego Shards: saldo, visuais, como conseguir e pacotes de apoio" } as const;

export function setupPremium(repo: Repo) {
  return {
    onCommand(i: ChatInputCommandInteraction) {
      return i.reply(view(card(PREMIUM_COLOR, home(repo, i.user.id)), { ephemeral: true }));
    },

    async onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
      const [, owner, action, ...args] = i.customId.split("|");
      if (owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/loja-premium** você mesmo."));
      const uid = owner;
      let parts: Part[];
      let color = PREMIUM_COLOR;
      switch (action) {
        case "item": {
          const id = i.isStringSelectMenu() ? i.values[0] : args[0];
          parts = detail(repo, uid, id);
          break;
        }
        case "confirmar":
          parts = detail(repo, uid, args[0], "", true);
          break;
        case "comprar": {
          const r = repo.premium.buy(uid, args[0]);
          if (r.ok) color = OK;
          else color = BAD;
          parts = detail(repo, uid, args[0], r.ok ? `### ✅ Comprado!\n**${r.item.name}** está na sua coleção${r.equipped ? " e já equipado" : ""}. Saldo: **${num(r.balance)}** Ego Shards.` : `**Não deu:** ${r.error}`);
          break;
        }
        case "equipar": {
          const r = repo.premium.equip(uid, args[0]);
          parts = detail(repo, uid, args[0], r.ok ? "Visual equipado." : `**Não deu:** ${r.error}`);
          break;
        }
        case "tirar": {
          const r = repo.premium.unequip(uid, args[0] as CosmeticKind);
          parts = detail(repo, uid, args[1], r.ok ? "Visual tirado." : `**Não deu:** ${r.error}`);
          break;
        }
        case "fontes":
          parts = sources(repo, uid);
          break;
        case "faq":
          parts = faq(uid);
          break;
        default:
          parts = home(repo, uid);
      }
      return i.update(edit(card(color, parts)));
    },
  };
}

// ---------- staff: configuração da loja ----------

const itemChoices = COSMETICS.map((c) => ({ name: `${c.name} (${kindOf(c.kind).label}${c.live ? "" : ", em produção"})`.slice(0, 100), value: c.id }));

export const PREMIUM_ADMIN_SUBCOMMANDS: APIApplicationCommandSubcommandOption[] = [
  {
    name: "loja-item",
    description: "Loja Premium: preço e venda de um visual (sem opções: mostra a configuração)",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "item", description: "Visual", type: ApplicationCommandOptionType.String, choices: itemChoices },
      { name: "preco", description: `Preço em Ego Shards (0 = a definir; até ${PREMIUM_LIMITS.itemPrice})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.itemPrice },
      { name: "a_venda", description: "Pôr à venda (precisa de preço e visual pronto)", type: ApplicationCommandOptionType.Boolean },
    ],
  },
  {
    name: "loja-pacote",
    description: "Loja Premium: cria, altera ou remove um pacote de apoio",
    type: ApplicationCommandOptionType.Subcommand,
    options: [
      { name: "id", description: "Id curto (ex.: inicial, medio)", type: ApplicationCommandOptionType.String, required: true, max_length: 30 },
      { name: "nome", description: "Nome mostrado", type: ApplicationCommandOptionType.String, max_length: 40 },
      { name: "base", description: "Quantidade-base de Ego Shards", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packShards },
      { name: "bonus", description: "Bônus de Ego Shards", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packShards },
      { name: "preco_centavos", description: "Preço em centavos de real (ex.: 1990 = R$ 19,90)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: PREMIUM_LIMITS.packPriceCents },
      { name: "ligado", description: "Mostrar o pacote", type: ApplicationCommandOptionType.Boolean },
      { name: "remover", description: "Apaga o pacote", type: ApplicationCommandOptionType.Boolean },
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
    return `▸ \`${d.id}\` ${d.name} — ${it?.price ? `${num(it.price)}` : "preço a definir"}${it?.enabled ? " · **à venda**" : ""}${d.live ? "" : " · em produção"}`;
  }).join("\n");
  const packs = c.packs.length ? c.packs.map((p) => `▸ \`${p.id}\` ${p.name} — ${num(p.base)} + ${num(p.bonus)} · ${brl(p.priceCents)}${p.enabled ? " · **ligado**" : " · desligado"}`).join("\n") : "nenhum";
  const src = SHARD_SOURCES.map((s) => `${s.name}: ${(c.sources[s.id] ?? s.defaultOn) ? "ativa" : "desligada"}`).join(" · ");
  return `## ${e("moeda-premium")} Configuração da Loja Premium\n**Visuais**\n${items}\n**Pacotes**\n${packs}\n**1ª compra:** ${c.firstPurchase.enabled ? `+${c.firstPurchase.percent}%` : "desligado"}\n**Fontes:** ${src}\n**Compra de saldo (dinheiro real):** ${c.payments.enabled ? "ligada" : "desligada (integração de pagamento não está pronta)"}`.slice(0, 3900);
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
    return i.reply(notice(`${e("loja")} **${getCosmetic(id)!.name}**: ${it?.price ? `${num(it.price)} Ego Shards` : "preço a definir"} · ${it?.enabled ? "**à venda**" : "fora de venda"}.`, OK));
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
      ...(i.options.getBoolean("ligado") !== null ? { enabled: i.options.getBoolean("ligado")! } : {}),
    });
    if (!r.ok) return i.reply(notice(r.error));
    const p = r.config.packs.find((x) => x.id === id)!;
    audit("loja-pacote", null, p);
    return i.reply(notice(`${e("moeda-premium")} Pacote **${p.name}** (\`${p.id}\`): ${num(p.base)} + ${num(p.bonus)} = **${num(packTotal(p))}** Ego Shards · ${brl(p.priceCents)} · ${p.enabled ? "ligado" : "desligado"}.\n-# A compra com dinheiro real continua desligada até a integração de pagamento ficar pronta; o pacote aparece só como informação.`, OK));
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
