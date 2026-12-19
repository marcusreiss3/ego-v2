// Canal de regras: uma mensagem só, com a faixa do projeto e as regras em blocos. Mudou a regra, o bot edita no próximo início.

import type { Repo } from "@ego/db";
import { MessageFlags, type Client } from "discord.js";
import { faixaFixa } from "./art/telas";
import { ensureMessage } from "./fixa";
import { BRAND, card, comArte, e, sep, text } from "./ui";

const CHANNEL = process.env.RULES_CHANNEL ?? "1511157068734922863";
const REPORTS = "<#1518675451017429113>";
const BUGS = "<#1576094187886084177>";

/** [ícone, título, texto]. A numeração é corrida e a staff cita por ela: regra nova entra no fim. */
const SECTIONS: { title: string; rules: [icon: string, title: string, body: string][] }[] = [
  {
    title: "Convivência",
    rules: [
      ["faixa", "Respeito acima de tudo", "Ofensa, preconceito, discriminação, assédio, perseguição e toxicidade excessiva não são tolerados."],
      ["cartao-vermelho", "Conteúdo proibido", "Nada de NSFW, gore, pornografia, links suspeitos, vírus ou material inadequado."],
      ["aviso", "Sem flood nem spam", "Vale para mensagens, emojis, figurinhas e menções em excesso. Divulgação só com autorização da staff."],
      ["portal", "Cada canal tem sua função", "Conversa fora de contexto e bagunça nos canais de RP podem gerar punição."],
    ],
  },
  {
    title: "RP e jogo",
    rules: [
      ["bola", "As jogadas são por comandos", "Lances acontecem nos sistemas e comandos do servidor, não no texto.\n-# Não vale: \"Eu corro, driblo todos e faço o gol.\""],
      ["traco-metavisao", "Metagaming é proibido", "Seu personagem só usa o que ele mesmo descobriu no RP, nunca informação de fora."],
      ["area-trancada", "Sem abuso de sistema", `Não explore bugs, falhas ou mecânicas para ter vantagem. Achou um bug? Avise em ${BUGS}.`],
      ["despertar", "RP acima do ego", "Rivalidade e competição fazem parte. Deixar o ambiente tóxico, não."],
    ],
  },
  {
    title: "Competição e staff",
    rules: [
      ["trofeu-regional", "Leve os eventos a sério", "Trollagem, desistência sem motivo ou atitudes que atrapalhem o campeonato podem gerar punição."],
      ["chefe", "Respeite as decisões da staff", "A palavra final sobre punições e o servidor é da equipe. Discorda? Resolva com respeito."],
      ["ficha-enviar", "Denuncie com provas", `Use ${REPORTS}. Evite discussões e acusações em canais públicos.`],
      ["chuteira", "Divirta-se", "Evolua seu personagem, construa sua história e lute pelo topo do futebol japonês."],
      ["relogio", "Proibido fazer cera", "Mantenha o ritmo nas partidas oficiais, para o jogo ser justo com todos."],
    ],
  },
];

export async function rulesMessage() {
  const draw = () => faixaFixa("regras", { icone: "apito", rotulo: "EGO Project", titulo: "Regras oficiais", resumo: "Antes de dominar o campo, aprenda a respeitar o jogo.", pose: "pose-defesa", cenario: "bg-vestiario" });
  let n = 0;
  const blocks = SECTIONS.map((s) => `### ${s.title}\n${s.rules.map(([icon, title, body]) => `${e(icon)} **${String(++n).padStart(2, "0")} · ${title}**\n${body}`).join("\n\n")}`);
  const c = await comArte("regras", "Regras oficiais do EGO Project", draw, (art) => [
    art ?? text(`## ${e("apito")} Regras oficiais`),
    ...blocks.flatMap((b, i) => (i ? [sep(true), text(b)] : [text(b)])),
    sep(),
    text("-# Jogar no servidor é concordar com estas regras. Desperte seu ego. Domine os campos."),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

export const ensureRules = (repo: Repo, client: Client) => ensureMessage(client, repo, { channel: CHANNEL, key: "rules_message", build: rulesMessage });
