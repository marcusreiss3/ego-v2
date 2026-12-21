// Honeypot: quem escreve no canal-armadilha é banido na hora, e o ban apaga a última hora de mensagens da conta no
// servidor. Pega contas invadidas e bots de spam, que mandam a mesma mensagem em todos os canais. A staff (cargo
// Staff, administradores e quem pode gerenciar mensagens) e os bots ficam de fora. O aviso fixo do canal diz aos
// jogadores que não é para falar lá. HONEYPOT_CHANNEL vazio desliga.

import { PermissionFlagsBits, type Client, type Message } from "discord.js";
import { STAFF_ROLE } from "./staff";

export const HONEYPOT_CHANNEL = process.env.HONEYPOT_CHANNEL ?? "1511079766030155887";
const LOG_CHANNEL = process.env.BOOST_LOG_CHANNEL ?? "1514623475346706603";

export function setupHoneypot(client: Client) {
  async function onMessage(m: Message) {
    if (!HONEYPOT_CHANNEL || m.channelId !== HONEYPOT_CHANNEL) return;
    if (m.author.bot || m.webhookId || m.system || !m.inGuild()) return;
    const member = m.member ?? (await m.guild.members.fetch(m.author.id).catch(() => null));
    if (member && (member.roles.cache.has(STAFF_ROLE) || member.permissions.has(PermissionFlagsBits.ManageMessages))) return;
    const reason = "Honeypot: escreveu no canal-armadilha";
    const ok = await m.guild.members
      .ban(m.author.id, { reason, deleteMessageSeconds: 3600 })
      .then(() => true)
      .catch((err) => (console.error("honeypot: ban:", err), false));
    if (!ok) await m.delete().catch(() => {});
    const log = await client.channels.fetch(LOG_CHANNEL).catch(() => null);
    if (log?.isSendable())
      await log
        .send({
          content: `🍯 **Honeypot** · ${ok ? "banido" : "não consegui banir (mensagem apagada)"}: <@${m.author.id}> (\`${m.author.username}\` · ${m.author.id})\n> ${m.content.slice(0, 300).replace(/\n/g, "\n> ") || "*(sem texto)*"}`,
          allowedMentions: { parse: [] },
        })
        .catch(() => {});
  }
  return { onMessage };
}
