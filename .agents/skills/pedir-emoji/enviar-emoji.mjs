// Sobe arte avulsa como EMOJI DE APLICACAO do bot e imprime as linhas prontas para colar no mapa de emojis.
//
//   node --env-file=.env .claude/skills/pedir-emoji/enviar-emoji.mjs "pasta/fogo.png=atributo_fogo" ... [--delay=6000] [--force] [--seco]
//
// Emoji de aplicacao vale em qualquer servidor onde o bot esteja e nao gasta vaga da guilda. Limite: 2000 por app,
// 256 KB por arquivo: a arte e' reduzida a 128 px (ou menos, ate' caber) antes de subir.
// --force  apaga o emoji de mesmo nome e sobe de novo (o ID muda: troque no codigo)
// --seco   so' confere arquivos e nomes, sem enviar
// --delay  espera entre um envio e outro (padrao 6000 ms: um envio a cada 6 s)
// O id da aplicacao sai do proprio token (GET /applications/@me): nada fica escrito aqui.
// Usa `sharp` do node_modules do projeto (ou de NODE_PATH).
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const API = "https://discord.com/api/v10";
const LIMITE_BYTES = 256 * 1024;
const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const SECO = args.includes("--seco");
const DELAY_MS = Number(args.find((a) => a.startsWith("--delay="))?.slice(8)) || 6000;
const TOKEN = process.env.DISCORD_BOT_TOKEN;

const require = createRequire(path.join(process.cwd(), "package.json"));
let sharp;
try { sharp = require("sharp"); } catch { console.error("sharp nao encontrado: instale no projeto ou rode com NODE_PATH=<outro projeto>/node_modules"); process.exit(1); }

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(metodo, rota, corpo) {
  for (let tentativa = 0; ; tentativa++) {
    const res = await fetch(`${API}${rota}`, {
      method: metodo,
      headers: { Authorization: `Bot ${TOKEN}`, "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    if (res.status === 429 && tentativa < 5) {
      const info = await res.json().catch(() => ({}));
      const espera = Math.ceil((info.retry_after ?? 2) * 1000) + 250;
      console.warn(`  429: esperando ${espera} ms`);
      await dormir(espera);
      continue;
    }
    return res;
  }
}

async function arte(arquivo) {
  const original = readFileSync(arquivo);
  for (const lado of [128, 96, 64]) {
    const png = await sharp(original).resize(lado, lado, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
    if (png.byteLength <= LIMITE_BYTES) return png.toString("base64");
  }
  throw new Error(`${arquivo}: nao coube em 256 KB nem a 64 px`);
}

const pares = args.filter((a) => !a.startsWith("--")).map((a) => {
  const corte = a.lastIndexOf("=");
  if (corte < 1) throw new Error(`argumento invalido: ${a} (use "arquivo.png=nome_do_emoji")`);
  return { arquivo: a.slice(0, corte), nome: a.slice(corte + 1) };
});
if (!pares.length) { console.error('uso: node --env-file=.env enviar-emoji.mjs "arquivo.png=nome" ... [--delay=6000] [--force] [--seco]'); process.exit(1); }
const ruins = pares.filter((p) => !/^[a-zA-Z0-9_]{2,32}$/.test(p.nome) || !existsSync(p.arquivo));
if (ruins.length) {
  for (const p of ruins) console.error(`  ${p.nome}: ${existsSync(p.arquivo) ? "nome invalido (2-32 letras, numeros ou _)" : `arquivo nao existe: ${p.arquivo}`}`);
  process.exit(1);
}
if (SECO) { for (const p of pares) console.log(`ok  ${p.nome} <- ${p.arquivo}`); process.exit(0); }
if (!TOKEN) { console.error("falta DISCORD_BOT_TOKEN (rode com node --env-file=.env)"); process.exit(1); }

const eu = await api("GET", "/applications/@me");
if (!eu.ok) { console.error(`nao achei a aplicacao: ${eu.status} ${await eu.text()}`); process.exit(1); }
const APP_ID = (await eu.json()).id;
const lista = await api("GET", `/applications/${APP_ID}/emojis`);
if (!lista.ok) { console.error(`falha ao listar emojis: ${lista.status} ${await lista.text()}`); process.exit(1); }
const existentes = new Map(((await lista.json()).items ?? []).map((e) => [e.name, e.id]));

const linhas = [];
for (const [i, p] of pares.entries()) {
  if (existentes.has(p.nome)) {
    if (!FORCE) { console.log(`ja existe ${p.nome} (${existentes.get(p.nome)}): pulei (use --force para trocar)`); linhas.push(`  ${p.nome}: "<:${p.nome}:${existentes.get(p.nome)}>",`); continue; }
    const del = await api("DELETE", `/applications/${APP_ID}/emojis/${existentes.get(p.nome)}`);
    if (!del.ok) { console.error(`  nao apaguei ${p.nome}: ${del.status}`); continue; }
  }
  const res = await api("POST", `/applications/${APP_ID}/emojis`, { name: p.nome, image: `data:image/png;base64,${await arte(p.arquivo)}` });
  if (!res.ok) { console.error(`  falhou ${p.nome}: ${res.status} ${await res.text()}`); continue; }
  const e = await res.json();
  console.log(`subiu ${p.nome} -> ${e.id}`);
  linhas.push(`  ${p.nome}: "<:${p.nome}:${e.id}>",`);
  if (i < pares.length - 1) await dormir(DELAY_MS);
}
console.log("\nPara o mapa de emojis:\n" + linhas.join("\n"));
