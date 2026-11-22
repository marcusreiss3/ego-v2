// Gera cópias leves (128 px, WebP) dos ícones do Codex para a Activity.
// Só LÊ assets/icons/ (pasta do Codex, nunca editada) e escreve em client/public/icons/.
// Uso: corepack pnpm --filter @ego/activity icons
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const src = fileURLToPath(new URL("../../../assets/icons", import.meta.url));
const out = fileURLToPath(new URL("../client/public/icons", import.meta.url));
mkdirSync(out, { recursive: true });

const files = readdirSync(src).filter((f) => f.endsWith(".png"));
const names: string[] = [];
let skipped = 0;
for (const f of files) {
  const name = f.replace(/\.png$/, "");
  const dest = join(out, `${name}.webp`);
  names.push(name);
  try {
    if (statSync(dest).mtimeMs >= statSync(join(src, f)).mtimeMs) { skipped++; continue; }
  } catch { /* ainda não existe */ }
  await sharp(join(src, f)).resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 88, alphaQuality: 100 }).toFile(dest);
}
// lista do que existe, para o cliente cair no texto quando faltar ícone
writeFileSync(join(out, "icons.json"), JSON.stringify(names.sort()));
console.log(`${names.length} ícones (${names.length - skipped} gerados, ${skipped} já em dia) → ${out}`);
