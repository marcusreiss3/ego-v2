// Giro animado das linhagens que têm vídeo próprio (assets/art/giro, feito por scripts/giro-linhagens.ts):
// a animação toca uma vez e a mensagem é editada para a imagem parada do final (personagem, nome e raridade).

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getLineage } from "@ego/content";
import { AttachmentBuilder } from "discord.js";
import sharp from "sharp";
import { RARITY_LABEL, imagem, type Cena } from "./ui";

const arquivo = (nome: string) => fileURLToPath(new URL(`../assets/art/giro/${nome}.webp`, import.meta.url));

/** Folga para o aplicativo do jogador baixar a animação; ela espera parada no último quadro enquanto isso. */
const FOLGA_MS = 4000;

export const temGiroAnimado = (lineageId: string) => existsSync(arquivo(lineageId)) && existsSync(arquivo(`${lineageId}-final`));

const ORDEM = ["comum", "rara", "epica", "lendaria", "mitica"];
/** Das linhagens tiradas, a mais rara que tem animação. */
export function melhorAnimada(ids: string[]): string | null {
  const peso = (id: string) => ORDEM.indexOf(getLineage(id)?.rarity ?? "comum");
  return ids.filter(temGiroAnimado).reduce<string | null>((a, b) => (a && peso(a) >= peso(b) ? a : b), null);
}

/** A animação, sem dizer ainda quem saiu. */
export function animacaoScene(lineageId: string): Cena {
  return { parts: [imagem("attachment://revelacao.webp", "Animação do giro: revelando a linhagem")], files: [new AttachmentBuilder(arquivo(lineageId), { name: "revelacao.webp" })] };
}

/** A imagem parada do final da animação. */
export function finalScene(lineageId: string): Cena {
  const l = getLineage(lineageId)!;
  return { parts: [imagem("attachment://linhagem-final.webp", `${l.name}, linhagem ${RARITY_LABEL[l.rarity]}`)], files: [new AttachmentBuilder(arquivo(`${lineageId}-final`), { name: "linhagem-final.webp" })] };
}

/** Mostra a animação (`editar` manda a mensagem) e espera ela acabar. Se o envio falhar, segue direto para o resultado. */
export async function tocarAnimacao(lineageId: string, editar: () => Promise<unknown>): Promise<void> {
  try {
    const { delay = [] } = await sharp(arquivo(lineageId), { animated: true }).metadata();
    const ms = delay.slice(0, -1).reduce((a, b) => a + b, 0);
    await editar();
    await new Promise((ok) => setTimeout(ok, ms + FOLGA_MS));
  } catch (err) {
    console.error(`animação do giro ${lineageId}:`, err);
  }
}
