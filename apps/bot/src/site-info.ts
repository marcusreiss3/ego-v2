// Canal do site e guias: uma mensagem fixa com os sistemas do portal. Cada "Abrir" é um link direto para a aba do site
// (quem já entrou pelo /site fica conectado 7 dias; quem não entrou vê a tela de entrada). Os guias abrem sem entrar.

import { guideUrl } from "@ego/content";
import type { Repo } from "@ego/db";
import { ButtonBuilder, ButtonStyle, MessageFlags, type Client } from "discord.js";
import { faixaFixa } from "./art/telas";
import { ensureMessage } from "./fixa";
import { publicBase } from "./guides";
import { BRAND, card, comArte, e, emo, row, sectionBtn, sep, text } from "./ui";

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
  const abrir = (url: string, icone?: string) => {
    const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel("Abrir");
    const em = icone && emo(icone);
    if (em) b.setEmoji(em);
    return b;
  };
  const guias = abrir(guideUrl(base));
  const site = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`${base}/site/`).setLabel("Abrir o site");
  const em = emo("portal");
  if (em) site.setEmoji(em);
  const c = await comArte("site-info", "Sistemas do site", draw, (art) => [
    art ?? text(`## ${e("portal")} Sistemas do site`),
    text(`-# O site e o bot leem a **mesma ficha**. Primeira vez? Use **/site** no Discord para entrar com a sua conta: depois os botões abaixo abrem direto, por 7 dias.`),
    ...SISTEMAS.flatMap(([aba, icone, titulo, oque, detalhe]) => [sep(), sectionBtn(`### ${e(icone)} ${titulo}\n${oque}\n-# ${detalhe}`, abrir(`${base}/site/#${aba}`))]),
    sep(),
    sectionBtn(`### ${e("guia")} Guias\nA central do servidor, para quem está começando e para quem quer o detalhe.\n-# Abre sem entrar: primeiros passos, personagem, progressão, partidas, habilidades, economia e comandos.`, guias),
    text("-# Os sistemas da sua ficha precisam da ficha aprovada. Os guias abrem para qualquer um."),
    row(site),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

export const ensureSiteInfo = (repo: Repo, client: Client) => ensureMessage(client, repo, { channel: CHANNEL, key: "site_info_message", build: () => siteInfoMessage(repo) });
