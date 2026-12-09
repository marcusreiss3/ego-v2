// Emojis do app (ícones do Codex) e peças de Components V2 (containers).

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
  type APIMessageComponentEmoji,
  type Client,
  type MessageActionRowComponentBuilder,
} from "discord.js";

// ---------- emojis ----------

const ids = new Map<string, string>();

/** Carrega os emojis do app (sobem com `corepack pnpm --filter @ego/bot emojis`). */
export async function loadEmojis(client: Client<true>) {
  const list = await client.application.emojis.fetch();
  for (const e of list.values()) if (e.name) ids.set(e.name, e.id);
  return ids.size;
}

/** Só para scripts de teste: finge que os emojis existem (ids de 19 dígitos), para medir o texto real das telas. */
export function fakeEmojis(names: string[]) {
  for (const n of names) ids.set(n.replace(/-/g, "_"), "1234567890123456789");
}

const key = (icon: string) => icon.replace(/-/g, "_");

/** Emoji no texto: `e("acao-chute")` → <:acao_chute:123>. Sem o emoji, vazio. */
export function e(icon: string): string {
  const id = ids.get(key(icon));
  return id ? `<:${key(icon)}:${id}>` : "";
}

/** Emoji para botão/menu. */
export function emo(icon: string): APIMessageComponentEmoji | undefined {
  const id = ids.get(key(icon));
  return id ? { id, name: key(icon) } : undefined;
}

/** Imagem do emoji (miniatura de seção). */
export function emojiUrl(icon: string): string | null {
  const id = ids.get(key(icon));
  return id ? `https://cdn.discordapp.com/emojis/${id}.png?size=128` : null;
}

// ---------- cores e textos ----------

export const RARITY_COLOR: Record<string, number> = { comum: 0x9ca3af, rara: 0x3b82f6, epica: 0xa855f7, lendaria: 0xf5c542, mitica: 0x22d3ee };
export const RARITY_LABEL: Record<string, string> = { comum: "Comum", rara: "Rara", epica: "Épica", lendaria: "Lendária", mitica: "Mítica" };
export const BRAND = 0x3b6cff;
export const OK = 0x4ade80;
export const BAD = 0xff4d5e;

export const rar = (r: string) => `${e(`raridade-${r}`)} ${RARITY_LABEL[r] ?? r}`;

/** Barra de progresso em texto. */
export function bar(value: number, max: number, size = 12): string {
  const k = max > 0 ? Math.max(0, Math.min(size, Math.round((value / max) * size))) : 0;
  return "▰".repeat(k) + "▱".repeat(size - k);
}

export const num = (n: number) => n.toLocaleString("pt-BR");

// ---------- Components V2 ----------

export type Part = TextDisplayBuilder | SectionBuilder | SeparatorBuilder | MediaGalleryBuilder | ActionRowBuilder<MessageActionRowComponentBuilder>;

/** Imagens em galeria (URL ou `attachment://arquivo`). */
export function gallery(...urls: string[]): MediaGalleryBuilder {
  return new MediaGalleryBuilder().addItems(...urls.map((u) => new MediaGalleryItemBuilder().setURL(u)));
}

export const text = (md: string) => new TextDisplayBuilder().setContent(md);
export const sep = (big = false) => new SeparatorBuilder().setDivider(true).setSpacing(big ? SeparatorSpacingSize.Large : SeparatorSpacingSize.Small);

/** Texto com miniatura à direita (ícone, avatar). */
export function section(md: string, thumb: string | null): TextDisplayBuilder | SectionBuilder {
  if (!thumb) return text(md);
  return new SectionBuilder().addTextDisplayComponents(text(md)).setThumbnailAccessory(new ThumbnailBuilder().setURL(thumb));
}

/** Texto com botão à direita. */
export function sectionBtn(md: string, button: ButtonBuilder): SectionBuilder {
  return new SectionBuilder().addTextDisplayComponents(text(md)).setButtonAccessory(button);
}

export function btn(id: string, label: string, opts: { style?: ButtonStyle; icon?: string; disabled?: boolean } = {}): ButtonBuilder {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(opts.style ?? ButtonStyle.Secondary).setDisabled(!!opts.disabled);
  const em = opts.icon ? emo(opts.icon) : undefined;
  if (em) b.setEmoji(em);
  return b;
}

export const row = (...items: (ButtonBuilder | StringSelectMenuBuilder)[]) => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...items);

export function select(id: string, placeholder: string, options: { label: string; value: string; description?: string; icon?: string; default?: boolean }[]): StringSelectMenuBuilder {
  return new StringSelectMenuBuilder()
    .setCustomId(id)
    .setPlaceholder(placeholder)
    .addOptions(
      options.slice(0, 25).map((o) => {
        const em = o.icon ? emo(o.icon) : undefined;
        return { label: o.label.slice(0, 100), value: o.value, description: o.description?.slice(0, 100), emoji: em, default: o.default };
      }),
    );
}

export function card(color: number, parts: Part[]): ContainerBuilder {
  const c = new ContainerBuilder().setAccentColor(color);
  for (const p of parts) {
    if (p instanceof TextDisplayBuilder) c.addTextDisplayComponents(p);
    else if (p instanceof SectionBuilder) c.addSectionComponents(p);
    else if (p instanceof SeparatorBuilder) c.addSeparatorComponents(p);
    else if (p instanceof MediaGalleryBuilder) c.addMediaGalleryComponents(p);
    else c.addActionRowComponents(p);
  }
  return c;
}

/** Mensagem em Components V2 (com o container e, opcionalmente, botões fora dele). */
export function view(container: ContainerBuilder, opts: { ephemeral?: boolean; rows?: ActionRowBuilder<MessageActionRowComponentBuilder>[] } = {}) {
  const flags = opts.ephemeral ? MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral : MessageFlags.IsComponentsV2;
  return { components: [container, ...(opts.rows ?? [])], flags } as const;
}

/** Versão para editar mensagem (sem a flag de efêmera). */
export function edit(container: ContainerBuilder, rows: ActionRowBuilder<MessageActionRowComponentBuilder>[] = []) {
  return { components: [container, ...rows], flags: MessageFlags.IsComponentsV2 } as const;
}

export function notice(md: string, color = BAD) {
  return view(card(color, [text(md)]), { ephemeral: true });
}

export { ButtonStyle };
