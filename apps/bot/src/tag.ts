// Tag do servidor ao lado do nome: quem usa por dias seguidos ganha recompensas (as regras ficam em @ego/content, tag.ts).
// A cada 10 minutos o bot vê, na lista de membros, quem está com a tag. O Discord não diz desde quando a pessoa usa: a
// contagem começa quando o bot vê (ou na hora, com /tag). As recompensas caem sozinhas e chegam por DM.

import { FREE_ROLL_KINDS, FREE_ROLL_LABEL, TAG_LAP_DAYS, TAG_MARKS, TAG_RULES, tagNext, type BoostReward } from "@ego/content";
import type { Repo, TagPayment, TagView } from "@ego/db";
import { MessageFlags, type ChatInputCommandInteraction, type Client, type RESTPostAPIChatInputApplicationCommandsJSONBody, type User } from "discord.js";
import { faixaFixa } from "./art/telas";
import { listar, rewardLines } from "./boost";
import { ensureMessage } from "./fixa";
import { BRAND, OK, bar, card, comArte, e, notice, sep, text, view } from "./ui";

/** Canal da tela de como funciona (o mesmo das recompensas de boost). */
const CHANNEL = process.env.TAG_CHANNEL ?? "1511482325395832973";
const CONFERE_MS = 10 * 60_000;
/** Respiro entre DMs: no começo, muita gente completa a mesma marca junto. */
const DM_MS = 1500;

export const TAG_COMMAND: RESTPostAPIChatInputApplicationCommandsJSONBody = {
  name: "tag",
  description: "Seus dias seguidos com a tag do servidor e a próxima recompensa",
};

const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;
/** Prêmio em texto corrido, sem ícones: "50 Ego Shards + 1 giro de linhagem". */
const premio = (r: BoostReward) =>
  [
    ...(r.shards ? [`${r.shards} Ego Shards`] : []),
    ...FREE_ROLL_KINDS.filter((k) => r.rolls[k]).map((k) => `${r.rolls[k]} ${r.rolls[k] === 1 ? FREE_ROLL_LABEL[k].one : FREE_ROLL_LABEL[k].many}`),
  ].join(" + ");
/** Um ícone por marca, para bater o olho e achar a sua. */
const ICONE = ["giro", "moeda-premium", "fluxo", "pacote-bolsa", "trofeu-regional"];
const marcas = (paid = 0) => TAG_MARKS.map((m, k) => `${e(paid >= m.days ? "concluido" : ICONE[k])} **${dias(m.days)}** · ${premio(m.reward)}`).join("\n");
const COMO_POR = "Toque na tag **EGO** ao lado do nome de alguém e escolha usar. Também dá em **Configurações → Perfil → Tag do servidor**.";

// ---------- telas ----------

export async function tagInfoMessage() {
  const draw = () =>
    faixaFixa("tag-info", {
      icone: "faixa",
      rotulo: "EGO Project",
      titulo: "Recompensas da Tag",
      resumo: "Use a tag EGO no perfil e ganhe por dias seguidos.",
      cenario: "bg-estadio",
      premios: [
        { icone: "giro", texto: `Giro com ${TAG_MARKS[0].days} dias` },
        { icone: "moeda-premium", texto: `${TAG_MARKS.at(-1)!.reward.shards} Shards com ${TAG_MARKS.at(-1)!.days} dias` },
        { icone: "relogio", texto: "Repete todo mês" },
      ],
    });
  const c = await comArte("tag-info", "Recompensas da Tag", draw, (art) => [
    art ?? text(`## ${e("faixa")} Recompensas da Tag`),
    text(`**${e("calendario-evento")} Dias seguidos com a tag**\n${marcas()}\n-# Completou ${TAG_LAP_DAYS} dias? Tudo começa de novo, com os mesmos prêmios.`),
    sep(),
    text(`**${e("apito")} Como participar**\n${COMO_POR}\nDepois, use **/tag** para ver quanto falta. O prêmio cai sozinho.`),
    sep(),
    text(`-# ${e("relogio")} Mais de 24 horas sem a tag, e a contagem recomeça.`),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

/** Tela do /tag. */
export function tagCard(v: TagView, pago: TagPayment | null) {
  const next = tagNext(v);
  const quando = v.since === null ? null : Math.floor((v.since + next.days * TAG_RULES.dayMs) / 1000);
  // a barra nunca aparece cheia antes de a recompensa cair
  const cheio = Math.min(9, Math.floor((v.days / next.days) * 10));
  return card(pago ? OK : BRAND, [
    text(
      `## ${e("faixa")} Tag do servidor\n` +
        (v.on
          ? `**${dias(v.days)}** seguidos com a tag.`
          : v.since !== null
            ? `Você tirou a tag. Coloque de volta em até 24 horas para não perder **${dias(v.days)}** seguidos.`
            : COMO_POR + "\n-# Colocou? Use **/tag** de novo para começar a contar na hora."),
    ),
    ...(pago ? [text(`**${e("presente")} Recebeu agora**\n${premio(pago.reward)}`)] : []),
    sep(),
    ...(v.on ? [text(`**${e("relogio")} Próximo prêmio: ${dias(next.days)}**\n${bar(cheio, 10, 10)} ${v.days}/${next.days}${quando ? ` · <t:${quando}:R>` : ""}`), sep()] : []),
    text(`**${e("calendario-evento")} Prêmios${v.laps ? ` · ${v.laps + 1}ª volta` : ""}**\n${marcas(v.paid)}\n-# Ao completar ${TAG_LAP_DAYS} dias seguidos, todos valem de novo.`),
  ]);
}

/** Onde usar só os giros que vieram agora. */
const ONDE = { linhagem: "linhagem em **/giro**", flow: "Flow no **/site** (nível 15)", traco: "traço em **/perfil**, botão Traços" };

export function tagPaidCard(p: TagPayment, next: { days: number; reward: BoostReward }) {
  const giros = FREE_ROLL_KINDS.filter((k) => p.reward.rolls[k]).map((k) => ONDE[k]);
  const usar = p.waiting ? "-# Os giros ficam guardados até a sua ficha ser aprovada (**/ficha**)." : giros.length ? `-# Use os giros: ${giros.join(" · ")}.` : "";
  return card(OK, [
    text(`## ${e("faixa")} ${dias(p.days)} com a tag!\nObrigado por levar o nome do **EGO Project** no perfil.`),
    sep(),
    text([`**${e("presente")} Você recebeu**`, ...rewardLines(p.reward), usar].filter(Boolean).join("\n")),
    sep(),
    text(`**${e("relogio")} Próximo prêmio: ${dias(next.days)}**\n${premio(next.reward)}`),
  ]);
}

// ---------- conferência ----------

export function setupTag(repo: Repo, client: Client) {
  let guildId: string | null = null;
  let rodando = false;

  const usa = (u: User) => u.primaryGuild?.identityEnabled === true && u.primaryGuild.identityGuildId === guildId;

  async function dm(p: TagPayment) {
    const next = tagNext(repo.tag.view(p.discordId));
    const u = await client.users.fetch(p.discordId).catch(() => null);
    await u?.send(view(tagPaidCard(p, next))).catch(() => console.warn(`tag: DM para ${p.discordId} não enviada (DM fechada?)`));
  }

  async function conferir() {
    if (rodando) return;
    rodando = true;
    try {
      repo.tag.flushPending();
      if (!guildId) return;
      const g = await client.guilds.fetch({ guild: guildId, force: true });
      // o servidor perdeu a tag (caiu o nível de boost): ninguém pode usar, então a contagem de ninguém é mexida
      if (!g.features.includes("GUILD_TAGS" as never)) return console.warn("tag: o servidor está sem a tag");
      const usando = [...(await listar(g)).values()].filter((m) => !m.user.bot && usa(m.user)).map((m) => m.id);
      for (const p of repo.tag.sync(new Set(usando))) {
        await dm(p);
        await new Promise((ok) => setTimeout(ok, DM_MS));
      }
    } catch (err) {
      console.error("tag:", err);
    } finally {
      rodando = false;
    }
  }

  return {
    async start() {
      const ch = await client.channels.fetch(CHANNEL).catch(() => null);
      if (!ch || ch.isDMBased()) return console.warn(`tag: canal ${CHANNEL} indisponível`);
      guildId = ch.guildId;
      await ensureMessage(client, repo, { channel: CHANNEL, key: "tag_info_message", build: tagInfoMessage });
      // sem esperar: as DMs não seguram o resto do início
      void conferir();
      setInterval(() => void conferir(), CONFERE_MS);
    },
    /** /tag */
    async onCommand(i: ChatInputCommandInteraction) {
      if (!guildId) return i.reply(notice("O bot ainda está ligando. Tente de novo em um minuto."));
      // direto do Discord: a pessoa pode ter acabado de colocar a tag
      const u = await client.users.fetch(i.user.id, { force: true }).catch(() => null);
      if (!u) return i.reply(notice("O Discord não respondeu agora. Tente de novo em um minuto."));
      // só liga ou paga; quem marca a saída é a conferência, que sabe se o servidor ainda tem a tag
      const on = usa(u);
      const pago = on ? repo.tag.check(u.id, true) : null;
      const v = repo.tag.view(u.id);
      return i.reply(view(tagCard({ ...v, on }, pago), { ephemeral: true }));
    },
  };
}
