// Boost do servidor. O Discord não diz quantos boosts cada pessoa tem, então o bot junta três fontes numa conferência só:
//   1. a lista de membros: quem impulsiona agora (quem tirou o boost ou saiu do servidor perde o bônus mensal);
//   2. as mensagens "Fulano impulsionou o servidor": um boost cada, ou quantos o texto disser ("2" = dois de uma vez), lidas em ordem a partir da última já contada, então
//      o que aconteceu com o bot desligado também entra, e nada conta duas vezes;
//   3. o total de boosts do servidor: se ficou menor que a soma, alguém tirou só parte dos seus.
// Roda a cada 10 minutos e logo depois de qualquer sinal de boost. O bônus mensal só cai depois de uma conferência boa.
// As recompensas chegam por DM; entradas e saídas aparecem no log da staff. A tela de como funciona fica no canal de boost.

import { BOOST_RULES, FREE_ROLL_KINDS, FREE_ROLL_LABEL, boostRewardFor, conferirTotal, type BoostReward } from "@ego/content";
import { BOOST_TRANSFER_NOTICE, type BoostPayment, type BoostTransfer, type Repo } from "@ego/db";
import { ApplicationCommandOptionType, GuildSystemChannelFlags, MessageFlags, MessageType, SnowflakeUtil, type ChatInputCommandInteraction, type Client, type Guild, type GuildMember, type Message, type PartialGuildMember } from "discord.js";
import { faixaFixa } from "./art/telas";
import { ensureMessage } from "./fixa";
import { BRAND, OK, card, comArte, e, notice, sep, text, view } from "./ui";

const CHANNEL = process.env.BOOST_CHANNEL ?? "1511482325395832973";
/** Canal da staff que recebe quem começou, parou ou diminuiu ("" desliga). */
const LOG_CHANNEL = process.env.BOOST_LOG_CHANNEL ?? "1514623475346706603";
const BOOST_TYPES = new Set([MessageType.GuildBoost, MessageType.GuildBoostTier1, MessageType.GuildBoostTier2, MessageType.GuildBoostTier3]);
const ROLL_ICON = { linhagem: "giro", flow: "fluxo", traco: "ficha-traco" } as const;
/** Boost novo sem mensagem no canal de sistema depois disto conta 1. */
const FALLBACK_MS = 120_000;
/** Espera o Discord terminar de avisar (mensagem, cargo e total chegam separados). */
const SINAL_MS = 10_000;
const CONFERE_MS = 10 * 60_000;
/** Última mensagem do canal de sistema já contada. */
const CURSOR = "boost_cursor";
const DUVIDA = "boost_duvida";
/** Boosts numa mensagem: vários de uma vez viram uma mensagem só, com a quantidade no texto. */
const quantos = (texto: string) => (/^\d{1,2}$/.test(texto.trim()) ? Math.max(1, Number(texto)) : 1);

export const BOOST_ADMIN_SUBCOMMAND = {
  name: "boost",
  description: "Lista quem impulsiona, ou corrige os boosts de um jogador (subir paga o que falta)",
  type: ApplicationCommandOptionType.Subcommand,
  options: [
    { name: "usuario", description: "Jogador", type: ApplicationCommandOptionType.User },
    { name: "quantidade", description: "Boosts ativos agora (0 = parou)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 30 },
  ],
} as const;

export const BOOST_LINK_SUBCOMMAND = {
  name: "boost-passar",
  description: "Passa os boosts de uma conta para outra: o que já foi pago, os próximos e o bônus mensal",
  type: ApplicationCommandOptionType.Subcommand,
  options: [
    { name: "de", description: "Conta que impulsiona", type: ApplicationCommandOptionType.User, required: true },
    { name: "para", description: "Conta principal, que vai receber", type: ApplicationCommandOptionType.User, required: true },
    { name: "desfazer", description: "Desliga as duas contas (o que já passou fica)", type: ApplicationCommandOptionType.Boolean },
  ],
} as const;

const shards = (n: number) => `${e("moeda-premium")} **${n.toLocaleString("pt-BR")}** Ego Shards`;
export const rewardLines = (r: BoostReward) => [
  ...(r.shards ? [shards(r.shards)] : []),
  ...FREE_ROLL_KINDS.filter((k) => r.rolls[k]).map((k) => `${e(ROLL_ICON[k])} **${r.rolls[k]}** ${r.rolls[k] === 1 ? FREE_ROLL_LABEL[k].one : FREE_ROLL_LABEL[k].many}`),
];

// ---------- como funciona (canal de boost) ----------

export async function boostInfoMessage() {
  const r1 = boostRewardFor(1);
  const r2 = boostRewardFor(2);
  const draw = () =>
    faixaFixa("boost-info", {
      icone: "premium",
      rotulo: "EGO Project",
      titulo: "Recompensas de Boost",
      resumo: "Impulsione o servidor e receba Ego Shards e giros.",
      cenario: "bg-estadio",
      premios: [
        { icone: "moeda-premium", texto: `${r1.shards} Shards no 1º boost` },
        { icone: "ficha-traco", texto: "Giros no 2º boost" },
        { icone: "xp", texto: `${BOOST_RULES.monthlyPerBoost} por boost todo mês` },
      ],
    });
  const c = await comArte("boost-info", "Recompensas de Boost", draw, (art) => [
    art ?? text(`## ${e("premium")} Recompensas de Boost`),
    text(`### ${e("estado-embalado")} 1 boost\n${rewardLines(r1).join("\n")}`),
    sep(),
    text(`### ${e("estado-embalado")} 2 boosts\n${rewardLines(r2).map((l) => `+ ${l}`).join("\n")}\n-# Somando os dois: ${shards(r1.shards + r2.shards)}, 1 giro de traço e 2 giros de linhagem.`),
    sep(),
    text(`### ${e("estado-embalado")} A cada boost a mais\n+ ${shards(BOOST_RULES.extraShards)}`),
    sep(),
    text(
      `### ${e("relogio")} Todo mês\n${shards(BOOST_RULES.monthlyPerBoost)} **por boost ativo**, a cada 30 dias, enquanto você continuar impulsionando. Tirou um boost? O bônus diminui ou para junto.\n` +
        `-# Com 2 boosts, são ${shards(BOOST_RULES.monthlyPerBoost * 2)} por mês.`,
    ),
    sep(),
    text(
      `### ${e("check-in")} Como recebe\n` +
        "É automático: o bot reconhece o boost e manda tudo por **DM**, com o agradecimento.\n" +
        "Os Ego Shards caem na hora. Os giros grátis precisam da ficha aprovada: sem ela, ficam guardados até a aprovação.\n" +
        `${e(ROLL_ICON.linhagem)} Giros de linhagem: **/giro** · ${e(ROLL_ICON.traco)} Giros de traço: **/perfil**, botão Traços, ou no site\n` +
        "-# Cada boost paga uma vez por conta: tirar e dar de novo não paga outra vez. Com a DM fechada, a recompensa cai do mesmo jeito. Faltou algo? Fale com a staff.",
    ),
    sep(),
    text(`**Obrigado por impulsionar o EGO Project e ajudar o projeto a crescer!** ${e("bola")}`),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

// ---------- DM de agradecimento ----------

function thanksCard(p: BoostPayment) {
  const mensal = p.kind === "mensal";
  const title = mensal ? `${e("relogio")} Bônus mensal de boost` : `${e("premium")} Obrigado pelo boost!`;
  const intro = mensal
    ? `Mais um mês impulsionando o EGO Project com **${p.boosts}** ${p.boosts === 1 ? "boost" : "boosts"}. Obrigado por continuar com a gente!`
    : `Você impulsionou o **EGO Project** (${p.boosts} ${p.boosts === 1 ? "boost" : "boosts"} seus agora). Obrigado por ajudar o projeto a crescer!`;
  const outra = p.para !== p.discordId;
  const lines = rewardLines(p.reward);
  const rolls = FREE_ROLL_KINDS.some((k) => p.reward.rolls[k]);
  return card(OK, [
    text(`## ${title}\n${outra ? `A conta <@${p.discordId}>, ligada à sua, impulsiona o **EGO Project** com **${p.boosts}** ${p.boosts === 1 ? "boost" : "boosts"}. A recompensa caiu aqui. Obrigado!` : intro}`),
    ...(lines.length ? [sep(), text(`### ${e("presente")} Você recebeu\n${lines.join("\n")}`)] : []),
    ...(rolls
      ? [text(p.waiting ? "-# Os giros ficam guardados até a sua ficha ser aprovada: use **/ficha** no servidor." : `-# Giros de linhagem: **/giro** · giros de traço: **/perfil**, botão Traços, ou no site.`)]
      : []),
    text(`-# Enquanto continuar impulsionando, cai ${shards(BOOST_RULES.monthlyPerBoost)} por boost a cada 30 dias.`),
  ]);
}

function transferCard(t: BoostTransfer) {
  return card(OK, [
    text(`## ${e("presente")} Você recebeu recompensas de boost\nA staff passou para a sua conta as recompensas de um boost do **EGO Project**.`),
    sep(),
    text(`### ${e("presente")} Você recebeu\n${rewardLines(t.reward).join("\n")}`),
    text(t.waiting ? "-# Os giros ficam guardados até a sua ficha ser aprovada: use **/ficha** no servidor." : "-# Giros de linhagem: **/giro** · giros de traço: **/perfil**, botão Traços, ou no site."),
  ]);
}

async function dm(client: Client, p: BoostPayment) {
  if (!p.reward.shards && !FREE_ROLL_KINDS.some((k) => p.reward.rolls[k])) return;
  const u = await client.users.fetch(p.para).catch(() => null);
  await u?.send(view(thanksCard(p))).catch(() => console.warn(`boost: DM para ${p.para} não enviada (DM fechada?)`));
}

// ---------- detecção ----------

/** Todos os membros pela API REST: a lista completa pelo gateway só pode ser pedida uma vez a cada 30 s, e os cargos já pedem no início. */
export async function listar(g: Guild): Promise<Map<string, GuildMember>> {
  const todos = new Map<string, GuildMember>();
  for (let after: string | undefined; ; ) {
    const pagina = await g.members.list({ limit: 1000, after, cache: false });
    for (const [id, m] of pagina) todos.set(id, m);
    if (pagina.size < 1000) return todos;
    after = [...pagina.keys()].reduce((a, b) => (BigInt(a) > BigInt(b) ? a : b));
  }
}

export function setupBoost(repo: Repo, client: Client) {
  let guildId: string | null = null;
  let sinal: NodeJS.Timeout | null = null;
  let fila: Promise<unknown> = Promise.resolve();
  /** Diferença do total na conferência anterior: só age se ela continuar igual (o total do Discord pode atrasar). */
  let diferenca = 0;

  const counted = async (p: BoostPayment | null) => {
    if (!p) return;
    await dm(client, p);
    await avisar(`${e("premium")} <@${p.discordId}> está com **${p.boosts}** ${p.boosts === 1 ? "boost" : "boosts"}. Pago: ${rewardLines(p.reward).join(" · ") || "nada (já tinha recebido)"}${p.para !== p.discordId ? ` → <@${p.para}>` : ""}`);
  };

  async function avisar(msg: string) {
    if (!LOG_CHANNEL) return;
    const ch = await client.channels.fetch(LOG_CHANNEL).catch(() => null);
    if (!ch?.isSendable() || ch.isDMBased() || ch.guildId !== guildId) return;
    await ch.send({ components: [card(BRAND, [text(msg)])], flags: MessageFlags.IsComponentsV2, allowedMentions: { parse: [] } }).catch((err) => console.warn("boost: log da staff:", err?.message ?? err));
  }

  /** Avisa quem recebeu recompensas de outra conta. Limpa antes de enviar: nunca avisa duas vezes. */
  async function avisarTransferencia() {
    const salvo = repo.getSetting(BOOST_TRANSFER_NOTICE);
    if (!salvo) return;
    repo.setSetting(BOOST_TRANSFER_NOTICE, "");
    const t = JSON.parse(salvo) as BoostTransfer;
    await contarTransferencia(t);
  }

  async function contarTransferencia(t: BoostTransfer) {
    const ok = await client.users.fetch(t.to).then((u) => u.send(view(transferCard(t)))).then(() => true, () => false);
    await avisar(`${e("presente")} Recompensas de boost de <@${t.from}> passadas para <@${t.to}>: ${rewardLines(t.reward).join(" · ")}\n-# ${ok ? "Aviso enviado por DM." : "A DM não foi entregue (fechada?)."}`);
  }

  /** Lê as mensagens de boost que ainda não foram contadas. Na primeira vez, conta as de quem já impulsiona. */
  async function lerMensagens(g: Guild, desde: Map<string, number>) {
    const ch = g.systemChannel;
    if (!ch) return;
    const salvo = repo.getSetting(CURSOR);
    const inicio = Math.min(Date.now(), ...desde.values()) - 60_000;
    let cursor = salvo ?? SnowflakeUtil.generate({ timestamp: inicio }).toString();
    const iniciais = new Map<string, number>();
    ler: for (;;) {
      const lote = await ch.messages.fetch({ after: cursor, limit: 100, cache: false });
      for (const m of [...lote.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1))) {
        if (BOOST_TYPES.has(m.type)) {
          const t = desde.get(m.author.id);
          // acabou de chegar e a lista de membros ainda não mostra: fica para a próxima conferência
          if (t === undefined && Date.now() - m.createdTimestamp < FALLBACK_MS) break ler;
          // antes do boost atual (parou e voltou), ou já parou: não vale
          if (t !== undefined && m.createdTimestamp >= t - 60_000) {
            if (salvo) {
              // grava o ponto antes de qualquer espera: a mesma mensagem nunca paga duas vezes
              const p = repo.boost.add(m.author.id, quantos(m.content));
              repo.setSetting(CURSOR, m.id);
              await counted(p);
            } else iniciais.set(m.author.id, (iniciais.get(m.author.id) ?? 0) + quantos(m.content));
          }
        }
        cursor = m.id;
      }
      if (lote.size < 100) break;
    }
    for (const [id, n] of iniciais) await counted(repo.boost.atLeast(id, n));
    if (cursor !== salvo) repo.setSetting(CURSOR, cursor);
  }

  async function conferirSoma(total: number) {
    const contas = repo.boost.active().map((id) => ({ id, boosts: repo.boost.view(id).boosts }));
    const d = contas.reduce((s, c) => s + c.boosts, 0) - total;
    const firme = d === diferenca;
    diferenca = d;
    if (!d) return repo.getSetting(DUVIDA) ? repo.setSetting(DUVIDA, "") : undefined;
    if (!firme) return;
    const r = conferirTotal(contas, total);
    for (const { id, boosts } of r.baixar) {
      const antes = repo.boost.view(id).boosts;
      repo.boost.set(id, boosts);
      await avisar(`${e("relogio")} <@${id}> tirou parte dos boosts: **${antes} → ${boosts}**. O bônus mensal diminuiu junto.`);
    }
    if (!r.duvida) return;
    // avisa uma vez por situação
    const chave = `${total}:${contas.map((c) => `${c.id}=${c.boosts}`).sort().join(",")}`;
    if (repo.getSetting(DUVIDA) === chave) return;
    repo.setSetting(DUVIDA, chave);
    await avisar(`${e("area-trancada")} O servidor tem **${total}** boosts, mas a contagem do bot dá **${total + d}**.\n${contas.map((c) => `▸ <@${c.id}>: ${c.boosts}`).join("\n") || "▸ ninguém contado"}\n-# O Discord não diz de quem é a diferença. Veja em Configurações do servidor → Impulsos e corrija com **/admin boost**.`);
  }

  /** A conferência completa. `relogio`: a de 10 em 10 minutos, única que compara o total. */
  async function conferir(relogio: boolean) {
    repo.boost.flushPending();
    if (!guildId) return;
    const g = await client.guilds.fetch({ guild: guildId, force: true });
    const members = await listar(g);
    const desde = new Map([...members.values()].flatMap((m) => (m.premiumSinceTimestamp ? [[m.id, m.premiumSinceTimestamp] as const] : [])));

    for (const id of repo.boost.active()) {
      if (desde.has(id)) continue;
      const antes = repo.boost.view(id).boosts;
      repo.boost.stop(id);
      await avisar(`${e("relogio")} <@${id}> ${members.has(id) ? "tirou o boost" : "saiu do servidor"}: **${antes} → 0**. O bônus mensal parou.`);
    }
    // sem acesso ao canal de sistema, ainda vale a contagem mínima de 1
    await lerMensagens(g, desde).catch((err) => console.error("boost: mensagens do canal de sistema:", err));
    const semMensagem = !g.systemChannel || g.systemChannelFlags.has(GuildSystemChannelFlags.SuppressPremiumSubscriptions);
    for (const [id, t] of desde) if (semMensagem || Date.now() - t > FALLBACK_MS) await counted(repo.boost.atLeast(id, 1));

    if (relogio) await conferirSoma(g.premiumSubscriptionCount ?? 0);
    for (const p of repo.boost.payMonthly()) await dm(client, p);
  }

  /** Uma conferência de cada vez. */
  const rodar = (relogio: boolean) => (fila = fila.then(() => conferir(relogio)).catch((err) => console.error("boost:", err)));

  /** Algo de boost mudou: confere daqui a pouco (vários sinais seguidos viram uma conferência). */
  function avisou() {
    if (sinal) clearTimeout(sinal);
    sinal = setTimeout(() => void rodar(false), SINAL_MS);
  }

  return {
    avisar,
    onMessage(m: Message) {
      if (guildId && m.guildId === guildId && BOOST_TYPES.has(m.type)) avisou();
    },
    onMemberUpdate(old: GuildMember | PartialGuildMember, m: GuildMember) {
      if (m.guild.id !== guildId) return;
      // o discord.js não emite a atualização se só a data do boost mudou: o cargo de booster também serve de sinal
      const cargo = m.guild.roles.premiumSubscriberRole?.id;
      if (old.premiumSinceTimestamp !== m.premiumSinceTimestamp || (cargo && old.roles.cache.has(cargo) !== m.roles.cache.has(cargo))) avisou();
    },
    onMemberRemove(m: GuildMember | PartialGuildMember) {
      if (m.guild.id === guildId && repo.boost.active().includes(m.id)) avisou();
    },
    /** O total do servidor mudou (inclui quem tirou só um de vários). */
    onGuildUpdate(old: Guild, g: Guild) {
      if (g.id === guildId && old.premiumSubscriptionCount !== g.premiumSubscriptionCount) avisou();
    },
    async start() {
      const ch = await client.channels.fetch(CHANNEL).catch(() => null);
      if (!ch || ch.isDMBased()) console.warn(`boost: canal ${CHANNEL} indisponível`);
      else guildId = ch.guildId;
      await ensureMessage(client, repo, { channel: CHANNEL, key: "boost_info_message", build: boostInfoMessage });
      await avisarTransferencia().catch((err) => console.error("boost: aviso da transferência:", err));
      await rodar(true);
      setInterval(() => void rodar(true), CONFERE_MS);
    },
    /** /admin boost-passar */
    async onAdminLink(i: ChatInputCommandInteraction, audit: (action: string, target: string | null, data: unknown) => void) {
      const de = i.options.getUser("de", true);
      const para = i.options.getUser("para", true);
      if (i.options.getBoolean("desfazer")) {
        if (repo.boost.linkedTo(de.id) !== para.id) return i.reply(notice(`<@${de.id}> não está passando boosts para <@${para.id}>.`));
        repo.boost.unlink(de.id);
        audit("boost-desligar", de.id, { para: para.id });
        return i.reply(notice(`${e("premium")} Contas desligadas. Os próximos boosts de <@${de.id}> caem na própria conta. O que já passou fica com <@${para.id}>.`, OK));
      }
      if (de.bot || para.bot) return i.reply(notice("Bots não recebem recompensa de boost."));
      const r = repo.boost.link(de.id, para.id);
      if (!r.ok) return i.reply(notice(r.error));
      audit("boost-passar", de.id, { para: para.id, passou: r.passou?.reward ?? null, gasto: r.gasto });
      const agora = r.passou
        ? `Passou agora: ${rewardLines(r.passou.reward).join(" · ")}`
        : r.gasto
          ? `O que já tinha sido pago **não passou**: <@${de.id}> já gastou parte. Se a conta voltar a ter tudo, use o comando de novo.`
          : "Não havia recompensa antiga para passar.";
      await i.reply(notice(`${e("premium")} Os boosts de <@${de.id}> agora caem em <@${para.id}>, inclusive o bônus mensal.\n${agora}\n-# Os boosts das duas contas contam juntos.`, OK));
      if (r.passou) await contarTransferencia(r.passou);
    },
    /** /admin boost */
    async onAdmin(i: ChatInputCommandInteraction, audit: (action: string, target: string | null, data: unknown) => void) {
      const u = i.options.getUser("usuario");
      const n = i.options.getInteger("quantidade");
      if (!u) {
        const linhas = repo.boost.active().map((id) => {
          const v = repo.boost.view(id);
          const para = repo.boost.linkedTo(id);
          return `▸ <@${id}>: **${v.boosts}**${para ? ` → <@${para}>` : ""}${v.nextMonth ? ` · próximo bônus <t:${Math.floor(v.nextMonth / 1000)}:R>` : ""}`;
        });
        return i.reply(notice(`${e("premium")} **Quem impulsiona agora**\n${linhas.join("\n") || "Ninguém."}\n-# Total no Discord: ${i.guild?.premiumSubscriptionCount ?? "?"}`, OK));
      }
      const before = repo.boost.view(u.id);
      if (n === null) return i.reply(notice(`${e("premium")} <@${u.id}>: **${before.boosts}** ${before.boosts === 1 ? "boost" : "boosts"} agora, **${before.paid}** já pagos.`, OK));
      const p = repo.boost.set(u.id, n);
      audit("boost", u.id, { de: before.boosts, para: n, pago: p?.reward ?? null });
      if (p) await dm(client, p);
      const pago = p ? `\nPago agora: ${rewardLines(p.reward).join(" · ") || "nada (já tinha recebido)"}` : "";
      return i.reply(notice(`${e("premium")} <@${u.id}>: **${before.boosts} → ${n}** ${n === 1 ? "boost" : "boosts"}.${pago}`, OK));
    },
  };
}
