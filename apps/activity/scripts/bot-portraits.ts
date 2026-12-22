// Retratos dos bots das escolas (Jogos Regionais), do Cinco do Mundo e do Sub-20 (Blue Lock): personagens originais em estilo anime de futebol, desenhados em
// SVG a partir do `look` de cada bot (cabelo, pele, olhos, detalhe) com a camisa e a cor da escola.
// Os do Blue Lock são arte do Codex: retrato que já existe fica como está; `--refazer` desenha todos de novo.
// Saem em client/public/bots/<id>.webp (256 px). Uso: node --import tsx scripts/bot-portraits.ts
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BL_BOTS, SCHOOL_BOTS, blTeam, getRegionalTeam, type SchoolBot } from "@ego/content";

const OUT = fileURLToPath(new URL("../client/public/bots/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const NAVY = "#0A0F24";
const SKIN = ["#F6D2B4", "#EDBE98", "#D9A17A", "#B97E58", "#8A5638"];
const S = 256;

function shade(c: string, k: number): string {
  const n = parseInt(c.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/** Cabelo: camada de trás (atrás do rosto) e franja (na frente). Rosto ocupa x 82–174, y 62–190. */
function hair(style: number, c: string): { back: string; front: string } {
  const hi = shade(c, 0.35);
  const st = `fill="${c}" stroke="${NAVY}" stroke-width="5" stroke-linejoin="round"`;
  const shine = (d: string) => `<path d="${d}" fill="${hi}" opacity="0.55"/>`;
  switch (style) {
    case 0: // espetado
      return {
        back: `<path d="M70,128 L60,92 L84,84 L78,52 L108,60 L118,28 L140,52 L160,26 L170,58 L198,50 L190,84 L204,96 L188,128 Z" ${st}/>`,
        front: `<path d="M80,112 L90,78 L104,96 L114,70 L128,94 L142,68 L152,94 L166,74 L176,112 L176,84 Q128,50 80,84 Z" ${st}/>${shine("M112,62 L122,56 L116,80 Z")}`,
      };
    case 1: // franja reta
      return {
        back: `<path d="M74,150 Q66,64 128,54 Q190,64 182,150 L170,150 L170,100 L86,100 L86,150 Z" ${st}/>`,
        front: `<path d="M80,106 Q78,62 128,58 Q178,62 176,106 L166,104 L160,90 L150,104 L138,92 L128,106 L116,92 L104,104 L96,90 L88,106 Z" ${st}/>${shine("M100,70 Q128,60 150,68 L146,74 Q126,68 104,76 Z")}`,
      };
    case 2: // de lado
      return {
        back: `<path d="M74,140 Q66,60 130,52 Q194,58 184,140 L172,140 L172,96 L84,96 Z" ${st}/>`,
        front: `<path d="M80,108 Q76,58 132,56 Q182,60 178,96 Q150,84 124,104 Q104,120 82,126 Z" ${st}/>${shine("M112,66 Q140,60 162,70 L156,76 Q136,68 116,74 Z")}`,
      };
    case 3: // curto
      return {
        back: `<path d="M78,118 Q72,60 128,56 Q184,60 178,118 Z" ${st}/>`,
        front: `<path d="M82,104 Q80,64 128,60 Q176,64 174,104 Q166,86 150,84 Q128,74 106,84 Q90,86 82,104 Z" ${st}/>${shine("M108,68 Q128,62 146,68 L142,72 Q128,68 112,72 Z")}`,
      };
    case 4: // bagunçado
      return {
        back: `<path d="M68,138 Q58,104 76,90 Q66,60 98,58 Q108,34 136,46 Q164,32 176,60 Q204,66 190,98 Q202,116 188,138 Z" ${st}/>`,
        front: `<path d="M80,110 Q74,82 92,74 Q100,56 124,62 Q140,50 158,64 Q178,70 176,110 Q168,92 156,96 Q150,82 138,92 Q126,80 116,94 Q104,84 96,98 Q86,94 80,110 Z" ${st}/>${shine("M100,70 Q116,62 126,68 L120,74 Q110,70 102,76 Z")}`,
      };
    case 5: // pra trás, com mechas
      return {
        back: `<path d="M76,124 Q70,56 128,48 Q186,56 180,124 Z" ${st}/>`,
        front: `<path d="M84,96 Q82,58 128,52 Q174,58 172,96 Q150,74 128,78 Q106,74 84,96 Z" ${st}/><path d="M118,54 Q100,30 86,36 Q104,40 112,58 Z M140,52 Q152,26 172,30 Q154,38 148,58 Z" ${st}/>${shine("M108,62 Q128,56 148,62 L144,66 Q128,62 112,66 Z")}`,
      };
    case 6: // raspado
      return {
        back: ``,
        front: `<path d="M84,100 Q82,62 128,58 Q174,62 172,100 Q150,82 128,82 Q106,82 84,100 Z" fill="${c}" opacity="0.9" stroke="${NAVY}" stroke-width="4"/>`,
      };
    default: // comprido
      return {
        back: `<path d="M70,206 Q56,120 74,82 Q92,48 128,48 Q164,48 182,82 Q200,120 186,206 L166,206 L166,110 L90,110 L90,206 Z" ${st}/>`,
        front: `<path d="M80,124 Q76,62 128,56 Q180,62 176,124 Q168,94 148,82 Q138,74 128,90 Q118,74 108,82 Q88,94 80,124 Z" ${st}/>${shine("M104,68 Q120,60 128,66 L122,72 Q114,68 106,74 Z")}`,
      };
  }
}

function eyes(color: string): string {
  const one = (x: number, flip: number) => `
    <path d="M${x - 15},128 Q${x},${114} ${x + 15},128 Q${x},${136} ${x - 15},128 Z" fill="#FFFFFF" stroke="${NAVY}" stroke-width="3"/>
    <ellipse cx="${x + flip}" cy="128.5" rx="7.5" ry="9" fill="${color}"/>
    <ellipse cx="${x + flip}" cy="131" rx="7.5" ry="6" fill="${shade(color, -0.35)}" opacity="0.7"/>
    <circle cx="${x + flip}" cy="129" r="3.6" fill="${NAVY}"/>
    <circle cx="${x + flip + 3}" cy="125" r="2.6" fill="#FFFFFF"/>
    <path d="M${x - 17},127 Q${x},${110} ${x + 17},125" fill="none" stroke="${NAVY}" stroke-width="5" stroke-linecap="round"/>`;
  return one(106, 1) + one(150, -1);
}

function brows(c: string): string {
  return `<path d="M90,108 L120,114" stroke="${shade(c, -0.3)}" stroke-width="6" stroke-linecap="round"/><path d="M166,108 L136,114" stroke="${shade(c, -0.3)}" stroke-width="6" stroke-linecap="round"/>`;
}

function extra(b: SchoolBot, team: string): string {
  switch (b.look.extra) {
    case "faixa":
      return `<path d="M80,92 Q128,78 176,92 L176,104 Q128,90 80,104 Z" fill="#F0F0F0" stroke="${NAVY}" stroke-width="4"/><path d="M176,96 L196,90 L192,106 Z" fill="#F0F0F0" stroke="${NAVY}" stroke-width="4" stroke-linejoin="round"/><rect x="120" y="86" width="16" height="10" rx="2" fill="${team}" stroke="${NAVY}" stroke-width="2"/>`;
    case "oculos":
      return `<g fill="#BFE9FF" fill-opacity="0.25" stroke="${NAVY}" stroke-width="4"><rect x="88" y="116" width="36" height="26" rx="8"/><rect x="132" y="116" width="36" height="26" rx="8"/></g><path d="M124,126 L132,126" stroke="${NAVY}" stroke-width="4"/>`;
    case "curativo":
      return `<g transform="rotate(-18 152 154)"><rect x="138" y="148" width="30" height="12" rx="4" fill="#F3D9B8" stroke="${NAVY}" stroke-width="3"/><path d="M150,150 L150,158 M156,150 L156,158" stroke="#C49A72" stroke-width="2"/></g>`;
    case "brinco":
      return `<circle cx="81" cy="146" r="5" fill="#F5C542" stroke="${NAVY}" stroke-width="2.5"/>`;
    case "cicatriz":
      return `<path d="M140,100 L156,134" stroke="#B5524A" stroke-width="3" stroke-linecap="round"/><path d="M142,110 L150,107 M146,120 L154,117" stroke="#B5524A" stroke-width="2" stroke-linecap="round"/>`;
    case "touca":
      return `<path d="M76,104 Q74,48 128,44 Q182,48 180,104 Z" fill="${team}" stroke="${NAVY}" stroke-width="5"/><rect x="72" y="92" width="112" height="18" rx="8" fill="${shade(team, -0.3)}" stroke="${NAVY}" stroke-width="4"/><circle cx="128" cy="40" r="10" fill="#F0F0F0" stroke="${NAVY}" stroke-width="4"/>`;
    default:
      return "";
  }
}

function portrait(b: SchoolBot): string {
  const t = getRegionalTeam(b.school) ?? blTeam(b.school);
  const team = b.school === "hakuho" ? "#C9D3E3" : hex(t.color);
  const skin = SKIN[b.look.skin] ?? SKIN[1];
  const skinShade = shade(skin, -0.14);
  const h = hair(b.look.hair, b.look.hairColor);
  const keeper = b.slot === "G";
  const shirt = keeper ? "#1F2937" : team;
  const trim = keeper ? team : "#F0F0F0";
  const lines = [30, 58, 84, 206, 228].map((y, i) => `<path d="M${-10},${y + 30} L${S + 10},${y - 30}" stroke="#FFFFFF" stroke-width="${i % 2 ? 2 : 4}" opacity="0.12"/>`).join("");
  return `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="bg" cx="0.5" cy="0.38" r="0.75"><stop offset="0" stop-color="${shade(team, 0.25)}"/><stop offset="0.6" stop-color="${shade(team, -0.35)}"/><stop offset="1" stop-color="#0B1020"/></radialGradient>
    <pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="5" cy="5" r="1.6" fill="#FFFFFF"/></pattern>
  </defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <rect width="${S}" height="${S}" fill="url(#dots)" opacity="0.08"/>
  ${lines}
  ${h.back}
  <path d="M22,256 Q30,206 98,194 L158,194 Q226,206 234,256 Z" fill="${shirt}" stroke="${NAVY}" stroke-width="5"/>
  <path d="M60,256 Q66,222 98,210 M196,256 Q190,222 158,210" fill="none" stroke="${trim}" stroke-width="6" opacity="0.9"/>
  <rect x="110" y="166" width="36" height="40" fill="${skinShade}" stroke="${NAVY}" stroke-width="4"/>
  <path d="M100,196 L128,222 L156,196" fill="${skin}" stroke="${NAVY}" stroke-width="4" stroke-linejoin="round"/>
  <path d="M96,194 L128,226 L160,194" fill="none" stroke="${trim}" stroke-width="7" stroke-linejoin="round"/>
  <text x="186" y="244" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="30" fill="${trim}" stroke="${NAVY}" stroke-width="2" text-anchor="middle">${b.number}</text>
  <ellipse cx="82" cy="134" rx="9" ry="14" fill="${skin}" stroke="${NAVY}" stroke-width="4"/>
  <ellipse cx="174" cy="134" rx="9" ry="14" fill="${skin}" stroke="${NAVY}" stroke-width="4"/>
  <path d="M82,108 Q80,168 128,190 Q176,168 174,108 Q172,62 128,60 Q84,62 82,108 Z" fill="${skin}" stroke="${NAVY}" stroke-width="5"/>
  <path d="M90,150 Q100,176 128,186 Q112,170 104,146 Z" fill="${skinShade}" opacity="0.6"/>
  ${eyes(b.look.eyes)}
  ${brows(b.look.hairColor)}
  <path d="M126,140 Q122,152 130,154" fill="none" stroke="${shade(skin, -0.35)}" stroke-width="3" stroke-linecap="round"/>
  <path d="M116,166 Q128,172 142,164" fill="none" stroke="#7A3B2E" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="100" cy="152" rx="8" ry="4" fill="#FF8A8A" opacity="0.25"/>
  <ellipse cx="156" cy="152" rx="8" ry="4" fill="#FF8A8A" opacity="0.25"/>
  ${b.look.extra === "touca" ? "" : h.front}
  ${extra(b, team)}
</svg>`;
}

const todos = [...SCHOOL_BOTS, ...BL_BOTS];
let feitos = 0;
for (const b of todos) {
  if (existsSync(`${OUT}${b.id}.webp`) && !process.argv.includes("--refazer")) continue;
  feitos++;
  await sharp(Buffer.from(portrait(b))).webp({ quality: 90 }).toFile(`${OUT}${b.id}.webp`);
}
console.log(`${feitos} de ${todos.length} retratos → ${OUT}`);
