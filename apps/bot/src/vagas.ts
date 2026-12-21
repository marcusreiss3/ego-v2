// Vagas da staff: o anúncio no canal de avisos tem o botão "Candidatar-se" (vaga|abrir), que abre um formulário com o
// cargo de interesse e as informações do candidato. A candidatura vai para a DM de quem cuida do cargo (Divulgador →
// hiroki, Ajudante → abe). Se a DM falhar, cai no chat dos administradores. Uma candidatura por pessoa a cada 12 h.

import {
  LabelBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Client,
  type ModalSubmitInteraction,
} from "discord.js";
import { BRAND, OK, card, e, notice, sep, text, view } from "./ui";

export const VAGAS = {
  divulgador: { nome: "Divulgador", dono: process.env.VAGA_DIVULGADOR ?? "994267309264871564", desc: "Fecha parcerias com outros servidores" },
  ajudante: { nome: "Ajudante", dono: process.env.VAGA_AJUDANTE ?? "935974318523961354", desc: "Tira dúvidas, analisa fichas e ajuda no suporte" },
} as const;
type Vaga = keyof typeof VAGAS;

const FALLBACK_CHANNEL = process.env.VAGA_FALLBACK_CHANNEL ?? "1513669757365260500";
const ESPERA_MS = 12 * 60 * 60 * 1000;

const CAMPOS = [
  { id: "idade", label: "Sua idade", min: 1, max: 3, placeholder: "Ex.: 17", long: false },
  { id: "horario", label: "Dias e horários em que você fica on", min: 3, max: 200, placeholder: "Ex.: todo dia à noite, fins de semana à tarde", long: false },
  { id: "exp", label: "Já foi staff em outro servidor? Onde e o quê?", min: 2, max: 500, placeholder: "Se nunca foi, tudo bem: conte o que você sabe fazer", long: true },
  { id: "porque", label: "Por que você quer o cargo?", min: 10, max: 800, placeholder: "Conte o que você faria pelo EGO", long: true },
] as const;

export function setupVagas(client: Client) {
  const ultima = new Map<string, number>();

  async function onButton(i: ButtonInteraction) {
    const espera = (ultima.get(i.user.id) ?? 0) + ESPERA_MS - Date.now();
    if (espera > 0) return i.reply(notice(`Você já mandou uma candidatura. Pode mandar outra <t:${Math.floor((Date.now() + espera) / 1000)}:R>.`));
    const modal = new ModalBuilder().setCustomId("vagam").setTitle("Candidatura para a staff");
    modal.addLabelComponents(
      new LabelBuilder()
        .setLabel("Cargo de interesse")
        .setStringSelectMenuComponent(
          new StringSelectMenuBuilder()
            .setCustomId("cargo")
            .setPlaceholder("Escolha o cargo")
            .setRequired(true)
            .addOptions((Object.keys(VAGAS) as Vaga[]).map((v) => ({ label: VAGAS[v].nome, value: v, description: VAGAS[v].desc }))),
        ),
    );
    for (const f of CAMPOS) {
      const input = new TextInputBuilder()
        .setCustomId(f.id)
        .setStyle(f.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
        .setMinLength(f.min)
        .setMaxLength(f.max)
        .setPlaceholder(f.placeholder)
        .setRequired(true);
      modal.addLabelComponents(new LabelBuilder().setLabel(f.label).setTextInputComponent(input));
    }
    return i.showModal(modal);
  }

  async function onModal(i: ModalSubmitInteraction) {
    const vaga = i.fields.getStringSelectValues("cargo")[0] as Vaga | undefined;
    if (!vaga || !VAGAS[vaga]) return i.reply(notice("Escolha um cargo."));
    const v = VAGAS[vaga];
    const r = Object.fromEntries(CAMPOS.map((f) => [f.id, i.fields.getTextInputValue(f.id).trim()])) as Record<(typeof CAMPOS)[number]["id"], string>;
    const quote = (s: string) => "> " + s.replace(/\n/g, "\n> ");
    const msg = view(
      card(BRAND, [
        text(`## ${e("ficha-enviar")} Candidatura · ${v.nome}\n<@${i.user.id}> · \`${i.user.username}\` · ${i.user.id}\n-# Enviada <t:${Math.floor(Date.now() / 1000)}:R>`),
        sep(),
        text(
          [
            `**Idade** ${r.idade}`,
            `**Horários** ${r.horario}`,
            `**Experiência**\n${quote(r.exp)}`,
            `**Por que quer o cargo**\n${quote(r.porque)}`,
          ].join("\n"),
        ),
        sep(),
        text(`-# Responda chamando <@${i.user.id}> na DM.`),
      ]),
    );
    await i.deferReply({ ephemeral: true });
    let ok = false;
    const dono = await client.users.fetch(v.dono).catch(() => null);
    if (dono) ok = await dono.send({ ...msg, allowedMentions: { parse: [] } } as never).then(() => true).catch(() => false);
    if (!ok) {
      const ch = await client.channels.fetch(FALLBACK_CHANNEL).catch(() => null);
      if (ch?.isSendable()) ok = await ch.send({ ...msg, allowedMentions: { parse: [] } } as never).then(() => true).catch(() => false);
    }
    if (!ok) return i.editReply(notice("Não consegui entregar sua candidatura agora. Tente de novo mais tarde.") as never);
    ultima.set(i.user.id, Date.now());
    return i.editReply(
      view(
        card(OK, [
          text(`## ${e("concluido")} Candidatura enviada\nSua candidatura para **${v.nome}** chegou em <@${v.dono}>. Se for aprovada, você será chamado na DM.\n-# Deixe a DM aberta para membros do servidor.`),
        ]),
        { ephemeral: true },
      ) as never,
    );
  }

  return { onButton, onModal };
}
