// DM de quem teve a candidatura aceita: "você entrou na staff" + tutorial dos canais. A parte "Seu trabalho" muda com
// o cargo. Valores e regras de pagamento não entram aqui: moram no canal de recompensas, que a staff edita.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ButtonBuilder, ButtonStyle, MessageFlags } from "discord.js";
import { COR } from "./art/kit";
import { faixaFixa } from "./art/telas";
import { OK, card, comArte, e, emo, row, sep, text } from "./ui";

const CANAL = {
  chat: "1511385368375726110",
  comandos: "1511385425216798871",
  recompensas: "1513197202099535882",
  ideias: "1534518700902973670",
  escolas: "1583952097261658204",
  fichas: "1576076881403576452",
  duvidas: "1576091826694389770",
  bugs: "1576094187886084177",
  sugestoes: "1511484907690528989",
  denuncias: "1518675451017429113",
  parcerias: "1511161138073698364",
} as const;
type Canal = keyof typeof CANAL;

const linha = (icon: string, canal: Canal, desc: string) => `${e(icon)} <#${CANAL[canal]}> · ${desc}`;

const FICHAS = () => linha("ficha-enviar", "fichas", "cada ficha nova chega aqui: leia e use os botões para aprovar ou recusar com o motivo");

const TRABALHO = {
  ajudante: () => [
    FICHAS(),
    linha("guia", "duvidas", "responda as dúvidas dos jogadores no tópico de cada um"),
    linha("aviso", "bugs", "veja se o relato está claro e peça os detalhes que faltarem"),
    linha("missao", "sugestoes", "leia e responda as ideias da comunidade"),
    linha("cartao-vermelho", "denuncias", "confira as provas antes de decidir e trate com discrição"),
  ],
  divulgador: () => [
    linha("presente", "parcerias", "publique aqui cada parceria fechada, para ela ficar registrada"),
    FICHAS(),
  ],
} as const;
export type CargoStaff = keyof typeof TRABALHO;

/** A arte própria (docs/codex/pedido-staff-aprovado.md) entra sozinha quando o arquivo existir. */
const arte = (nome: string, reserva: string) => (existsSync(fileURLToPath(new URL(`../assets/art/${nome}.webp`, import.meta.url))) ? nome : reserva);

export async function staffDm(cargo: CargoStaff, nome: string, guild: string) {
  const draw = () =>
    faixaFixa(`staff-${cargo}`, {
      icone: "faixa",
      rotulo: `Staff · ${nome}`,
      titulo: "Você foi aprovado",
      resumo: "Agora você faz parte da equipe do EGO.",
      cor: COR.ok,
      pose: arte("pose-staff", "pose-camisa"),
      cenario: arte("bg-staff", "bg-vestiario"),
    });
  const c = await comArte("staff-aprovado", `Você foi aprovado na staff como ${nome}`, draw, (art) => [
    art ?? text(`## ${e("faixa")} Você foi aprovado na staff!`),
    text(`Sua candidatura para **${nome}** foi aceita e seus cargos já estão no perfil.\n-# Abaixo está o que cada canal faz. Toque no nome para abrir.`),
    sep(),
    text(
      [
        `**${e("area-trancada")} Canais da equipe**`,
        linha("check-in", "chat", "conversa da staff: avisos, combinados e pedidos de ajuda"),
        linha("treino", "comandos", "use os comandos de bot da equipe aqui"),
        linha("moeda-premium", "recompensas", "quanto vale cada ação, as regras e o dia do pagamento"),
        linha("despertar", "ideias", "sugira melhorias para o servidor e para o jogo"),
        linha("escola-kanau", "escolas", "um tópico por escola, com história, rival e títulos"),
      ].join("\n"),
    ),
    sep(),
    text([`**${e("missao")} Seu trabalho · ${nome}**`, ...TRABALHO[cargo]()].join("\n")),
    sep(),
    text(
      [
        `**${e("apito")} Comece por aqui**`,
        `**1.** Apresente-se em <#${CANAL.chat}>.`,
        `**2.** Leia <#${CANAL.recompensas}> inteiro.`,
        `**3.** Na dúvida, pergunte no chat da staff antes de decidir.`,
        "-# O que é dito nos canais da staff fica na staff.",
      ].join("\n"),
    ),
    row(link(guild, "chat", "Abrir chat da staff", "check-in"), link(guild, "recompensas", "Ver recompensas", "moeda-premium")),
  ]);
  return { components: [card(OK, c.parts)], files: c.files, flags: MessageFlags.IsComponentsV2 as const };
}

function link(guild: string, canal: Canal, label: string, icon: string) {
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${guild}/${CANAL[canal]}`).setLabel(label);
  const em = emo(icon);
  return em ? b.setEmoji(em) : b;
}
