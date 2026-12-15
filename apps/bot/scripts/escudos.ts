// Brasões das escolas dos Jogos Regionais e o selo "VS" do cronograma, desenhados em SVG (originais, sem clube real)
// no estilo dos ícones do projeto: contorno azul-marinho grosso, sombreado duro, um brilho branco e friso dourado.
// Saem em assets/icons/escola-<id>.png e assets/icons/confronto-vs.png (o emoji sobe com `pnpm emojis`, a
// Activity copia com `pnpm icons`). Uso: node --import tsx scripts/escudos.ts
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { REGIONAL_TEAMS } from "@ego/content";

const out = (f: string) => fileURLToPath(new URL(`../../../assets/icons/${f}`, import.meta.url));
const NAVY = "#0A0F24";
const GOLD = "#F5C542";
const OFF = "#F0F0F0";
const S = 512;

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
function shade(c: string, k: number): string {
  const n = parseInt(c.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Contornos de escudo (todos em 512×512, centrados). */
const SHIELD: Record<string, string> = {
  heater: "M256,40 L440,92 Q446,300 256,472 Q66,300 72,92 Z",
  round: "M256,44 Q430,44 436,120 Q446,330 256,470 Q66,330 76,120 Q82,44 256,44 Z",
  badge: "M256,40 A216,216 0 1 1 255.9,40 Z",
  hexa: "M256,36 L446,140 L446,352 L256,476 L66,352 L66,140 Z",
  french: "M80,52 L432,52 L432,250 Q432,400 256,472 Q80,400 80,250 Z",
};

/** Símbolo de cada escola (desenhado em off-white com contorno, sobre o escudo). */
function symbol(id: string, ink: string): string {
  const st = `fill="${ink}" stroke="${NAVY}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"`;
  switch (id) {
    case "akudo": // raio
      return `<path d="M290,108 L176,272 L250,272 L214,408 L340,226 L264,226 L306,108 Z" ${st}/>`;
    case "aomori": // floco de neve
      return `<g>${[0, 60, 120]
        .map((a) => `<g transform="rotate(${a} 256 262)"><rect x="240" y="124" width="32" height="276" rx="14" fill="${ink}" stroke="${NAVY}" stroke-width="12"/><path d="M208,160 L256,196 L304,160 M208,364 L256,328 L304,364" fill="none" stroke="${NAVY}" stroke-width="30"/><path d="M208,160 L256,196 L304,160 M208,364 L256,328 L304,364" fill="none" stroke="${ink}" stroke-width="14"/></g>`)
        .join("")}<circle cx="256" cy="262" r="34" fill="${ink}" stroke="${NAVY}" stroke-width="12"/></g>`;
    case "ichigan": // uma estrela grande e uma bola no centro
      return `<path d="M256,104 L296,212 L410,214 L320,284 L352,396 L256,330 L160,396 L192,284 L102,214 L216,212 Z" ${st}/><circle cx="256" cy="262" r="40" fill="${NAVY}"/><circle cx="256" cy="262" r="28" fill="${GOLD}"/>`;
    case "hakuho": // asas de garça (disciplina)
      return `<path d="M256,330 Q200,250 96,214 Q150,300 236,352 Z" ${st}/><path d="M256,330 Q312,250 416,214 Q362,300 276,352 Z" ${st}/><path d="M256,128 Q290,180 256,350 Q222,180 256,128 Z" ${st}/><path d="M150,396 L362,396" stroke="${NAVY}" stroke-width="26" stroke-linecap="round"/><path d="M150,396 L362,396" stroke="${ink}" stroke-width="12" stroke-linecap="round"/>`;
    case "daruma": // boneco daruma
      return `<path d="M256,118 Q372,118 376,266 Q378,404 256,408 Q134,404 136,266 Q140,118 256,118 Z" ${st}/><path d="M184,226 Q256,170 328,226 Q330,300 256,312 Q182,300 184,226 Z" fill="${shade(ink, -0.06)}" stroke="${NAVY}" stroke-width="10"/><circle cx="226" cy="246" r="16" fill="${NAVY}"/><circle cx="286" cy="246" r="16" fill="#FFFFFF" stroke="${NAVY}" stroke-width="8"/><path d="M236,282 Q256,294 276,282" fill="none" stroke="${NAVY}" stroke-width="9" stroke-linecap="round"/>`;
    case "kanau": // cometa (sonho)
      return `<path d="M120,380 Q210,260 330,170 Q262,280 186,392 Z" ${st}/><path d="M168,404 Q258,300 360,226 Q300,320 226,412 Z" ${st}/><path d="M340,104 L362,160 L420,164 L374,200 L390,256 L340,224 L290,256 L306,200 L260,164 L318,160 Z" ${st}/>`;
    case "ikarigaoka": // colina com bandeira
      return `<path d="M88,388 L196,216 L246,290 L312,170 L424,388 Z" ${st}/><path d="M196,216 L222,258 L208,272 L184,254 Z M312,170 L346,230 L326,246 L298,226 Z" fill="#FFFFFF" opacity="0.85"/><path d="M312,170 L312,96" stroke="${NAVY}" stroke-width="22" stroke-linecap="round"/><path d="M312,170 L312,96" stroke="${ink}" stroke-width="9" stroke-linecap="round"/><path d="M314,98 L382,118 L314,142 Z" fill="${GOLD}" stroke="${NAVY}" stroke-width="10" stroke-linejoin="round"/>`;
    case "matsukaze": // pinheiro e vento
      return `<path d="M256,98 L330,206 L294,206 L360,300 L314,300 L380,392 L132,392 L198,300 L152,300 L218,206 L182,206 Z" ${st}/><rect x="236" y="384" width="40" height="44" rx="6" fill="${shade(ink, -0.35)}" stroke="${NAVY}" stroke-width="10"/><path d="M92,250 Q150,226 196,250 M70,310 Q120,290 160,306" fill="none" stroke="${NAVY}" stroke-width="24" stroke-linecap="round"/><path d="M92,250 Q150,226 196,250 M70,310 Q120,290 160,306" fill="none" stroke="#7FF3E8" stroke-width="10" stroke-linecap="round"/>`;
    default:
      return "";
  }
}

const KIND: Record<string, keyof typeof SHIELD> = { akudo: "heater", aomori: "round", ichigan: "badge", hakuho: "hexa", daruma: "badge", kanau: "french", ikarigaoka: "heater", matsukaze: "round" };

function crestSvg(id: string, color: string): string {
  const shape = SHIELD[KIND[id] ?? "heater"];
  const light = id === "hakuho";
  const base = light ? "#DCE3EE" : color;
  const ink = light ? "#1F4FBF" : OFF;
  return `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${shade(base, 0.25)}"/><stop offset="0.55" stop-color="${base}"/><stop offset="1" stop-color="${shade(base, -0.45)}"/></linearGradient>
    <clipPath id="c"><path d="${shape}"/></clipPath>
  </defs>
  <path d="${shape}" fill="${NAVY}" transform="translate(0 10)"/>
  <path d="${shape}" fill="url(#g)"/>
  <g clip-path="url(#c)">
    <path d="M0,330 L512,250 L512,512 L0,512 Z" fill="${NAVY}" opacity="0.18"/>
    <path d="M70,40 L190,40 L60,300 L20,300 Z" fill="#FFFFFF" opacity="0.28"/>
    <path d="M210,40 L236,40 L106,300 L80,300 Z" fill="#FFFFFF" opacity="0.18"/>
  </g>
  <path d="${shape}" fill="none" stroke="${GOLD}" stroke-width="14" transform="translate(256 256) scale(0.88) translate(-256 -256)"/>
  <path d="${shape}" fill="none" stroke="${NAVY}" stroke-width="16"/>
  ${symbol(id, ink)}
</svg>`;
}

/** Selo "VS" laranja (como nos cronogramas de liga). */
const vsSvg = `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB547"/><stop offset="0.6" stop-color="#FF8A1F"/><stop offset="1" stop-color="#D45A00"/></linearGradient></defs>
  <rect x="44" y="64" width="424" height="392" rx="70" fill="${NAVY}" transform="translate(0 12)"/>
  <rect x="44" y="64" width="424" height="392" rx="70" fill="url(#v)" stroke="${NAVY}" stroke-width="18"/>
  <path d="M90,100 L250,100 L150,240 L80,240 Z" fill="#FFFFFF" opacity="0.3"/>
  <path d="M104,150 L170,150 L214,302 L258,150 L322,150 L250,372 L176,372 Z" fill="${OFF}" stroke="${NAVY}" stroke-width="16" stroke-linejoin="round"/>
  <path d="M420,176 Q420,148 380,148 L332,148 Q296,148 296,196 Q296,236 344,246 L370,252 Q384,256 384,270 Q384,286 362,286 L300,286 L300,346 L372,346 Q436,346 436,272 Q436,222 382,212 L360,208 Q350,206 350,196 Q350,186 364,186 L420,186 Z" fill="${OFF}" stroke="${NAVY}" stroke-width="16" stroke-linejoin="round" transform="translate(-10 26) scale(0.92)"/>
</svg>`;

// Os escudos atuais são arte do Codex (scripts/recortar-cartas.ts). Os desenhados aqui só voltam com --antigos.
if (process.argv.includes("--antigos")) for (const t of REGIONAL_TEAMS) {
  const png = await sharp(Buffer.from(crestSvg(t.id, hex(t.color)))).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(out(`escola-${t.id}.png`), png);
  console.log(`brasão: escola-${t.id}.png`);
}
writeFileSync(out("confronto-vs.png"), await sharp(Buffer.from(vsSvg)).png({ compressionLevel: 9 }).toBuffer());
console.log("selo: confronto-vs.png");
