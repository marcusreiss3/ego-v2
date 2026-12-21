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

const url = (guild: string, canal: Canal) => `https://discord.com/channels/${guild}/${CANAL[canal]}`;

/** Cada item cabe numa linha do celular: ícone, [canais], o que fazer ali. */
type Item = [icon: string, canais: [Canal, string][], desc: string];

const FICHAS: Item = ["ficha-enviar", [["fichas", "Fichas"]], "aprove ou recuse"];
const TRABALHO = {
  ajudante: [FICHAS, ["guia", [["duvidas", "Dúvidas"], ["bugs", "Bugs"], ["sugestoes", "Sugestões"]], "responda"], ["cartao-vermelho", [["denuncias", "Denúncias"]], "confira as provas"]],
  divulgador: [["presente", [["parcerias", "Parcerias"]], "poste as que você fechar"], FICHAS],
} satisfies Record<string, Item[]>;
const EQUIPE: Item[] = [
  ["check-in", [["chat", "Chat"]], "avisos e ajuda"],
  ["moeda-premium", [["recompensas", "Recompensas"]], "quanto você ganha"],
  ["treino", [["comandos", "Comandos"]], "para usar os bots"],
  ["despertar", [["ideias", "Ideias"]], "sugira melhorias"],
  ["escola-kanau", [["escolas", "Escolas"]], "a história de cada uma"],
];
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
  // link com nome curto: na DM, a menção <#canal> sai com o nome do servidor inteiro na frente e polui a tela
  const lista = (itens: Item[]) => itens.map(([icon, canais, desc]) => `${e(icon)} ${canais.map(([c, rotulo]) => `**[${rotulo}](${url(guild, c)})**`).join(", ")} · ${desc}`).join("\n");
  const c = await comArte("staff-aprovado", `Você foi aprovado na staff como ${nome}`, draw, (art) => [
    art ?? text(`## ${e("faixa")} Você foi aprovado na staff!`),
    text(`${e("concluido")} Bem-vindo à equipe! Você agora é **${nome}**.\n-# Toque no nome do canal para abrir.`),
    sep(),
    text(`### ${e("missao")} Seu trabalho\n${lista(TRABALHO[cargo])}`),
    sep(),
    text(`### ${e("area-trancada")} Canais da equipe\n${lista(EQUIPE)}`),
    sep(),
    text(`${e("apito")} **Primeiro passo:** apresente-se no chat da staff.`),
    row(link(guild, "chat", "Chat da staff", "check-in"), link(guild, "recompensas", "Recompensas", "moeda-premium")),
  ]);
  return { components: [card(OK, c.parts)], files: c.files, flags: MessageFlags.IsComponentsV2 as const };
}

function link(guild: string, canal: Canal, label: string, icon: string) {
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url(guild, canal)).setLabel(label);
  const em = emo(icon);
  return em ? b.setEmoji(em) : b;
}
