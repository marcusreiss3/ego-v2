// Metrô entre Tokyo e Kyoto: painel fixo nos canais de metrô e /metro (privado, só nesses canais).
// Embarcar troca o cargo da cidade pelo Caminho do destino; quando a viagem acaba, entra o cargo da cidade nova.
// As viagens ficam no banco: se o bot reiniciar no meio, o desembarque acontece do mesmo jeito.

import type { Repo } from "@ego/db";
import { MessageFlags, type ButtonInteraction, type ChatInputCommandInteraction, type Client } from "discord.js";
import { faixaFixa } from "./art/telas";
import { CARGO_LUGAR, type Cargos } from "./cargos";
import { ensureMessage } from "./fixa";
import { BRAND, ButtonStyle, OK, btn, card, comArte, e, edit, mostrar, notice, row, text, view } from "./ui";

export const METRO_COMMAND = { name: "metro", description: "Viaja entre Tokyo e Kyoto (só nos canais de metrô)" };
export const VIAGEM_MS = 5 * 60_000;

type Cidade = "tokyo" | "kyoto";
/** O Complexo Blue Lock não tem metrô (o caminho dele é a Estrada): fica de fora. */
export const ESTACOES = {
  tokyo: { nome: "Tokyo", canal: "1580649277191889017", trem: "1580666284650270770", caminho: "caminhoTokyo", destino: "kyoto" },
  kyoto: { nome: "Kyoto", canal: "1580659891297583266", trem: "1580657765582504077", caminho: "caminhoKyoto", destino: "tokyo" },
} as const satisfies Record<Cidade, { nome: string; canal: string; trem: string; caminho: keyof typeof CARGO_LUGAR; destino: Cidade }>;
const CIDADES = Object.keys(ESTACOES) as Cidade[];

const estacaoDe = (canal: string) => CIDADES.find((c) => ESTACOES[c].canal === canal);

interface Viagem {
  para: Cidade;
  chega: number;
  /** Aviso no canal do trem, apagado no desembarque. */
  aviso?: string;
}
const KEY = "metro_viagens";

const TRECHOS = 10;
/** Em que trecho o trem está (0 a 9: o fim da linha só aparece no desembarque). */
const trechoDe = (v: Viagem, agora: number) => Math.max(0, Math.min(TRECHOS - 1, Math.floor((1 - (v.chega - agora) / VIAGEM_MS) * TRECHOS)));

/** Aviso no canal do trem: o trajeto com o trem andando e a contagem (que o próprio Discord atualiza). */
export function tremCard(uid: string, v: Viagem, agora = Date.now()) {
  const { nome, canal, destino } = ESTACOES[v.para];
  const t = trechoDe(v, agora);
  return card(BRAND, [
    text(
      `## ${e("portal")} Trem para ${nome}\n<@${uid}> está a bordo.\n\n` +
        `**${ESTACOES[destino].nome}** ${"▰".repeat(t)}🚄${"▱".repeat(TRECHOS - t)} **${nome}**\n` +
        `${e("relogio")} **Chegada:** <t:${Math.ceil(v.chega / 1000)}:R>\n-# O desembarque é automático, em <#${canal}>.`,
    ),
  ]);
}

/** Tela da estação: a mesma no painel fixo e no /metro. */
export function estacaoCena(de: Cidade) {
  const { nome, destino } = ESTACOES[de];
  const para = ESTACOES[destino].nome;
  const draw = () => faixaFixa(`metro:${de}`, { icone: "portal", rotulo: `Estação de ${nome}`, titulo: `Metrô para ${para}`, resumo: "Cinco minutos de viagem, de graça.", cenario: "bg-corredor" });
  return comArte(`metro-${de}`, `Estação de ${nome}: metrô para ${para}`, draw, (art) => [
    art ?? text(`## ${e("portal")} Estação de ${nome}`),
    text(
      `${e("proxima")} **Destino:** ${para}\n${e("relogio")} **Viagem:** 5 minutos · **Passagem:** grátis\n` +
        `-# Ao embarcar, você sai dos canais de ${nome} e vai para o trem. Na chegada, os canais de ${para} abrem sozinhos.`,
    ),
    row(btn("metro|embarcar", `Embarcar para ${para}`, { style: ButtonStyle.Primary, icon: "proxima" })),
  ]);
}

export function setupMetro(repo: Repo, client: Client, cargos: Cargos) {
  const viagens = new Map<string, Viagem>(Object.entries(JSON.parse(repo.getSetting(KEY) ?? "{}") as Record<string, Viagem>));
  const salvar = () => repo.setSetting(KEY, JSON.stringify(Object.fromEntries(viagens)));

  async function onCommand(i: ChatInputCommandInteraction) {
    const de = estacaoDe(i.channelId);
    if (!de) return i.reply(notice(`O **/metro** só funciona nos canais de metrô: ${CIDADES.map((c) => `<#${ESTACOES[c].canal}>`).join(" ou ")}.`));
    return mostrar(i, BRAND, () => estacaoCena(de));
  }

  async function onButton(i: ButtonInteraction) {
    const de = estacaoDe(i.channelId);
    if (!de) return i.reply(notice("Use o metrô no canal da estação."));
    const uid = i.user.id;
    const atual = viagens.get(uid);
    if (atual) return i.reply(notice(`Você já embarcou para **${ESTACOES[atual.para].nome}**. Chegada <t:${Math.ceil(atual.chega / 1000)}:R>.`, BRAND));
    const papeis = i.member?.roles;
    const esta = !!papeis && (Array.isArray(papeis) ? papeis.includes(CARGO_LUGAR[de]) : papeis.cache.has(CARGO_LUGAR[de]));
    if (!esta) return i.reply(notice(`Seu personagem não está em **${ESTACOES[de].nome}**, então não dá para embarcar aqui.`));

    const para = ESTACOES[de].destino;
    const { nome, trem, caminho } = ESTACOES[para];
    const v: Viagem = { para, chega: Date.now() + VIAGEM_MS };
    // grava antes de mexer nos cargos: se o bot cair no meio, ninguém fica preso no trem
    viagens.set(uid, v);
    salvar();
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if ((await cargos.lugar(uid, caminho, `metrô para ${nome}`, de)) !== "ok") {
      viagens.delete(uid);
      salvar();
      // a troca pode ter parado no meio: volta para a estação
      await cargos.lugar(uid, de, "embarque desfeito", caminho);
      return i.editReply(edit(card(BRAND, [text("Não consegui te embarcar agora. Tente de novo em instantes.")])));
    }
    const chegada = `<t:${Math.ceil(v.chega / 1000)}:R>`;
    await i.editReply(edit(card(OK, [text(`## ${e("portal")} Embarque feito\nVocê está no trem para **${nome}**: <#${trem}>\n${e("relogio")} Chegada ${chegada}`)])));
    // quem embarca perde o canal da estação (e a resposta privada): o horário fica também no trem
    const ch = await client.channels.fetch(trem).catch(() => null);
    if (!ch?.isSendable()) return;
    const msg = await ch
      .send({ ...view(tremCard(uid, v)), allowedMentions: { users: [uid] } })
      .catch((err) => (console.error("metrô: aviso no trem:", err), null));
    if (!msg) return;
    if (viagens.get(uid) !== v) return void (await msg.delete().catch(() => {}));
    v.aviso = msg.id;
    salvar();
  }

  /** Desembarca quem já chegou. Falha do Discord fica para a próxima passada. */
  async function desembarcar(agora = Date.now()) {
    for (const [uid, v] of [...viagens]) {
      if (v.chega > agora) continue;
      const { nome, caminho, trem } = ESTACOES[v.para];
      // quem a staff tirou do caminho (ou teve a ficha resetada) fica onde está
      if ((await cargos.lugar(uid, v.para, `chegou em ${nome}`, caminho)) === "falhou") continue;
      viagens.delete(uid);
      salvar();
      if (!v.aviso) continue;
      const ch = await client.channels.fetch(trem).catch(() => null);
      if (ch?.isTextBased() && "messages" in ch) await ch.messages.delete(v.aviso).catch(() => {});
    }
  }

  const desenhado = new Map<string, number>();
  /** Anda o trem nos avisos: só edita quando ele muda de trecho (a cada 30 s). */
  async function andar(agora = Date.now()) {
    for (const uid of desenhado.keys()) if (!viagens.has(uid)) desenhado.delete(uid);
    for (const [uid, v] of [...viagens]) {
      const t = trechoDe(v, agora);
      if (!v.aviso || desenhado.get(uid) === t) continue;
      desenhado.set(uid, t);
      const ch = await client.channels.fetch(ESTACOES[v.para].trem).catch(() => null);
      if (ch?.isTextBased() && "messages" in ch)
        await ch.messages.edit(v.aviso, { ...edit(tremCard(uid, v, agora)), allowedMentions: { parse: [] } }).catch((err) => console.warn("metrô: aviso do trem não atualizado:", err?.message));
    }
  }

  function start() {
    let busy = false;
    setInterval(() => {
      if (busy) return;
      busy = true;
      void desembarcar()
        .then(() => andar())
        .catch((err) => console.error("metrô:", err))
        .finally(() => (busy = false));
    }, 5_000);
  }

  async function ensurePanels() {
    for (const c of CIDADES)
      await ensureMessage(client, repo, {
        channel: ESTACOES[c].canal,
        key: `metro_painel:${c}`,
        pin: true,
        build: async () => {
          const cena = await estacaoCena(c);
          return { components: [card(BRAND, cena.parts)], files: cena.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
        },
      });
  }

  return { onCommand, onButton, desembarcar, andar, start, ensurePanels };
}
