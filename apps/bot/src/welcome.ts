// Boas-vindas: DM curta para quem entra no servidor e a mensagem fixa do canal de fichas com a mesma orientação
// (quem está com a DM fechada encontra tudo ali). A DM precisa do intent "Server Members" (GuildMembers).

import type { Repo } from "@ego/db";
import { ChannelType, MessageFlags, type Client, type GuildMember, type Message } from "discord.js";
import { FICHA_CFG } from "./ficha";
import { ensureMessage, savedMessage } from "./fixa";
import { guideButton } from "./guides";
import { faixaFixa } from "./art/telas";
import { BRAND, card, comArte, e, row, sep, text, type Part } from "./ui";

const PIN_KEY = "ficha_pin";

/** Texto de orientação (o mesmo na DM e na mensagem fixa). */
export function welcomeText(channelId: string): string {
  return (
    `Para criar seu jogador, vá até <#${channelId}> e use \`/ficha\`. ` +
    `Quando sua ficha for aprovada, eu te mando o **tutorial**: você aprende jogando e já ganha a recompensa inicial.`
  );
}

function guideRow(repo: Repo): Part[] {
  const b = guideButton(repo, "primeiros-passos", "Guia: Primeiros passos");
  return b ? [row(b)] : [];
}

/** DM para quem acabou de entrar. */
export async function welcomeDm(repo: Repo, channelId = FICHA_CFG.channel) {
  const draw = () => faixaFixa("boas-vindas", { icone: "bola", rotulo: "EGO Project", titulo: "Bem-vindo", resumo: "Só um sai daqui como o melhor. Crie seu jogador.", pose: "pose-camisa", cenario: "bg-estadio" });
  const c = await comArte("boas-vindas", "Bem-vindo ao EGO Project", draw, (art) => [art ?? text(`## ${e("bola")} Bem-vindo ao EGO Project!`), text(welcomeText(channelId)), ...guideRow(repo)]);
  return { components: [card(BRAND, c.parts)], files: c.files, flags: MessageFlags.IsComponentsV2 as const };
}

/** Mensagem fixa do canal de fichas. */
export async function fichaPinMessage(repo: Repo, channelId = FICHA_CFG.channel) {
  const draw = () => faixaFixa("comece", { icone: "check-in", rotulo: "Criação de ficha", titulo: "Comece por aqui", resumo: "Use /ficha neste canal para criar o seu jogador.", pose: "pose-finalizacao", cenario: "bg-corredor" });
  const c = await comArte("comece", "Comece por aqui: use /ficha neste canal", draw, (art) => [
    art ?? text(`## ${e("check-in")} Comece por aqui`),
    text(welcomeText(channelId)),
    sep(),
    text(
      `**Como funciona**\n` +
        `1. Use \`/ficha\` neste canal: o bot abre um chat privado só seu e guia cada etapa.\n` +
        `2. Envie para análise. O resultado chega por mensagem direta (se sua DM estiver fechada, use \`/ficha\` aqui de novo para ver o status).\n` +
        `3. Aprovada? O tutorial chega na sua DM (ou use \`/tutorial\` no servidor): lições curtas no campo e a recompensa inicial.\n` +
        `-# Seu progresso na criação fica salvo; \`/ficha\` continua de onde parou.`,
    ),
    ...guideRow(repo),
  ]);
  return { components: [card(BRAND, c.parts)], files: c.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
}

export function setupWelcome(repo: Repo, client: Client) {
  /** DM de boas-vindas (DM fechada: a mensagem fixa do canal de fichas cobre). */
  async function onMemberAdd(m: GuildMember) {
    if (m.user.bot) return;
    // só no servidor onde fica o canal de fichas (o bot pode estar em servidores de teste)
    if (!m.guild.channels.cache.has(FICHA_CFG.channel)) return;
    await m.send(await welcomeDm(repo)).catch(() => {});
  }

  /** Garante a mensagem fixa no canal de fichas (cria e fixa, ou atualiza o texto e o link do guia). */
  const ensurePin = () => ensureMessage(client, repo, { channel: FICHA_CFG.channel, key: PIN_KEY, pin: true, build: () => fichaPinMessage(repo) });

  /**
   * O canal de fichas mostra só o que o bot publica: o resto é apagado na hora (o /ficha continua funcionando, a
   * resposta dele é privada). Só com FICHA_CHANNEL definido: o canal padrão é o geral do servidor de testes.
   */
  const strange = (m: Message) => !!process.env.FICHA_CHANNEL && m.channelId === FICHA_CFG.channel && (m.system || m.author.id !== client.user?.id);
  async function onMessage(m: Message) {
    if (strange(m)) await m.delete().catch((err) => console.warn("canal de fichas: não apaguei a mensagem:", err?.message));
  }
  /** O que chegou depois da mensagem fixa enquanto o bot estava fora do ar. */
  async function sweep() {
    const pin = savedMessage(repo, PIN_KEY);
    if (pin?.channel !== FICHA_CFG.channel) return;
    const ch = await client.channels.fetch(pin.channel).catch(() => null);
    if (ch?.type !== ChannelType.GuildText) return;
    for (const m of (await ch.messages.fetch({ after: pin.message, limit: 100 })).values()) await onMessage(m);
  }

  return { onMemberAdd, ensurePin, onMessage, sweep };
}
