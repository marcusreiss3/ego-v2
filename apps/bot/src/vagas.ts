// Vagas da staff: o anúncio no canal de avisos tem o botão "Candidatar-se" (vaga|abrir), que abre um formulário com o
// cargo de interesse e as informações do candidato. A candidatura vai para a DM de quem cuida do cargo (Divulgador →
// hiroki, Ajudante → abe). Se a DM falhar, cai no chat dos administradores. Uma candidatura por pessoa a cada 12 h.
// Na candidatura, "Aceitar" (vaga|ok|<cargo>|<id>) entrega os cargos Staff e o da vaga e avisa o candidato na DM;
// "Recusar" (vaga|nao|<cargo>|<id>) só avisa. Só quem cuida do cargo e os administradores decidem.

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  LabelBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type Client,
  type ModalSubmitInteraction,
} from "discord.js";
import { BAD, BRAND, OK, card, e, emo, notice, sep, text, view } from "./ui";
import { STAFF_ROLE, isStaff } from "./staff";

const GUILD = process.env.VAGA_GUILD ?? "1510360408484089987";

export const VAGAS = {
  divulgador: { nome: "Divulgador", dono: process.env.VAGA_DIVULGADOR ?? "994267309264871564", cargo: "1511391942716686527", desc: "Fecha parcerias com outros servidores" },
  ajudante: { nome: "Ajudante", dono: process.env.VAGA_AJUDANTE ?? "935974318523961354", cargo: "1511391773820457172", desc: "Tira dúvidas, analisa fichas e ajuda no suporte" },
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

/** Botões da candidatura. */
export function botoes(vaga: Vaga, alvo: string) {
  const b = (acao: string, label: string, style: ButtonStyle, icon: string) => {
    const x = new ButtonBuilder().setCustomId(`vaga|${acao}|${vaga}|${alvo}`).setLabel(label).setStyle(style);
    const em = emo(icon);
    if (em) x.setEmoji(em);
    return x;
  };
  return new ActionRowBuilder<ButtonBuilder>().addComponents(b("ok", "Aceitar", ButtonStyle.Success, "concluido"), b("nao", "Recusar", ButtonStyle.Danger, "recusado"));
}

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
        botoes(vaga, i.user.id),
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

  /** Aceitar ou recusar a candidatura (botões na DM de quem cuida do cargo). */
  async function onDecision(i: ButtonInteraction) {
    const [, acao, vaga, alvo] = i.customId.split("|") as [string, string, Vaga, string];
    const v = VAGAS[vaga];
    if (!v || !alvo) return i.reply(notice("Candidatura inválida."));
    if (i.user.id !== v.dono && !isStaff(i)) return i.reply(notice(`Só <@${v.dono}> decide as candidaturas de ${v.nome}.`));
    const aceita = acao === "ok";
    await i.deferUpdate();
    let falha = "";
    if (aceita) {
      const guild = await client.guilds.fetch(GUILD).catch(() => null);
      const membro = guild ? await guild.members.fetch(alvo).catch(() => null) : null;
      if (!membro) falha = "a pessoa não está mais no servidor";
      else await membro.roles.add([STAFF_ROLE, v.cargo], `Candidatura de ${v.nome} aceita por ${i.user.username}`).catch((err) => (falha = `não consegui dar os cargos (${String(err?.message ?? err).slice(0, 80)})`));
    }
    if (falha) return i.followUp(notice(`Não aceitei: ${falha}.`));
    const pessoa = await client.users.fetch(alvo).catch(() => null);
    const avisada = pessoa
      ? await pessoa
          .send(
            view(
              card(aceita ? OK : BAD, [
                text(
                  aceita
                    ? `## ${e("concluido")} Você entrou na Staff!\nSua candidatura para **${v.nome}** foi aceita. Você já recebeu os cargos e os canais da staff.\n-# Leia o canal de recompensas da staff e se apresente no chat da staff.`
                    : `## ${e("recusado")} Candidatura não aceita\nSua candidatura para **${v.nome}** não foi aceita desta vez. Obrigado pelo interesse!\n-# Você pode tentar de novo nas próximas vagas.`,
                ),
              ]),
            ) as never,
          )
          .then(() => true)
          .catch(() => false)
      : false;
    // tira os botões e deixa o resultado no lugar
    const json = i.message.components[0]?.toJSON() as { type: number; components: { type: number }[] } | undefined;
    if (json?.components) {
      json.components = json.components.filter((c) => c.type !== 1);
      json.components.push({
        type: 10,
        content: `${aceita ? `${e("concluido")} **Aceita**` : `${e("recusado")} **Recusada**`} por <@${i.user.id}> <t:${Math.floor(Date.now() / 1000)}:R>${aceita ? ` · cargos Staff e ${v.nome} entregues` : ""}${avisada ? "" : "\n-# Não consegui avisar a pessoa na DM: avise você."}`,
      } as never);
      await i.editReply({ components: [json] } as never).catch(() => {});
    }
  }

  return { onButton, onModal, onDecision };
}
