// Gera o banner provisório do topo da criação de ficha (assets/ficha-banner.png).
// Para usar uma arte própria, basta substituir o PNG (proporção ~4:1). Uso: node --import tsx scripts/banner.ts
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../assets/ficha-banner.png", import.meta.url));
const W = 1200;
const H = 300;
const lines = Array.from({ length: 14 }, (_, i) => `<line x1="${i * 110 - 200}" y1="${H}" x2="${i * 110 + 60}" y2="0" stroke="#3b6cff" stroke-opacity="0.10" stroke-width="18"/>`).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#070b1a"/><stop offset="0.6" stop-color="#0f1a3d"/><stop offset="1" stop-color="#1b2f7a"/>
    </linearGradient>
    <linearGradient id="t" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9db4ff"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  ${lines}
  <rect x="70" y="92" width="10" height="116" fill="#3b6cff"/>
  <text x="104" y="150" font-family="Segoe UI, Arial, sans-serif" font-weight="900" font-size="78" fill="url(#t)" letter-spacing="4">CRIAÇÃO DE FICHA</text>
  <text x="108" y="200" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="30" fill="#8fa6e8" letter-spacing="10">EGO · REGISTRO DE JOGADOR</text>
  <circle cx="1080" cy="150" r="78" fill="none" stroke="#3b6cff" stroke-width="10" stroke-opacity="0.7"/>
  <circle cx="1080" cy="150" r="46" fill="#3b6cff" fill-opacity="0.25"/>
</svg>`;
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
console.log(`banner salvo em ${out}`);
