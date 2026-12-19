// Canal do site e guias: uma mensagem fixa com os sistemas do portal. Cada "Abrir" responde só para quem tocou com um
// link pessoal que já entra na conta e cai na aba certa (o site não tem login próprio: entra pelo link do bot).
// Os guias abrem direto, sem entrar.

import { guideUrl } from "@ego/content";
import type { Repo } from "@ego/db";
import { ButtonBuilder, ButtonStyle, MessageFlags, type ButtonInteraction, type Client } from "discord.js";
import { faixaFixa } from "./art/telas";
import { ensureMessage } from "./fixa";
import { publicBase } from "./guides";
import { BRAND, btn, card, comArte, e, emo, notice, row, sectionBtn, sep, text, view } from "./ui";

const CHANNEL = process.env.SITE_CHANNEL ?? "1576067436833153054";
const SITE = "https://ego-project.squareweb.app";

/** Endereço do portal: o que a Activity guardou ou o oficial. */
export const siteBase = (repo: Repo) => publicBase(repo) ?? SITE;

/** [aba, ícone, título, o que é, detalhe]. */
const SISTEMAS: [aba: string, icone: string, titulo: string, oque: string, detalhe: string][] = [
  ["arvore", "despertar", "Habilidades", "A árvore de técnicas da sua linhagem e a montagem da partida.", "Veja o que cada nó libera antes de gastar ponto e escolha as técnicas ativas e o Despertar que vão para o campo."],
  ["perfil", "ficha-nome", "Jogador", "Sua ficha ao vivo: atributos, fôlego e partidas.", "Distribua os pontos, veja o teto de cada atributo, o histórico de partidas e salve a sua build."],
  ["linhagens", "ficha-linhagem", "Linhagens", "Sua coleção e as linhagens equipadas.", "Troque a principal e as secundárias (2ª no nível 10, 3ª no 30) e veja a Ressonância de cada uma."],
  ["tracos", "ficha-traco", "Traços e Flow", "Os dons natos do seu jogador e o Flow.", "Abra espaços de traço, gire Flow a partir do nível 15 e equipe o seu favorito."],
  ["mochila", "chuteira", "Mochila", "Equipamentos e materiais.", "Equipe, aprimore, reforje e desmonte as peças."],
  ["missoes", "missao", "Missões e Passe", "Missões diárias e semanais e o Passe de Batalha.", "Acompanhe o progresso e resgate as recompensas do passe."],
  ["shards", "moeda-premium", "Ego Shards", "A moeda premium do servidor, separada das moedas do jogo.", "Espaços de traço, giros de Flow, Passe Premium e os visuais da loja semanal."],
];

export async function siteInfoMessage(repo: Repo) {
  const base = siteBase(repo);
  const host = new URL(base).host;
  const draw = () => faixaFixa("site-info", { icone: "portal", rotulo: host, titulo: "Sistemas do site", resumo: "Sua ficha, sua build e os guias, fora do Discord.", cenario: "bg-corredor" });
  const guias = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(guideUrl(base)).setLabel("Abrir");
  const site = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`${base}/site/`).setLabel("Abrir o site");
  const em = emo("portal");
  if (em) site.setEmoji(em);
  const c = await comArte("site-info", "Sistemas do site", draw, (art) => [
    art ?? text(`## ${e("portal")} Sistemas do site`),
    text(`-# O site e o bot leem a **mesma ficha**. Para entrar, toque em **Abrir** num dos sistemas (ou use **/site**): o bot manda um link só seu, que já entra na sua conta.`),
    ...SISTEMAS.flatMap(([aba, icone, titulo, oque, detalhe]) => [sep(), sectionBtn(`### ${e(icone)} ${titulo}\n${oque}\n-# ${detalhe}`, btn(`siteinfo|0|${aba}`, "Abrir", { icon: "portal" }))]),
    sep(),
    sectionBtn(`### ${e("guia")} Guias\nA central do servidor, para quem está começando e para quem quer o detalhe.\n-# Abre sem entrar: primeiros passos, personagem, progressão, partidas, habilidades, economia e comandos.`, guias),
    text("-# O link de acesso vale 10 minutos e uma vez; depois você fica conectado por 7 dias. Não compartilhe."),
    row(site),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

export const ensureSiteInfo = (repo: Repo, client: Client) => ensureMessage(client, repo, { channel: CHANNEL, key: "site_info_message", build: () => siteInfoMessage(repo) });

/** "Abrir" de um sistema: link pessoal (entra e cai na aba). */
export async function onSiteInfoButton(repo: Repo, i: ButtonInteraction, aba: string) {
  const s = SISTEMAS.find((x) => x[0] === aba);
  if (!s) return i.reply(notice("Sistema desconhecido."));
  if (!repo.getCharacter(i.user.id)) return i.reply(notice(`${e("check-in")} O site precisa da ficha aprovada. Enquanto isso, os **Guias** abrem sem entrar.`, BRAND));
  repo.setSetting(`avatar:${i.user.id}`, i.user.displayAvatarURL({ size: 256, extension: "png" }));
  const link = `${siteBase(repo)}/site/entrar?t=${repo.createLoginToken(i.user.id)}&aba=${aba}`;
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel(`Abrir ${s[2]}`.slice(0, 80));
  const em = emo(s[1]);
  if (em) b.setEmoji(em);
  return i.reply(view(card(BRAND, [text(`### ${e(s[1])} ${s[2]}\n-# Link só seu: vale 10 minutos e uma vez. Não compartilhe.`), row(b)]), { ephemeral: true }));
}
