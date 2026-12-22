// Emojis do app (ícones do Codex) e peças de Components V2 (containers).

import {
  ActionRowBuilder,
  AttachmentBuilder,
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
  type ChatInputCommandInteraction,
  type Client,
  type Message,
  type MessageActionRowComponentBuilder,
  type MessageComponentInteraction,
} from "discord.js";

// ---------- emojis ----------

const ids = new Map<string, string>();

/** Carrega os emojis do app (sobem com `corepack pnpm --filter @ego/bot emojis`). */
export async function loadEmojis(client: Client<true>) {
  const list = await client.application.emojis.fetch();
  for (const e of list.values()) if (e.name) ids.set(e.name, e.id);
  return ids.size;
}

/** Para scripts que falam com a API REST sem gateway: registra os emojis do app já listados. */
export function setEmojis(list: { id: string; name: string | null }[]) {
  for (const x of list) if (x.name) ids.set(x.name, x.id);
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

/** Ícone do projeto no texto; se o emoji ainda não subiu, o genérico. */
export const ou = (icon: string, generico: string) => e(icon) || generico;
/** O mesmo, para `setEmoji`. */
export const emoOu = (icon: string, generico: string): APIMessageComponentEmoji | string => emo(icon) ?? generico;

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
  // attachments vazio: a imagem da tela anterior não fica pendurada na mensagem
  return { components: [container, ...rows], attachments: [] as never[], flags: MessageFlags.IsComponentsV2 } as const;
}

export function notice(md: string, color = BAD) {
  return view(card(color, [text(md)]), { ephemeral: true });
}

// ---------- telas com imagem ----------

/** Tela pronta para enviar: container + a imagem que ele mostra. */
export interface Cena {
  parts: Part[];
  files: AttachmentBuilder[];
  /** A imagem passou do prazo: a mesma tela com ela, quando ficar pronta (`null` se o desenho falhou). */
  depois?: Promise<Cena | null>;
}

const PRAZO_MS = 9000;

/** Imagem com texto alternativo (leitor de tela e quem está com imagens desligadas). */
export function imagem(url: string, alt: string): MediaGalleryBuilder {
  return new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(url).setDescription(alt.slice(0, 1000)));
}

/**
 * Desenha a imagem e monta a tela com ela. Se o desenho falhar ou demorar, `montar` recebe `undefined` e devolve a
 * versão em texto: o jogador nunca fica sem a tela. Se só demorou, a tela com imagem chega em `depois`.
 */
export async function comArte(nome: string, alt: string, desenhar: () => Promise<Buffer | Buffer[]>, montar: (art?: Part) => Part[]): Promise<Cena> {
  const comImagem = (pronto: Buffer | Buffer[]): Cena => {
    const files = (Array.isArray(pronto) ? pronto : [pronto]).map((b, i) => new AttachmentBuilder(b, { name: i ? `${nome}-${i + 1}.webp` : `${nome}.webp` }));
    const galerias = files.map((f, i) => imagem(`attachment://${f.name}`, i ? `${alt} (parte ${i + 1})` : alt));
    // a tela só conhece a primeira imagem; as outras entram logo abaixo dela
    return { parts: montar(galerias[0]).flatMap((p) => (p === galerias[0] ? galerias : [p])), files };
  };
  const falhou = (err: unknown) => console.error(`imagem ${nome}:`, err);
  let prazo: NodeJS.Timeout | undefined;
  try {
    const desenho = desenhar();
    const pronto = await Promise.race([desenho, new Promise<null>((ok) => (prazo = setTimeout(() => ok(null), PRAZO_MS)))]);
    if (pronto) return comImagem(pronto);
    console.warn(`imagem ${nome}: demorou demais, foi em texto`);
    return { parts: montar(undefined), files: [], depois: desenho.then(comImagem).catch((err) => (falhou(err), null)) };
  } catch (err) {
    falhou(err);
    return { parts: montar(undefined), files: [] };
  } finally {
    clearTimeout(prazo);
  }
}

type Linhas = ActionRowBuilder<MessageActionRowComponentBuilder>[];
/** Mensagem nova com a cena. */
export const cenaNova = (color: number, c: Cena, opts: { ephemeral?: boolean; rows?: Linhas } = {}) => ({ ...view(card(color, c.parts), opts), files: c.files });
/** Edição de mensagem com a cena (troca a imagem antiga). */
export const cenaEdit = (color: number, c: Cena, rows: Linhas = []) => ({ ...edit(card(color, c.parts), rows), files: c.files });

/** Textos e botões de uma mensagem: diz se ela ainda mostra a mesma tela (endereço de imagem muda sozinho e fica de fora). */
function assinatura(m: Message): string {
  const out: string[] = [];
  JSON.stringify(m.components.map((c) => c.toJSON()), (k, v) => {
    if (k === "content" || k === "custom_id") out.push(String(v));
    return v;
  });
  return out.join("\n");
}

/** Edita a resposta (já adiada) com a cena. Se a imagem atrasou, troca o texto por ela depois, sem segurar quem chamou. */
export async function responder(i: ChatInputCommandInteraction | MessageComponentInteraction, color: number, cena: Cena, rows?: Linhas) {
  const msg = await i.editReply(cenaEdit(color, cena, rows));
  void cena.depois
    ?.then(async (pronta) => {
      // o jogador pode ter ido para outra tela nesta mesma mensagem: aí fica como está
      if (pronta && assinatura(await i.fetchReply()) === assinatura(msg)) await i.editReply(cenaEdit(color, pronta, rows));
    })
    .catch((err) => console.error("imagem atrasada:", err));
  return msg;
}

/** Avisa o Discord que a resposta vem (ele só espera 3 s). Chame antes de ir ao banco; depois, `editReply`. */
export async function adiar(i: ChatInputCommandInteraction | MessageComponentInteraction, opts: { publico?: boolean; noLugar?: boolean } = {}) {
  if (i.deferred || i.replied) return;
  if (i.isMessageComponent() && (opts.noLugar || i.message.flags.has(MessageFlags.Ephemeral))) await i.deferUpdate();
  else await i.deferReply(opts.publico ? {} : { flags: MessageFlags.Ephemeral });
}

/**
 * Responde com uma cena. Adia antes de desenhar, para nunca passar dos 3 s do Discord. Botão em painel privado
 * atualiza no lugar; em mensagem pública abre um painel só de quem clicou (`noLugar` força a atualização).
 */
export async function mostrar(i: ChatInputCommandInteraction | MessageComponentInteraction, color: number, cena: () => Cena | Promise<Cena>, opts: { publico?: boolean; noLugar?: boolean; rows?: Linhas } = {}) {
  await adiar(i, opts);
  return responder(i, color, await cena(), opts.rows);
}

export { ButtonStyle };
