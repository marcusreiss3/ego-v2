// Códigos de resgate: /codigo (uma vez por conta, ficha aprovada, só o último lançado vale) e o anúncio de cada código,
// que o bot publica sozinho no canal de anúncios marcando o cargo de anúncios (uma vez por código; depois só edita).

import { FREE_ROLL_KINDS, FREE_ROLL_LABEL, activeCode, type FreeRolls, type RedeemCode } from "@ego/content";
import type { Repo } from "@ego/db";
import { ApplicationCommandOptionType, MessageFlags, type ChatInputCommandInteraction, type Client, type MessageCreateOptions, type RESTPostAPIChatInputApplicationCommandsJSONBody } from "discord.js";
import { faixaFixa } from "./art/telas";
import { savedMessage } from "./fixa";
import { BRAND, OK, card, comArte, e, notice, sep, text, view } from "./ui";

const CHANNEL = process.env.ANNOUNCE_CHANNEL ?? "1511156846352928779";
const ROLE = process.env.ANNOUNCE_ROLE ?? "1511397756004995144";

export const CODE_COMMAND: RESTPostAPIChatInputApplicationCommandsJSONBody = {
  name: "codigo",
  description: "Resgata um código de recompensa",
  options: [{ name: "codigo", description: "O código (maiúsculas e acentos não importam)", type: ApplicationCommandOptionType.String, required: true, max_length: 40 }],
};

const ICON: Record<keyof FreeRolls, string> = { linhagem: "giro", flow: "fluxo", traco: "ficha-traco" };
const ONDE: Record<keyof FreeRolls, string> = { linhagem: "**/giro**", flow: "no site (**/site**, aba Flow), a partir do nível 15", traco: "em **/perfil**, botão Traços, ou no site (aba Traços)" };

const rewardLines = (r: FreeRolls) =>
  FREE_ROLL_KINDS.filter((k) => r[k] > 0).map((k) => `${e(ICON[k])} **${r[k]}** ${r[k] === 1 ? FREE_ROLL_LABEL[k].one : FREE_ROLL_LABEL[k].many}`);

export async function onCodeCommand(repo: Repo, i: ChatInputCommandInteraction) {
  const r = repo.redeemCode(i.user.id, i.options.getString("codigo", true));
  if (!r.ok) return i.reply(notice(`${e("aviso")} ${r.error}`));
  const f = r.character.freeRolls;
  const onde = FREE_ROLL_KINDS.filter((k) => r.code.rewards[k] > 0).map((k) => `${e(ICON[k])} ${FREE_ROLL_LABEL[k].many}: ${ONDE[k]}`);
  return i.reply(
    view(
      card(OK, [
        text(`## ${e("bau")} Código ${r.code.label} resgatado!\n${rewardLines(r.code.rewards).join("\n")}`),
        sep(),
        text(`### Onde usar\n${onde.join("\n")}\n-# Os giros ficam guardados até você usar. Agora você tem: ${FREE_ROLL_KINDS.map((k) => `${f[k]} de ${k === "traco" ? "traço" : k === "flow" ? "Flow" : "linhagem"}`).join(" · ")}.`),
      ]),
      { ephemeral: true },
    ),
  );
}

// ---------- anúncio ----------

export async function codeAnnouncement(code: RedeemCode) {
  const draw = () =>
    faixaFixa(`codigo-${code.id}`, {
      icone: "bau",
      rotulo: "EGO Project",
      titulo: code.title,
      resumo: "Obrigado por voltar com a gente.",
      cenario: "bg-estadio",
      premios: FREE_ROLL_KINDS.filter((k) => code.rewards[k] > 0).map((k) => ({ icone: ICON[k], texto: `${code.rewards[k]} ${code.rewards[k] === 1 ? FREE_ROLL_LABEL[k].one : FREE_ROLL_LABEL[k].many}` })),
    });
  const c = await comArte(`codigo-${code.id.toLowerCase()}`, code.title, draw, (art) => [
    art ?? text(`## ${e("bau")} ${code.title}`),
    text(
      `## ${e("trofeu-regional")} O EGO está de volta!\n` +
        "Obrigado a todos que criaram a ficha e estão com a gente nessa reabertura. Cada ficha nova e cada jogador que voltou fazem o servidor ganhar vida de novo.\n" +
        "Para agradecer, preparamos um código para vocês!",
    ),
    sep(),
    text(`### ${e("bau")} Código\n# \`${code.label}\`\n<@&${ROLE}>`),
    sep(),
    text(`### ${e("presente")} Recompensas\n${rewardLines(code.rewards).join("\n")}`),
    sep(),
    text(
      `### ${e("apito")} Como resgatar\n` +
        `**1.** Use **/codigo** e digite \`${code.label}\`.\n` +
        `**2.** Os giros ficam guardados: use quando quiser.\n` +
        FREE_ROLL_KINDS.filter((k) => code.rewards[k] > 0)
          .map((k) => `${e(ICON[k])} ${FREE_ROLL_LABEL[k].many[0].toUpperCase() + FREE_ROLL_LABEL[k].many.slice(1)}: ${ONDE[k]}`)
          .join("\n") +
        "\n-# Vale uma vez por conta e precisa da ficha criada e aprovada. Maiúsculas e acentos não importam." +
        (code.rewards.traco ? "\n-# No giro de traço, o traço novo entra no lugar do que você escolher." : "") +
        "\n-# O código expira quando o próximo for lançado.",
    ),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files };
}

/** Publica o anúncio do código ativo uma vez só (marcando o cargo); nos próximos inícios só edita a mesma mensagem. */
export async function ensureCodeAnnouncement(repo: Repo, client: Client) {
  const code = activeCode();
  if (!code) return;
  const key = `code_announce:${code.id}`;
  const ch = await client.channels.fetch(CHANNEL).catch(() => null);
  if (!ch || !ch.isSendable() || !("messages" in ch)) return console.warn(`anúncio do código: canal ${CHANNEL} indisponível`);
  const msg = await codeAnnouncement(code);
  const saved = savedMessage(repo, key);
  if (saved) {
    if (saved.channel !== ch.id) return;
    const old = await ch.messages.fetch(saved.message).catch(() => null);
    // apagada pela staff: não publica de novo (marcaria o cargo outra vez)
    if (!old) return;
    await old.edit({ ...msg, attachments: [], allowedMentions: { parse: [] } }).catch((err) => console.error("anúncio do código: editar:", err));
    return;
  }
  // grava antes de enviar: se o bot cair no meio, não marca o cargo duas vezes
  repo.setSetting(key, `${ch.id}:pendente`);
  const sent = await ch
    .send({ ...msg, flags: MessageFlags.IsComponentsV2, allowedMentions: { roles: [ROLE] } } as MessageCreateOptions)
    .catch((err) => (console.error("anúncio do código: enviar:", err), null));
  if (!sent) return void repo.setSetting(key, "");
  repo.setSetting(key, `${ch.id}:${sent.id}`);
  console.log(`anúncio do código ${code.id} publicado em #${ch.id}`);
}
