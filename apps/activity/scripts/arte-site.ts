// Arte do portal (client/public/arte), em versões leves, a partir da arte do bot (apps/bot/assets/art):
// salas de fundo, cartas e molduras de linhagem, emblema e o jogador (homem e mulher).
// Uso (de apps/activity): node --import tsx scripts/arte-site.ts
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const de = fileURLToPath(new URL("../../bot/assets/art/", import.meta.url));
const para = fileURLToPath(new URL("../client/public/arte/", import.meta.url));
mkdirSync(para, { recursive: true });
const grava = (f: string, nome: string, r: sharp.ResizeOptions, q: number) => sharp(de + f).resize({ ...r, withoutEnlargement: true }).webp({ quality: q, alphaQuality: 95, effort: 6 }).toFile(`${para}${nome}.webp`);

const SALAS = ["corredor", "perfil", "treino", "linhagens", "giro", "vestiario", "missoes", "passe", "loja", "ranking", "campo", "estadio"];
for (const s of SALAS) await grava(`bg-${s}.webp`, `sala-${s}`, { width: 1500 }, 72);
for (const f of readdirSync(de).filter((x) => /^carta-/.test(x) && x !== "carta-verso.webp")) {
  const id = f.slice(6, -5);
  await grava(f, `carta-${id}`, { width: 560 }, 80);
  await grava(f, `mini-${id}`, { width: 160 }, 78);
}
for (const r of ["comum", "rara", "epica", "lendaria", "mitica"]) await grava(`moldura-${r}.webp`, `moldura-${r}`, { height: 720 }, 84);
await grava("carta-verso.webp", "verso", { height: 420 }, 82);
await grava("emblema-nivel.webp", "emblema", { width: 600 }, 84);
for (const p of ["camisa", "finalizacao"]) for (const v of ["", "-mulher"]) if (existsSync(`${de}pose-${p}${v}.webp`)) await grava(`pose-${p}${v}.webp`, `jogador-${p}${v}`, { height: 900 }, 84);
// cenas e poses das missões
for (const c of ["vitoria", "derrota"]) await grava(`bl-${c}.webp`, `cena-bl-${c}`, { width: 1100 }, 78);
for (const c of ["regional", "final"]) await grava(`banner-${c}.webp`, `cena-${c}`, { width: 900 }, 76);
for (const p of ["drible", "passe", "defesa", "reflexo"]) await grava(`pose-${p}.webp`, `jogador-${p}`, { height: 620 }, 84);
// desenho de cada técnica (assets/skills/<linhagem>-<técnica>.webp); as evoluções usam o mesmo
const skills = fileURLToPath(new URL("../../../assets/skills/", import.meta.url));
if (existsSync(skills)) for (const f of readdirSync(skills).filter((x) => x.endsWith(".webp"))) await sharp(skills + f).resize(640).webp({ quality: 82, effort: 6 }).toFile(`${para}skill-${f}`);
console.log(`${readdirSync(para).length} arquivos em client/public/arte`);
