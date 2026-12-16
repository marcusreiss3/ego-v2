// Prepara as animações de giro das linhagens (assets/art/giro) a partir de previas/giro:
//  <id>.webp        animação (WebP animado: cor cheia e abaixo dos 10 MB do Discord; em GIF passaria de 60 MB)
//  <id>-final.webp  último quadro do vídeo, em 1280x720, que fica no lugar da animação
// O último quadro da animação é esticado para ela não recomeçar antes da troca. Os quadros não são recomprimidos.
// Uso (de apps/bot, com o ffmpeg instalado): node --import tsx scripts/giro-linhagens.ts
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getLineage } from "@ego/content";
import sharp from "sharp";

const DE = fileURLToPath(new URL("../../../previas/giro/", import.meta.url));
const PARA = fileURLToPath(new URL("../assets/art/giro/", import.meta.url));
const ESPERA_MS = 30_000;
const LIMITE = 10 * 1024 * 1024;

/** Muda só a duração do último quadro (bloco ANMF do WebP), sem tocar na imagem. */
function esticarFim(webp: Buffer): Buffer {
  const out = Buffer.from(webp);
  let ultimo = -1;
  for (let p = 12; p + 8 <= out.length; ) {
    const tam = out.readUInt32LE(p + 4);
    if (out.toString("latin1", p, p + 4) === "ANMF") ultimo = p + 8;
    p += 8 + tam + (tam & 1);
  }
  if (ultimo < 0) throw new Error("não é um WebP animado");
  out.writeUIntLE(ESPERA_MS, ultimo + 12, 3);
  return out;
}

mkdirSync(PARA, { recursive: true });
for (const f of readdirSync(DE).filter((x) => x.endsWith(".mp4"))) {
  const id = basename(f, ".mp4");
  if (!getLineage(id)) throw new Error(`${id} não é uma linhagem`);
  const anim = esticarFim(readFileSync(join(DE, `${id}.webp`)));
  if (anim.length > LIMITE) throw new Error(`${id}.webp passa de 10 MB`);
  writeFileSync(join(PARA, `${id}.webp`), anim);
  const quadro = execFileSync("ffmpeg", ["-v", "error", "-sseof", "-0.5", "-i", join(DE, f), "-vf", "reverse", "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 1 << 26 });
  const fim = await sharp(quadro).webp({ quality: 94, effort: 6, smartSubsample: true }).toFile(join(PARA, `${id}-final.webp`));
  console.log(`${id}: animação ${(anim.length / 1048576).toFixed(1)} MB · final ${fim.width}x${fim.height} ${(fim.size / 1024).toFixed(0)} KB`);
}
