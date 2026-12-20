// Ícones do Codex (assets/icons → client/public/icons em WebP 192 px, gerados por scripts/icons.ts).
// Sem o arquivo, a <img> some sozinha e fica só o texto.

import type { Drop, GearSlot, Item, MaterialId, Rarity } from "@ego/content";
import type { StatusId } from "@ego/rules";

export const iconUrl = (name: string) => `/icons/${name}.webp`;

export function icon(name: string, cls = "ico"): string {
  return `<img class="${cls}" src="${iconUrl(name)}" alt="" draggable="false" onerror="this.remove()">`;
}

export const RARITY_COLOR: Record<string, string> = { comum: "#9CA3AF", rara: "#3B82F6", epica: "#A855F7", lendaria: "#F5C542", mitica: "#22D3EE" };
export const RARITY_LABEL: Record<string, string> = { comum: "Comum", rara: "Rara", epica: "Épica", lendaria: "Lendária", mitica: "Mítica" };
export const rarityIcon = (r: Rarity | string) => `raridade-${r}`;

export const MATERIAL_ICON: Record<MaterialId, string> = {
  travas: "material-travas",
  couro: "material-couro",
  tecido: "material-tecido",
  fragmento: "fragmento",
  ascensao: "material-ascensao",
  essencia_comum: "essencia-comum",
  essencia_rara: "essencia-rara",
  essencia_epica: "essencia-epica",
  essencia_lendaria: "essencia-lendaria",
  essencia_mitica: "essencia-mitica",
};

export const slotIcon = (slot: GearSlot) => (slot === "luvas" ? "luvas-goleiro" : slot);
export const itemIcon = (it: Pick<Item, "slot">) => slotIcon(it.slot);

export function dropIcon(d: Drop): string {
  if (d.kind === "item") return itemIcon(d.item);
  if (d.kind === "coins") return "moeda-jogo";
  return MATERIAL_ICON[d.material];
}

/** Estado no token → ícone. "cansado" não é estado do motor: vem do fôlego baixo. */
export const STATUS_ICON: Partial<Record<StatusId | "cansado", string>> = {
  caido: "estado-caido",
  desequilibrado: "estado-desequilibrado",
  fora_posicao: "estado-fora-posicao",
  marcado: "estado-marcado",
  humilhado: "estado-humilhado",
  embalado: "estado-embalado",
  batido: "estado-batido",
  em_fluxo: "estado-em-fluxo",
  protegendo: "acao-proteger",
  pedindo: "bola",
  cansado: "estado-cansado",
};

/** Ação do painel → ícone. */
export const ACTION_ICON: Record<string, string> = {
  passe: "acao-passe",
  alto: "acao-passe-alto",
  espaco: "acao-corrida",
  chute: "acao-chute",
  drible: "acao-drible",
  cruzamento: "acao-cruzamento",
  cabecada: "acao-cabecada",
  proteger: "acao-proteger",
  desarme: "acao-desarme",
  marcar: "acao-marcar",
  pedir: "bola",
  repor: "acao-passe",
  ler: "acao-defesa",
  comandar: "apito",
  corrida: "acao-corrida",
  fluxo: "fluxo",
  despertar: "despertar",
  confirmar: "check-in",
};

// imagens carregadas uma vez (para desenhar em canvas no 3D)
const cache = new Map<string, HTMLImageElement>();
export function iconImage(name: string, onload: () => void): HTMLImageElement {
  let img = cache.get(name);
  if (!img) {
    img = new Image();
    img.src = iconUrl(name);
    cache.set(name, img);
  }
  if (img.complete && img.naturalWidth) queueMicrotask(onload);
  else img.addEventListener("load", onload, { once: true });
  return img;
}

