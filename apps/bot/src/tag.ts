// Tag do servidor ao lado do nome: quem usa por dias seguidos ganha recompensas (as regras ficam em @ego/content, tag.ts).
// A cada 10 minutos o bot vê, na lista de membros, quem está com a tag. O Discord não diz desde quando a pessoa usa: a
// contagem começa quando o bot vê (ou na hora, com /tag). As recompensas caem sozinhas e chegam por DM.

import { TAG_LAP_DAYS, TAG_MARKS, TAG_RULES, tagNext, type BoostReward } from "@ego/content";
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

const premio = (r: BoostReward) => rewardLines(r).join(" · ");
const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;
const COMO_POR = "Toque na tag **EGO** ao lado do nome de quem já usa e escolha usar também, ou abra **Configurações → Perfil → Tag do servidor** e escolha o EGO Project.";
const USAR = "-# Giros de linhagem: **/giro** · giros de Flow: no **/site**, aba Flow (nível 15) · giros de traço: **/perfil**, botão Traços.";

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
    text(`**${e("faixa")} Como usar a tag**\n${COMO_POR}`),
    sep(),
    text(
      `**${e("presente")} Dias seguidos com a tag**\n` +
        TAG_MARKS.map((m) => `**${dias(m.days)}** · ${premio(m.reward)}`).join("\n") +
        `\n-# Completou ${TAG_LAP_DAYS} dias? As recompensas se repetem: ${TAG_MARKS.map((m) => TAG_LAP_DAYS + m.days).join(", ")} dias e assim por diante.`,
    ),
    sep(),
    text(
      `**${e("check-in")} Como recebe**\nÉ automático, com aviso por **DM**. Use **/tag** para começar a contar na hora e ver quanto falta.\n${USAR}\n` +
        "-# Os giros precisam da ficha aprovada: sem ela, ficam guardados até a aprovação.\n" +
        "-# Mais de 24 horas sem a tag, e a contagem recomeça do zero. Recomeçar não paga de novo as marcas que você já recebeu nestes 30 dias: complete os 30 seguidos para todas valerem outra vez.",
    ),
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
          ? `Você está com a tag há **${dias(v.days)}** seguidos.`
          : v.since !== null
            ? `Você está **sem a tag**. Coloque de volta em até 24 horas para não perder os **${dias(v.days)}** seguidos.`
            : "Você está **sem a tag** do EGO Project."),
    ),
    ...(pago ? [text(`**${e("presente")} Recebeu agora**\n${premio(pago.reward)}`)] : []),
    ...(v.on ? [] : [sep(), text(`**${e("faixa")} Como usar a tag**\n${COMO_POR}\n-# Depois, use **/tag** de novo para começar a contar na hora.`)]),
    sep(),
    text(`**${e("relogio")} Próxima recompensa: ${dias(next.days)}**\n${premio(next.reward)}\n${bar(cheio, 10, 10)} ${v.days}/${next.days}${v.on && quando ? ` · <t:${quando}:R>` : ""}`),
    sep(),
    text(
      `**${e("presente")} Marcas${v.laps ? ` · ${v.laps + 1}ª volta` : ""}**\n` +
        TAG_MARKS.map((m) => `**${dias(m.days)}** · ${premio(m.reward)}${v.paid >= m.days ? ` · ${e("concluido")} recebida` : ""}`).join("\n") +
        `\n-# As recompensas caem sozinhas. Ao completar ${TAG_LAP_DAYS} dias, todas valem de novo.`,
    ),
  ]);
}

export function tagPaidCard(p: TagPayment, next: { days: number; reward: BoostReward }) {
  return card(OK, [
    text(`## ${e("faixa")} ${dias(p.days)} com a tag!\nVocê usa a tag do **EGO Project** há **${dias(p.days)}** seguidos. Obrigado por levar o nome do servidor!`),
    sep(),
    text(`**${e("presente")} Você recebeu**\n${rewardLines(p.reward).join("\n")}\n${p.waiting ? "-# Os giros ficam guardados até a sua ficha ser aprovada: use **/ficha** no servidor." : USAR}`),
    sep(),
    text(`**${e("relogio")} Próxima: ${dias(next.days)}**\n${premio(next.reward)}\n-# Continue com a tag. Mais de 24 horas sem ela, e a contagem recomeça.`),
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
