// Boost do servidor: o bot reconhece cada boost pela mensagem automática do Discord ("Fulano impulsionou o servidor"),
// paga a recompensa uma vez por conta e agradece por DM. O Discord não diz quantas vezes cada um impulsiona: a
// mensagem de boost conta um por vez; sem ela (mensagens de sistema desligadas), quem começa a impulsionar conta 1.
// Todo mês, enquanto continua impulsionando, cai o bônus mensal. A tela de como funciona fica fixa no canal de boost.

import { BOOST_RULES, FREE_ROLL_KINDS, FREE_ROLL_LABEL, boostRewardFor, type BoostReward } from "@ego/content";
import type { BoostPayment, Repo } from "@ego/db";
import { ApplicationCommandOptionType, MessageFlags, MessageType, type ChatInputCommandInteraction, type Client, type GuildMember, type Message, type PartialGuildMember } from "discord.js";
import { faixaFixa } from "./art/telas";
import { ensureMessage } from "./fixa";
import { BRAND, OK, card, comArte, e, notice, sep, text, view } from "./ui";

const CHANNEL = process.env.BOOST_CHANNEL ?? "1511482325395832973";
const BOOST_TYPES = new Set([MessageType.GuildBoost, MessageType.GuildBoostTier1, MessageType.GuildBoostTier2, MessageType.GuildBoostTier3]);
const ROLL_ICON = { linhagem: "giro", flow: "fluxo", traco: "ficha-traco" } as const;
/** Sem mensagem de boost em 2 minutos, conta 1 boost pelo cargo de booster. */
const FALLBACK_MS = 120_000;

export const BOOST_ADMIN_SUBCOMMAND = {
  name: "boost",
  description: "Corrige quantos boosts um jogador tem (subir paga o que falta; baixar não tira nada)",
  type: ApplicationCommandOptionType.Subcommand,
  options: [
    { name: "usuario", description: "Jogador", type: ApplicationCommandOptionType.User, required: true },
    { name: "quantidade", description: "Boosts ativos agora (0 = parou)", type: ApplicationCommandOptionType.Integer, required: true, min_value: 0, max_value: 30 },
  ],
} as const;

const shards = (n: number) => `${e("moeda-premium")} **${n.toLocaleString("pt-BR")}** Ego Shards`;
const rewardLines = (r: BoostReward) => [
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
      `### ${e("relogio")} Todo mês\n${shards(BOOST_RULES.monthlyPerBoost)} **por boost ativo**, a cada 30 dias, enquanto você continuar impulsionando.\n` +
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
  const lines = rewardLines(p.reward);
  const rolls = FREE_ROLL_KINDS.some((k) => p.reward.rolls[k]);
  return card(OK, [
    text(`## ${title}\n${intro}`),
    ...(lines.length ? [sep(), text(`### ${e("presente")} Você recebeu\n${lines.join("\n")}`)] : []),
    ...(rolls
      ? [text(p.waiting ? "-# Os giros ficam guardados até a sua ficha ser aprovada: use **/ficha** no servidor." : `-# Giros de linhagem: **/giro** · giros de traço: **/perfil**, botão Traços, ou no site.`)]
      : []),
    text(`-# Enquanto continuar impulsionando, cai ${shards(BOOST_RULES.monthlyPerBoost)} por boost a cada 30 dias.`),
  ]);
}

async function dm(client: Client, p: BoostPayment) {
  if (!p.reward.shards && !FREE_ROLL_KINDS.some((k) => p.reward.rolls[k])) return;
  const u = await client.users.fetch(p.discordId).catch(() => null);
  await u?.send(view(thanksCard(p))).catch(() => console.warn(`boost: DM para ${p.discordId} não enviada (DM fechada?)`));
}

// ---------- detecção ----------

export function setupBoost(repo: Repo, client: Client) {
  let guildId: string | null = null;
  const waiting = new Map<string, NodeJS.Timeout>();

  const counted = async (p: BoostPayment | null) => {
    if (p) await dm(client, p);
  };

  /** Mensagem automática de boost: um boost novo. */
  async function onMessage(m: Message) {
    if (!guildId || m.guildId !== guildId || !BOOST_TYPES.has(m.type)) return;
    clearTimeout(waiting.get(m.author.id));
    waiting.delete(m.author.id);
    await counted(repo.boost.add(m.author.id));
  }

  /** Cargo de booster: começou (conta 1 se não veio mensagem) ou parou (some o bônus mensal). */
  function onMemberUpdate(old: GuildMember | PartialGuildMember, m: GuildMember) {
    if (m.guild.id !== guildId) return;
    if (!m.premiumSince) {
      clearTimeout(waiting.get(m.id));
      waiting.delete(m.id);
      return repo.boost.stop(m.id);
    }
    if (old.premiumSince || repo.boost.view(m.id).boosts > 0 || waiting.has(m.id)) return;
    waiting.set(
      m.id,
      setTimeout(() => {
        waiting.delete(m.id);
        void counted(repo.boost.atLeast(m.id, 1)).catch((err) => console.error("boost:", err));
      }, FALLBACK_MS),
    );
  }

  /** Início: confere quem está impulsionando (quem já impulsionava antes conta 1) e quem parou. */
  async function sweep() {
    const ch = await client.channels.fetch(CHANNEL).catch(() => null);
    if (!ch || ch.isDMBased()) return console.warn(`boost: canal ${CHANNEL} indisponível`);
    guildId = ch.guildId;
    const members = await ch.guild.members.fetch().catch((err) => (console.warn("boost: não deu para listar os membros (Server Members Intent?):", err?.message ?? err), null));
    if (!members) return;
    const boosting = new Set(members.filter((m) => !!m.premiumSince).map((m) => m.id));
    for (const id of repo.boost.active()) if (!boosting.has(id)) repo.boost.stop(id);
    for (const id of boosting) await counted(repo.boost.atLeast(id, 1));
  }

  async function tick() {
    for (const p of repo.boost.payMonthly()) await dm(client, p);
    repo.boost.flushPending();
  }

  return {
    onMessage: (m: Message) => void onMessage(m).catch((err) => console.error("boost:", err)),
    onMemberUpdate: (old: GuildMember | PartialGuildMember, m: GuildMember) => void Promise.resolve(onMemberUpdate(old, m)).catch((err) => console.error("boost:", err)),
    async start() {
      await sweep();
      await ensureMessage(client, repo, { channel: CHANNEL, key: "boost_info_message", build: boostInfoMessage });
      await tick();
      setInterval(() => void tick().catch((err) => console.error("boost mensal:", err)), 10 * 60_000);
    },
    /** /admin boost */
    async onAdmin(i: ChatInputCommandInteraction, audit: (action: string, target: string | null, data: unknown) => void) {
      const u = i.options.getUser("usuario", true);
      const n = i.options.getInteger("quantidade", true);
      const before = repo.boost.view(u.id);
      const p = repo.boost.set(u.id, n);
      audit("boost", u.id, { de: before.boosts, para: n, pago: p?.reward ?? null });
      if (p) await dm(client, p);
      const pago = p ? `\nPago agora: ${rewardLines(p.reward).join(" · ") || "nada (já tinha recebido)"}` : "";
      return i.reply(notice(`${e("premium")} <@${u.id}>: **${before.boosts} → ${n}** ${n === 1 ? "boost" : "boosts"}.${pago}`, OK));
    },
  };
}
