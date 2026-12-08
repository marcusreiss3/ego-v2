// Bot do EGO (docs/PLANO.md seções 2 e 14, fase 8): ficha, perfil, atributos, giro, linhagens, mochila,
// missões, ranking, admin e anúncios. Tudo em Components V2 com os ícones do Codex como emojis do app.
// Usa o mesmo banco da Activity (data/ego.db ou ACTIVITY_DB).

import { fileURLToPath } from "node:url";
import {
  AREAS,
  AREA_LABEL,
  GEAR_SLOTS,
  ITEM_RARITIES,
  MATERIAL_LABEL,
  SLOTS,
  getLineage,
  itemName,
  rollItem,
  type AttrKey,
  type GearSlot,
  type ItemRarity,
  type MaterialId,
} from "@ego/content";
import { openDb, type Repo } from "@ego/db";
import {
  ApplicationCommandOptionType,
  ButtonBuilder,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type StringSelectMenuInteraction,
} from "discord.js";
import {
  announceDrop,
  attributes,
  backpack,
  gacha,
  gachaResult,
  id,
  itemDetail,
  lineages,
  missions,
  profile,
  ranking,
  spinning,
  type RankKind,
  type Who,
} from "./screens";
import { FICHA_CFG, setupFicha } from "./ficha";
import { isStaff } from "./staff";
import { BAD, BRAND, OK, RARITY_COLOR, ButtonStyle, card, e, edit, emo, emojiUrl, loadEmojis, notice, row, section, text, view } from "./ui";

const TOKEN = process.env.DISCORD_TOKEN;
if (!TOKEN) throw new Error("Falta DISCORD_TOKEN no .env");
const DB_FILE = process.env.ACTIVITY_DB ?? fileURLToPath(new URL("../../../data/ego.db", import.meta.url));
const repo: Repo = openDb(DB_FILE);

// ---------- comandos ----------

const userOpt = (required = false) => ({ name: "usuario", description: "Jogador", type: ApplicationCommandOptionType.User, required }) as const;

const COMMANDS: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  { name: "ficha", description: "Cria sua ficha (no canal de fichas) ou continua de onde parou" },
  { name: "perfil", description: "Perfil de um jogador", options: [userOpt()] },
  { name: "atributos", description: "Distribui seus pontos de atributo" },
  { name: "giro", description: "Gira uma linhagem nova" },
  { name: "linhagens", description: "Sua coleção de linhagens e os espaços" },
  { name: "mochila", description: "Equipamento: equipar, aprimorar, reforjar e desmontar" },
  { name: "missoes", description: "Missões do dia e check-in" },
  {
    name: "ranking",
    description: "Ranking do servidor",
    options: [{ name: "tipo", description: "O que contar", type: ApplicationCommandOptionType.String, choices: [{ name: "Nível", value: "nivel" }, { name: "Vitórias", value: "vitorias" }, { name: "Gols", value: "gols" }] }],
  },
  {
    name: "resetar",
    description: "[Testes] Apaga sua ficha (ou a de alguém) e zera os giros para começar do zero",
    options: [userOpt(), { name: "manter_giros", description: "Não zera os giros iniciais de linhagem", type: ApplicationCommandOptionType.Boolean }],
  },
  { name: "jogar", description: "Abre a Activity do EGO" },
  { name: "site", description: "Link pessoal para o portal (árvore, montagem, mochila)" },
  {
    name: "admin",
    description: "Ferramentas da staff",
    options: [
      {
        name: "dar",
        description: "Dá moedas, XP, material ou um item",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          userOpt(true),
          { name: "moedas", description: "Moedas", type: ApplicationCommandOptionType.Integer },
          { name: "xp", description: "XP", type: ApplicationCommandOptionType.Integer },
          { name: "material", description: "Material", type: ApplicationCommandOptionType.String, choices: (Object.keys(MATERIAL_LABEL) as MaterialId[]).map((m) => ({ name: MATERIAL_LABEL[m], value: m })) },
          { name: "quantidade", description: "Quantidade do material", type: ApplicationCommandOptionType.Integer },
          { name: "item", description: "Espaço do item", type: ApplicationCommandOptionType.String, choices: GEAR_SLOTS.map((s) => ({ name: SLOTS[s].name, value: s })) },
          { name: "raridade", description: "Raridade do item", type: ApplicationCommandOptionType.String, choices: ITEM_RARITIES.map((r) => ({ name: r, value: r })) },
        ],
      },
      {
        name: "area",
        description: "Muda a área do jogador (libera dificuldades e treinos)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [userOpt(true), { name: "area", description: "Área", type: ApplicationCommandOptionType.String, required: true, choices: AREAS.map((a) => ({ name: AREA_LABEL[a], value: a })) }],
      },
      {
        name: "anuncios",
        description: "Canal onde o bot anuncia drops raros",
        type: ApplicationCommandOptionType.Subcommand,
        options: [{ name: "canal", description: "Canal de texto", type: ApplicationCommandOptionType.Channel, required: true }],
      },
      {
        name: "resetar",
        description: "Apaga a ficha de um jogador (ficha de jogo, criação em andamento e fichas enviadas)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [userOpt(true), { name: "giros", description: "Também zera os giros iniciais de linhagem da ficha", type: ApplicationCommandOptionType.Boolean }],
      },
    ],
  },
];

// ---------- cliente ----------

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const ficha = setupFicha(repo, client);

client.once(Events.ClientReady, async (c) => {
  const n = await loadEmojis(c);
  // comandos de servidor (aparecem na hora); o comando global "launch" da Activity fica intocado
  for (const g of c.guilds.cache.values()) {
    await g.commands.set(COMMANDS);
    console.log(`comandos registrados em ${g.name}`);
  }
  console.log(`bot on como ${c.user.tag} · ${n} emojis · banco ${DB_FILE} · fichas em #${FICHA_CFG.channel}`);
  startAnnouncements();
  await ficha.cleanupThreads().catch((err) => console.error("limpeza de chats de ficha:", err));
});

client.on(Events.GuildCreate, async (g) => {
  await g.commands.set(COMMANDS);
});

const whoOf = (u: { id: string; displayName?: string; username: string; displayAvatarURL: (o?: { size?: number; extension?: "png" }) => string }): Who => ({ id: u.id, name: u.displayName ?? u.username, avatar: u.displayAvatarURL({ size: 128, extension: "png" }) });

function needChar(i: ChatInputCommandInteraction | ButtonInteraction | StringSelectMenuInteraction, uid = i.user.id) {
  const c = repo.getCharacter(uid);
  if (!c) void i.reply(notice(`${e("check-in")} ${uid === i.user.id ? `Você ainda não tem ficha. Use **/ficha** em <#${FICHA_CFG.channel}>.` : "Esse jogador ainda não tem ficha."}`, BRAND));
  return c;
}

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (i.isChatInputCommand()) return await onCommand(i);
    if (i.isButton() || i.isStringSelectMenu()) return await onComponent(i);
    if (i.isModalSubmit()) {
      if (i.customId.startsWith("fcm|")) return await ficha.onModal(i);
      if (i.customId.startsWith("frm|")) return await ficha.onReviewModal(i);
    }
  } catch (err) {
    console.error(err);
    const msg = notice(`Deu erro: ${String((err as Error)?.message ?? err).slice(0, 200)}`);
    if (i.isRepliable()) {
      if (i.replied || i.deferred) await i.followUp(msg).catch(() => {});
      else await i.reply(msg).catch(() => {});
    }
  }
});

async function onCommand(i: ChatInputCommandInteraction) {
  const uid = i.user.id;
  switch (i.commandName) {
    case "ficha": {
      const c = repo.getCharacter(uid);
      if (c) return i.reply(view(card(RARITY_COLOR[getLineage(c.lineages[0])?.rarity ?? "comum"], profile(repo, whoOf(i.user), true)), { ephemeral: true }));
      return ficha.onCommand(i);
    }
    case "perfil": {
      const u = i.options.getUser("usuario") ?? i.user;
      const c = needChar(i, u.id);
      if (!c) return;
      return i.reply(view(card(RARITY_COLOR[getLineage(c.lineages[0])?.rarity ?? "comum"], profile(repo, whoOf(u), u.id === uid))));
    }
    case "atributos": {
      const c = needChar(i);
      if (!c) return;
      return i.reply(view(card(BRAND, attributes(c, 1)), { ephemeral: true }));
    }
    case "giro": {
      const c = needChar(i);
      if (!c) return;
      return i.reply(view(card(RARITY_COLOR.lendaria, gacha(c))));
    }
    case "linhagens": {
      const c = needChar(i);
      if (!c) return;
      return i.reply(view(card(BRAND, lineages(c, null)), { ephemeral: true }));
    }
    case "mochila": {
      const c = needChar(i);
      if (!c) return;
      return i.reply(view(card(BRAND, backpack(repo, c)), { ephemeral: true }));
    }
    case "missoes": {
      const c = needChar(i);
      if (!c) return;
      return i.reply(view(card(OK, missions(c)), { ephemeral: true }));
    }
    case "ranking": {
      const kind = (i.options.getString("tipo") ?? "nivel") as RankKind;
      return i.reply(view(card(RARITY_COLOR.lendaria, ranking(repo, kind, uid))));
    }
    case "jogar":
      return i.launchActivity();
    case "site": {
      if (!needChar(i)) return;
      const base = repo.getSetting("public_url") ?? "http://localhost:5173";
      const link = `${base}/site/entrar?t=${repo.createLoginToken(uid)}`;
      const linkBtn = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel("Abrir o portal");
      const em = emo("bola");
      if (em) linkBtn.setEmoji(em);
      const warn = base.includes("localhost") ? "\n-# Endereço público ainda desconhecido (só abre neste PC). Abra a Activity uma vez pelo Discord e peça o link de novo." : "";
      const md = `## ${e("check-in")} Portal do EGO\nÁrvore de habilidades, montagem, atributos, linhagens e mochila.\n-# Link só seu, vale 10 minutos e uma vez. Não compartilhe.${warn}`;
      return i.reply(view(card(BRAND, [section(md, emojiUrl("check-in")), row(linkBtn)]), { ephemeral: true }));
    }
    case "resetar": {
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
      const u = i.options.getUser("usuario") ?? i.user;
      return doReset(i, u, !i.options.getBoolean("manter_giros"));
    }
    case "admin":
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
      return onAdmin(i);
  }
}

async function doReset(i: ChatInputCommandInteraction, u: { id: string; username: string }, rolls: boolean) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const r = await ficha.reset(u.id, { rolls });
  const who = u.id === i.user.id ? "Sua ficha" : `Ficha de **${u.username}**`;
  const what = [r.hadChar ? "ficha de jogo" : "", r.thread ? "criação em andamento" : "", r.reviews ? `${r.reviews} ficha(s) enviada(s)` : ""].filter(Boolean).join(", ");
  const md = `${e("check-in")} ${who} foi resetada.\n-# Apagado: ${what || "nada para apagar"}${rolls ? " · giros iniciais zerados" : " · giros mantidos"}. Use **/ficha** em <#${FICHA_CFG.channel}> para recomeçar.`;
  // usado dentro do próprio chat de ficha, o canal some junto: não há onde responder
  await i.editReply(edit(card(OK, [text(md)]))).catch(() => {});
}

async function onAdmin(i: ChatInputCommandInteraction) {
  const sub = i.options.getSubcommand();
  if (sub === "anuncios") {
    const ch = i.options.getChannel("canal", true);
    repo.setSetting("announce_channel", ch.id);
    repo.setSetting("announce_last", String(repo.lastDropId()));
    return i.reply(notice(`${e("check-in")} Drops raros (épico e lendário) e giros lendários/míticos serão anunciados em <#${ch.id}>.`, OK));
  }
  const u = i.options.getUser("usuario", true);
  if (sub === "resetar") return doReset(i, u, i.options.getBoolean("giros") ?? false);
  const c = repo.getCharacter(u.id);
  if (!c) return i.reply(notice("Esse jogador não tem ficha."));
  if (sub === "area") {
    const area = i.options.getString("area", true) as (typeof AREAS)[number];
    repo.setArea(u.id, area);
    return i.reply(notice(`${e("trofeu-regional")} **${u.username}** agora está em **${AREA_LABEL[area]}**.`, OK));
  }
  if (sub === "dar") {
    const coins = i.options.getInteger("moedas") ?? 0;
    const xp = i.options.getInteger("xp") ?? 0;
    const mat = i.options.getString("material") as MaterialId | null;
    const qty = i.options.getInteger("quantidade") ?? 1;
    const slot = i.options.getString("item") as GearSlot | null;
    const rarity = (i.options.getString("raridade") ?? "comum") as ItemRarity;
    const item = slot ? rollItem(Math.random, slot, rarity) : null;
    repo.grant(u.id, { coins, materials: mat ? { [mat]: qty } : {}, items: item ? [item] : [] }, `admin ${i.user.username}`);
    if (xp) repo.grantXp(u.id, xp);
    const got = [coins ? `${e("moeda-jogo")} ${coins}` : "", xp ? `${e("xp")} ${xp} XP` : "", mat ? `${qty}× ${MATERIAL_LABEL[mat]}` : "", item ? itemName(item) : ""].filter(Boolean).join(" · ");
    return i.reply(notice(`Dado para **${u.username}**: ${got || "nada"}`, OK));
  }
}

// ---------- botões e menus ----------

async function onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
  const [cmd, owner, action, ...args] = i.customId.split("|");
  if (cmd === "fc") return ficha.onComponent(i);
  if (cmd === "fr") return i.isButton() ? ficha.onReviewButton(i) : undefined;
  if (owner && owner !== i.user.id && cmd !== "ranking") return i.reply(notice("Esse painel é de outra pessoa. Use o comando você mesmo."));
  const uid = i.user.id;

  const c = repo.getCharacter(uid);
  if (!c && cmd !== "ranking") return i.reply(notice(`Você ainda não tem ficha. Use **/ficha** em <#${FICHA_CFG.channel}>.`, BRAND));

  switch (cmd) {
    case "perfil":
      return i.reply(view(card(RARITY_COLOR[getLineage(c!.lineages[0])?.rarity ?? "comum"], profile(repo, whoOf(i.user), true)), { ephemeral: true }));

    case "attr": {
      const amount = Number(action === "ver" ? args[0] : action === "add" ? args[1] : action === "auto" ? args[1] : args[0]) || 1;
      let msg = "";
      if (action === "add") {
        const r = repo.spendPoints(uid, args[0] as AttrKey, amount);
        msg = r.ok ? `+${amount} em ${args[0]}` : r.error;
      } else if (action === "auto") {
        repo.setAutoAttrs(uid, args[0] === "1");
        msg = args[0] === "1" ? "Automático ligado: os pontos foram distribuídos" : "Automático desligado";
      } else if (action === "reset") {
        const r = repo.resetAttrs(uid);
        msg = r.ok ? "Pontos devolvidos" : r.error;
      }
      const fresh = repo.getCharacter(uid)!;
      const panel = card(BRAND, attributes(fresh, amount, msg));
      return reply(i, panel);
    }

    case "giro": {
      if (action === "girar") {
        const n = args[0] === "10" ? 10 : 1;
        const r = repo.spin(uid, n);
        if (!r.ok) return i.reply(notice(`${e("moeda-jogo")} ${r.error}`));
        await i.update(edit(card(RARITY_COLOR.lendaria, spinning(n === 10 ? "Giro 10×" : "Giro"))));
        await new Promise((ok) => setTimeout(ok, 1500));
        const best = r.results.map((x) => x.rarity).sort((a, b) => ["comum", "rara", "epica", "lendaria", "mitica"].indexOf(b) - ["comum", "rara", "epica", "lendaria", "mitica"].indexOf(a))[0];
        return i.editReply(edit(card(RARITY_COLOR[best], gachaResult(r.character, r.results))));
      }
      return i.reply(view(card(RARITY_COLOR.lendaria, gacha(c!)), { ephemeral: true }));
    }

    case "lin": {
      let picked: string | null = null;
      let msg = "";
      if (action === "pick" && i.isStringSelectMenu()) picked = i.values[0];
      if (action === "set") {
        const r = repo.setLineage(uid, Number(args[0]), args[1]);
        picked = args[1];
        msg = r.ok ? `${getLineage(args[1])?.name} no ${args[0] === "0" ? "espaço principal" : `espaço ${Number(args[0]) + 1}`}` : r.error;
      }
      if (action === "tirar") {
        const slot = c!.lineages.indexOf(args[0]);
        const r = repo.setLineage(uid, slot, null);
        picked = args[0];
        msg = r.ok ? "Linhagem tirada do espaço" : r.error;
      }
      const panel = card(BRAND, lineages(repo.getCharacter(uid)!, picked, msg));
      return reply(i, panel);
    }

    case "mochila": {
      if (action === "ver") {
        return reply(i, card(BRAND, backpack(repo, repo.getCharacter(uid)!)));
      }
      const itemId = action === "item" && i.isStringSelectMenu() ? i.values[0] : action === "tirar" ? args[1] : args[0];
      let msg = "";
      let confirm = false;
      if (action === "equipar") {
        const r = repo.equip(uid, itemId);
        msg = r.ok ? "Equipado" : r.error;
      } else if (action === "tirar") {
        repo.unequip(uid, args[0] as GearSlot);
        msg = "Desequipado";
      } else if (action === "up") {
        const r = repo.upgrade(uid, itemId);
        msg = r.ok ? (r.success ? `${e("xp")} Sucesso! Agora +${r.item!.plus}` : `Falhou (${Math.round((r.chance ?? 0) * 100)}%). A garantia subiu.`) : r.error;
      } else if (action === "reforjar") {
        const r = repo.reforge(uid, itemId, Number(args[1]));
        msg = r.ok ? "Efeito reforjado" : r.error;
      } else if (action === "desmontar") {
        if (args[1] !== "1") confirm = true;
        else {
          const r = repo.dismantle(uid, itemId);
          const fresh = repo.getCharacter(uid)!;
          return i.update(edit(card(BRAND, backpack(repo, fresh, r.ok ? "Item desmontado: materiais na mochila" : r.error))));
        }
      }
      const fresh = repo.getCharacter(uid)!;
      const it = repo.items(uid).find((x) => x.id === itemId);
      if (!it) return i.update(edit(card(BRAND, backpack(repo, fresh, "Item não encontrado"))));
      return i.update(edit(card(RARITY_COLOR[it.rarity], itemDetail(repo, fresh, it, msg, confirm))));
    }

    case "missoes": {
      let msg = "";
      if (action === "checkin") {
        const r = repo.checkin(uid);
        msg = r.ok ? "Check-in feito!" : r.error;
      } else if (action === "resgatar") {
        const r = repo.claimMission(uid, args[0]);
        msg = r.ok ? "Recompensa resgatada!" : r.error;
      }
      return reply(i, card(OK, missions(repo.getCharacter(uid)!, msg)));
    }

    case "ranking":
      return i.update(edit(card(RARITY_COLOR.lendaria, ranking(repo, args[0] as RankKind, uid))));
  }
}

/** Painel privado: atualiza no lugar; vindo de mensagem pública, abre um painel só para quem clicou. */
function reply(i: ButtonInteraction | StringSelectMenuInteraction, panel: ReturnType<typeof card>) {
  return i.message.flags.has(MessageFlags.Ephemeral) ? i.update(edit(panel)) : i.reply(view(panel, { ephemeral: true }));
}

// ---------- anúncios de drop raro ----------

function startAnnouncements() {
  const tick = async () => {
    const channelId = repo.getSetting("announce_channel");
    if (!channelId) return;
    const last = Number(repo.getSetting("announce_last") ?? repo.lastDropId());
    const rows = repo.dropsSince(last);
    if (!rows.length) return;
    repo.setSetting("announce_last", String(rows[rows.length - 1].id));
    const ch = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || !ch.isSendable()) return;
    for (const r of rows) {
      const data = JSON.parse(r.data) as { items?: { slot: GearSlot; rarity: ItemRarity; plus: number }[]; lineages?: { id: string; rarity: string }[] };
      const items = (data.items ?? []).filter((x) => x.rarity === "epica" || x.rarity === "lendaria");
      const lins = (data.lineages ?? []).filter((x) => x.rarity === "lendaria" || x.rarity === "mitica");
      if (!items.length && !lins.length) continue;
      const name = repo.getCharacter(r.discordId)?.name ?? "Alguém";
      const lines = [
        ...items.map((x) => `${e(x.slot === "luvas" ? "luvas-goleiro" : x.slot)} ${itemName({ slot: x.slot, rarity: x.rarity, plus: x.plus ?? 0 })}`),
        ...lins.map((x) => `${e(`raridade-${x.rarity}`)} Linhagem **${getLineage(x.id)?.name ?? x.id}** no giro`),
      ];
      const top = lins.some((x) => x.rarity === "mitica") ? "mitica" : lins.length || items.some((x) => x.rarity === "lendaria") ? "lendaria" : "epica";
      await ch.send({ ...edit(card(RARITY_COLOR[top], announceDrop(name, lines, top))), allowedMentions: { parse: [] } }).catch((err) => console.error("anúncio:", err));
    }
  };
  setInterval(() => void tick().catch((err) => console.error(err)), 15_000);
}

void BAD;
await client.login(TOKEN);
