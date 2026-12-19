// Mensagem oficial de um canal (fichas, regras): o bot publica uma vez e depois só edita a mesma mensagem.

import type { Repo } from "@ego/db";
import { ChannelType, MessageFlags, type Client, type MessageCreateOptions, type MessageEditOptions } from "discord.js";


/** Onde está a mensagem oficial guardada em `key` (null = ainda não publicada). */
export function savedMessage(repo: Repo, key: string): { channel: string; message: string } | null {
  const [channel, message] = repo.getSetting(key)?.split(":") ?? [];
  return channel && message ? { channel, message } : null;
}

/** Cria a mensagem (sem notificar ninguém) ou atualiza a que já existe. */
export async function ensureMessage(client: Client, repo: Repo, o: { channel: string; key: string; pin?: boolean; build: () => Promise<MessageEditOptions> }) {
  const ch = await client.channels.fetch(o.channel).catch(() => null);
  if (!ch || ch.type !== ChannelType.GuildText) return console.warn(`${o.key}: canal ${o.channel} indisponível`);
  const msg = await o.build();
  const saved = savedMessage(repo, o.key);
  if (saved?.channel === ch.id) {
    const old = await ch.messages.fetch(saved.message).catch(() => null);
    if (old) {
      await old.edit(msg).catch((err) => console.error(`${o.key}: editar:`, err));
      if (o.pin && !old.pinned) await old.pin().catch(() => {});
      return;
    }
  }
  const sent = await ch.send({ ...msg, flags: MessageFlags.IsComponentsV2 | MessageFlags.SuppressNotifications } as MessageCreateOptions).catch((err) => (console.error(`${o.key}: enviar:`, err), null));
  if (!sent) return;
  repo.setSetting(o.key, `${ch.id}:${sent.id}`);
  if (o.pin) await sent.pin().catch(() => console.warn(`${o.key}: sem permissão para fixar (a mensagem foi enviada sem fixar)`));
}
