// Sobe os ícones do Codex (assets/icons, só leitura) como emojis do app no Discord.
// Nome do emoji = nome do arquivo com "_" no lugar de "-" (ex.: acao-chute.png → :acao_chute:).
// Só envia os que faltam; com --update reenvia os que mudaram de nome/arquivo não é detectável, então apaga e sobe de novo.
// --trocar=<prefixo> faz isso só nos arquivos que começam com o prefixo (ex.: --trocar=escola-); os outros mantêm o ID.
// Uso: corepack pnpm --filter @ego/bot emojis [--update | --trocar=<prefixo>]
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const TOKEN = process.env.DISCORD_TOKEN;
const APP = process.env.DISCORD_CLIENT_ID;
if (!TOKEN || !APP) throw new Error("Faltam DISCORD_TOKEN e DISCORD_CLIENT_ID no .env");

const API = `https://discord.com/api/v10/applications/${APP}/emojis`;
const headers = { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" };
const src = fileURLToPath(new URL("../../../assets/icons", import.meta.url));
const update = process.argv.includes("--update");
const trocar = process.argv.find((a) => a.startsWith("--trocar="))?.slice("--trocar=".length) || null;

const emojiName = (file: string) => file.replace(/\.png$/, "").replace(/-/g, "_");

const res = await fetch(API, { headers });
if (!res.ok) throw new Error(`listar emojis: ${res.status} ${await res.text()}`);
const existing = new Map(((await res.json()) as { items: { id: string; name: string }[] }).items.map((e) => [e.name, e.id]));

let sent = 0, skipped = 0;
for (const file of readdirSync(src).filter((f) => f.endsWith(".png"))) {
  const name = emojiName(file);
  if (existing.has(name)) {
    if (!update && !(trocar && file.startsWith(trocar))) { skipped++; continue; }
    const del = await fetch(`${API}/${existing.get(name)}`, { method: "DELETE", headers });
    if (!del.ok) throw new Error(`apagar ${name}: ${del.status} ${await del.text()}`);
  }
  const png = await sharp(join(src, file)).resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
  for (let tries = 0; tries < 5; tries++) {
    const r = await fetch(API, { method: "POST", headers, body: JSON.stringify({ name, image: `data:image/png;base64,${png.toString("base64")}` }) });
    if (r.status === 429) {
      const wait = Number(((await r.json()) as { retry_after?: number }).retry_after ?? 2);
      await new Promise((ok) => setTimeout(ok, wait * 1000 + 200));
      continue;
    }
    if (!r.ok) throw new Error(`${name}: ${r.status} ${await r.text()}`);
    sent++;
    break;
  }
}
console.log(`emojis: ${sent} enviados, ${skipped} já existiam`);
