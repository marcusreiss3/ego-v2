// Troca de nome e aparência de quem já tem ficha (/personagem): o pedido vai para a análise da staff e o personagem
// só muda na aprovação. Uma troca aprovada a cada FICHA_RULES.swapDays dias.

import { FICHA_RULES, fichaNameProblem, tidy, type Appearance, type FichaImage, type Repo, type SwapInput, type SwapRecord } from "@ego/db";
import {
  AttachmentBuilder,
  FileUploadBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type ContainerBuilder,
  type ModalSubmitInteraction,
} from "discord.js";
import { FICHA_CFG, downloadImage, imageProblem } from "./ficha";
import { STAFF_ROLE, canReviewFicha } from "./staff";
import { BAD, BRAND, ButtonStyle, OK, btn, card, edit, emoOu, gallery, notice, ou, row, sep, text, view, type Part } from "./ui";

export const PERSONAGEM_COMMAND = { name: "personagem", description: "Muda o nome ou a aparência do seu personagem (a staff analisa)" };

type Kind = "nome" | "aparencia" | "ambos";

const looks = (a: Appearance | null) => (a ? `**${a.character}** · *${a.work}*` : "sem aparência registrada");
const quote = (s: string) => `> ${s.replace(/\n/g, "\n> ")}`;
const when = (ms: number, f: "f" | "R") => `<t:${Math.floor(ms / 1000)}:${f}>`;

/** O que muda, uma linha por campo. */
function changes(s: SwapRecord): string {
  return [
    s.name ? `${ou("ficha-nome", "✍️")} **Nome** ${s.before.name} → **${s.name}**` : "",
    s.appearance ? `${ou("ficha-aparencia", "🖼️")} **Aparência** ${s.before.appearance ? `${s.before.appearance.character} (${s.before.appearance.work})` : "nenhuma"} → ${looks(s.appearance)}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Painel do jogador. */
export function personagemCard(repo: Repo, uid: string, now = Date.now()): ContainerBuilder {
  const c = repo.getCharacter(uid)!;
  const last = repo.fichas.lastSwap(uid);
  const ready = repo.fichas.swapReadyAt(uid, now);
  const pending = last?.status === "pendente" ? last : null;
  const parts: Part[] = [
    text(`## ${ou("ficha-nome", "✍️")} Seu personagem\n-# Troque o nome, a aparência ou os dois. Nível, linhagem, traços e itens não mudam.\n-# A foto ficou cortada? Em **/site**, aba Jogador, toque em **Ajustar foto**: é na hora e não gasta a troca.`),
    text(`${ou("ficha-nome", "✍️")} **Nome** ${c.name}\n${ou("ficha-aparencia", "🖼️")} **Aparência** ${looks(c.profile?.appearance ?? null)}`),
    sep(),
  ];
  if (pending) {
    parts.push(
      text(`**${ou("check-in", "📋")} Pedido #${pending.id} em análise**\n${changes(pending)}\n-# Enviado ${when(pending.createdAt, "R")}. O resultado chega por mensagem direta; até lá nada muda.`),
      row(btn(`ps|${uid}|cancelar|${pending.id}`, "Cancelar pedido", { style: ButtonStyle.Danger })),
    );
    return card(BRAND, parts);
  }
  if (last?.status === "recusada") parts.push(text(`**${ou("recusado", "❌")} Último pedido recusado**\n${quote(last.reason ?? "Sem motivo.")}\n-# Você já pode pedir de novo.`));
  parts.push(
    text(ready ? `-# Próxima troca liberada em ${when(ready, "f")} (${when(ready, "R")}).` : `-# A staff analisa cada pedido. Depois de aprovado, a próxima troca libera em ${FICHA_RULES.swapDays} dias, então peça os dois juntos se quiser mudar tudo.`),
    row(
      btn(`ps|${uid}|nome`, "Mudar nome", { disabled: !!ready }).setEmoji(emoOu("ficha-nome", "✍️")),
      btn(`ps|${uid}|aparencia`, "Mudar aparência", { disabled: !!ready }).setEmoji(emoOu("ficha-aparencia", "🖼️")),
      btn(`ps|${uid}|ambos`, "Mudar os dois", { disabled: !!ready }),
    ),
  );
  return card(BRAND, parts);
}

const STATUS: Record<SwapRecord["status"], { title: string; color: number }> = {
  pendente: { title: "em análise", color: BRAND },
  aprovada: { title: "aprovada", color: OK },
  recusada: { title: "recusada", color: BAD },
  cancelada: { title: "cancelada pelo jogador", color: BAD },
};

/** Mensagem no canal da staff. */
export function swapReviewCard(s: SwapRecord, image: FichaImage | null): { container: ContainerBuilder; files: AttachmentBuilder[] } {
  const st = STATUS[s.status];
  const parts: Part[] = [];
  if (s.status === "pendente") parts.push(text(`<@&${STAFF_ROLE}> nova troca de personagem para analisar`));
  parts.push(text(`## ${ou("check-in", "📋")} Troca #${s.id} · ${st.title}\nJogador: <@${s.discordId}> · enviada ${when(s.createdAt, "R")}${s.reviewer ? ` · por <@${s.reviewer}>` : ""}`), sep(), text(changes(s)));
  const files = image ? [new AttachmentBuilder(Buffer.from(image.data), { name: image.name })] : [];
  if (image) parts.push(gallery(`attachment://${image.name}`));
  if (s.reason) parts.push(text(`**Motivo**\n${quote(s.reason)}`));
  if (s.status === "pendente")
    parts.push(row(btn(`pr|${s.id}|aprovar`, "Aprovar", { style: ButtonStyle.Success }).setEmoji(emoOu("concluido", "✅")), btn(`pr|${s.id}|recusar`, "Recusar", { style: ButtonStyle.Danger }).setEmoji(emoOu("recusado", "❌"))));
  return { container: card(st.color, parts), files };
}

function swapModal(uid: string, kind: Kind, name: string): ModalBuilder {
  const field = (id: string, label: string, max: number, o: { value?: string; placeholder?: string; desc?: string } = {}) => {
    const input = new TextInputBuilder().setCustomId(id).setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(max).setRequired(true);
    if (o.value) input.setValue(o.value);
    if (o.placeholder) input.setPlaceholder(o.placeholder);
    const l = new LabelBuilder().setLabel(label).setTextInputComponent(input);
    return o.desc ? l.setDescription(o.desc) : l;
  };
  const m = new ModalBuilder().setCustomId(`psm|${uid}|${kind}`).setTitle({ nome: "Mudar nome", aparencia: "Mudar aparência", ambos: "Mudar nome e aparência" }[kind]);
  if (kind !== "aparencia") m.addLabelComponents(field("name", "Novo nome", FICHA_RULES.nameMax, { value: name.slice(0, FICHA_RULES.nameMax), desc: `De ${FICHA_RULES.nameMin} a ${FICHA_RULES.nameMax} caracteres, sem nome de linhagem` }));
  if (kind !== "nome")
    m.addLabelComponents(
      field("char", "Personagem da aparência", FICHA_RULES.characterMax, { placeholder: "Ex.: Itoshi Rin" }),
      field("work", "Obra de origem", FICHA_RULES.workMax, { placeholder: "Ex.: Blue Lock" }),
      new LabelBuilder()
        .setLabel("Imagem do personagem")
        .setDescription("PNG, JPG, WEBP ou GIF, até 8 MB")
        .setFileUploadComponent(new FileUploadBuilder().setCustomId("img").setMinValues(1).setMaxValues(1).setRequired(true)),
    );
  return m;
}

export function setupPersonagem(repo: Repo, client: Client) {
  const F = repo.fichas;
  const reviewMsg = (s: SwapRecord) => {
    const p = swapReviewCard(s, F.swapImage(s.id));
    return { components: [p.container], files: p.files, flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
  };
  const reviewEdit = (s: SwapRecord) => ({ ...reviewMsg(s), attachments: [] });

  async function onCommand(i: ChatInputCommandInteraction) {
    if (!repo.getCharacter(i.user.id)) return i.reply(notice(`Você ainda não tem ficha. Use **/ficha** em <#${FICHA_CFG.channel}>.`, BRAND));
    return i.reply(view(personagemCard(repo, i.user.id), { ephemeral: true }));
  }

  async function onButton(i: ButtonInteraction) {
    const [, owner, action, arg] = i.customId.split("|");
    if (owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/personagem**."));
    const c = repo.getCharacter(owner);
    if (!c) return i.reply(notice("Você ainda não tem ficha."));
    if (action === "cancelar") {
      await i.deferUpdate();
      const r = F.cancelSwap(Number(arg), owner);
      await i.editReply(edit(personagemCard(repo, owner)));
      if (!r.ok) return i.followUp(notice(r.error));
      const { reviewChannel, reviewMessage } = r.swap;
      const ch = reviewChannel ? await client.channels.fetch(reviewChannel).catch(() => null) : null;
      if (reviewMessage && ch?.isTextBased()) await ch.messages.edit(reviewMessage, reviewEdit(r.swap)).catch(() => {});
      return;
    }
    // painel antigo: o estado pode ter mudado desde que foi aberto
    if (F.lastSwap(owner)?.status === "pendente" || F.swapReadyAt(owner)) return i.update(edit(personagemCard(repo, owner)));
    return i.showModal(swapModal(owner, action as Kind, c.name));
  }

  async function onModal(i: ModalSubmitInteraction) {
    const [, owner, kind] = i.customId.split("|") as [string, string, Kind];
    if (owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa."));
    const input: SwapInput = {};
    if (kind !== "aparencia") {
      input.name = tidy(i.fields.getTextInputValue("name"));
      const prob = fichaNameProblem(input.name);
      if (prob) return i.reply(notice(`✍️ ${prob}`));
    }
    const att = kind === "nome" ? undefined : i.fields.getUploadedFiles("img", true).first();
    if (kind !== "nome") {
      input.appearance = { character: i.fields.getTextInputValue("char"), work: i.fields.getTextInputValue("work") };
      const prob = att ? imageProblem(att) : "Nenhuma imagem recebida.";
      if (prob) return i.reply(notice(prob));
    }
    await i.deferUpdate();
    if (att) {
      const img = await downloadImage(att);
      if (!img) return i.followUp(notice("Não consegui baixar a imagem. Tente de novo."));
      input.image = img;
    }
    const r = F.requestSwap(owner, input);
    if (!r.ok) return i.followUp(notice(r.error));
    await i.editReply(edit(personagemCard(repo, owner)));
    await postReview(r.swap).catch((err) => console.error(`troca #${r.swap.id}: análise:`, err));
  }

  // ---------- análise ----------

  async function postReview(s: SwapRecord) {
    const ch = await client.channels.fetch(FICHA_CFG.review).catch(() => null);
    if (!ch?.isSendable()) return console.error("personagem: canal de análise indisponível");
    const msg = await ch.send({ ...reviewMsg(s), allowedMentions: { roles: [STAFF_ROLE] } });
    F.setSwapMessage(s.id, ch.id, msg.id);
  }

  /** Pedido enviado com o canal de análise fora do ar: publica no próximo início. */
  async function postMissing() {
    for (const s of F.swapsUnposted()) await postReview(s).catch((err) => console.error(`troca #${s.id}: análise:`, err));
  }

  /** Avisa por DM; com a DM fechada, no canal de fichas (sem o motivo). */
  async function tell(s: SwapRecord, color: number, md: string, publico: string) {
    const u = await client.users.fetch(s.discordId).catch(() => null);
    if (u && (await u.send({ components: [card(color, [text(md)])], flags: MessageFlags.IsComponentsV2 }).catch(() => null))) return;
    const ch = await client.channels.fetch(FICHA_CFG.channel).catch(() => null);
    if (ch?.isSendable()) await ch.send({ content: `<@${s.discordId}>, ${publico}`, allowedMentions: { users: [s.discordId] } }).catch(() => {});
  }

  async function onReviewButton(i: ButtonInteraction) {
    const [, idTxt, action] = i.customId.split("|");
    if (!canReviewFicha(i)) return i.reply(notice("Só a staff pode analisar trocas."));
    const s = F.getSwap(Number(idTxt));
    if (!s) return i.reply(notice("Pedido não encontrado."));
    if (s.status === "pendente" && action === "recusar")
      return i.showModal(
        new ModalBuilder()
          .setCustomId(`prm|${s.id}`)
          .setTitle(`Recusar troca #${s.id}`)
          .addLabelComponents(
            new LabelBuilder()
              .setLabel("Motivo")
              .setDescription("Vai para o jogador")
              .setTextInputComponent(new TextInputBuilder().setCustomId("reason").setStyle(TextInputStyle.Paragraph).setMinLength(3).setMaxLength(1000).setRequired(true)),
          ),
      );
    await i.deferUpdate();
    const r = F.approveSwap(s.id, i.user.id);
    await i.editReply(reviewEdit(F.getSwap(s.id)!));
    if (!r.ok) return i.followUp(notice(r.error));
    await tell(r.swap, OK, `## ${ou("concluido", "✅")} Troca aprovada\n${changes(r.swap)}\n-# A próxima troca libera em ${FICHA_RULES.swapDays} dias.`, "sua troca de personagem foi aprovada!");
  }

  async function onReviewModal(i: ModalSubmitInteraction) {
    if (!canReviewFicha(i)) return i.reply(notice("Só a staff pode analisar trocas."));
    const id = Number(i.customId.split("|")[1]);
    const reason = i.fields.getTextInputValue("reason").trim();
    await i.deferUpdate();
    const r = F.rejectSwap(id, i.user.id, reason);
    const now = F.getSwap(id);
    if (now) await i.editReply(reviewEdit(now));
    if (!r.ok) return i.followUp(notice(r.error));
    await tell(r.swap, BAD, `## ${ou("recusado", "❌")} Troca recusada\n${changes(r.swap)}\n**Motivo**\n${quote(reason)}\n-# Seu personagem continua como estava. Use **/personagem** para pedir de novo.`, "sua troca de personagem foi recusada. Use **/personagem** para ver o motivo.");
  }

  return { onCommand, onButton, onModal, onReviewButton, onReviewModal, postMissing };
}
