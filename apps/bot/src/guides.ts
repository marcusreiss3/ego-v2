// Links do bot para a central de Guias do portal (aba Guias do site). O endereço público é o que a Activity
// guarda ao receber acesso pelo túnel (setting "public_url"), o mesmo do /site.

import { getGuide, guideUrl } from "@ego/content";
import type { Repo } from "@ego/db";
import { ButtonBuilder, ButtonStyle } from "discord.js";
import { emo } from "./ui";

/** Endereço público do portal, ou null quando só existe localhost (link inútil para os jogadores). */
export function publicBase(repo: Repo): string | null {
  const base = repo.getSetting("public_url");
  return base && !base.includes("localhost") ? base : null;
}

/** Link do guia (sem endereço público, null). */
export function guideLink(repo: Repo, slug?: string): string | null {
  const base = publicBase(repo);
  return base ? guideUrl(base, slug) : null;
}

/** Botão de link para o guia ("Guia: <título>"), ou null sem endereço público. */
export function guideButton(repo: Repo, slug: string, label?: string): ButtonBuilder | null {
  const url = guideLink(repo, slug);
  if (!url) return null;
  const b = new ButtonBuilder()
    .setStyle(ButtonStyle.Link)
    .setURL(url)
    .setLabel((label ?? `Guia: ${getGuide(slug)?.title ?? "Guias"}`).slice(0, 80));
  const em = emo("missao");
  if (em) b.setEmoji(em);
  return b;
}

/** "Mais detalhes no guia X" em markdown (link clicável), ou o nome do guia sem link. */
export function guideMd(repo: Repo, slug: string): string {
  const g = getGuide(slug);
  const url = guideLink(repo, slug);
  const name = g?.title ?? "Guias";
  return url ? `[${name}](${url})` : `**${name}** (aba Guias do **/site**)`;
}
