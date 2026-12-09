// Gera o banner fixo do topo do /perfil (assets/perfil-banner.png), no molde da skill banner-discord.
// Ícone: camisa numerada dentro de um hexágono (desenho original, sem logo). Uso: node --import tsx scripts/perfil-banner.ts
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const asset = (p: string) => fileURLToPath(new URL(`../assets/${p}`, import.meta.url));
const OUT = asset("perfil-banner.png");
const FONTES = {
  titulo: { arquivo: asset("fonts/Anton-Regular.ttf"), nome: "Anton" },
  rotulo: { arquivo: asset("fonts/BarlowSemiCondensed-SemiBold.ttf"), nome: "Barlow Semi Condensed SemiBold," },
  texto: { arquivo: asset("fonts/Barlow-SemiBold.ttf"), nome: "Barlow SemiBold," },
};
type Fonte = (typeof FONTES)[keyof typeof FONTES];

const TEMA = { g: ["#070B1A", "#0F1A3D", "#1B2F7A"], marca: "#3B6CFF", neon: "#22D3EE", texto: "#FFFFFF", suave: "#8FA6E8", aro: "#070B1A" };
const L = 1200, A = 300, ICONE = 210, MARGEM = 60, CORTE = 34, INCLINA = 0.16;

const chanfro = (x: number, y: number, w: number, h: number, c: number) =>
  `M${x + c},${y} L${x + w},${y} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x},${y + h} L${x},${y + c} Z`;

function fundo(cor: string) {
  const [g0, g1, g2] = TEMA.g;
  const linhas = [38, 61, 77, 104, 131, 150, 172, 196, 219, 243, 262]
    .map((y, i) => {
      const x0 = 520 + ((i * 97) % 260);
      return `<line x1="${x0}" y1="${y + 18}" x2="${L}" y2="${y - 22}" stroke="${TEMA.neon}" stroke-width="${i % 3 === 0 ? 3 : 1.5}" opacity="${i % 3 === 0 ? 0.28 : 0.14}" stroke-linecap="round"/>`;
    })
    .join("");
  const borda = chanfro(6, 6, L - 12, A - 12, CORTE);
  return Buffer.from(`<svg width="${L}" height="${A}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g0}"/><stop offset="0.55" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient>
    <pattern id="ret" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="6" cy="6" r="2.2" fill="${TEMA.neon}"/></pattern>
    <linearGradient id="fr" x1="0" y1="0" x2="1" y2="0"><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="mr"><rect width="${L}" height="${A}" fill="url(#fr)"/></mask>
    <filter id="b" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="c"><path d="${borda}"/></clipPath>
  </defs>
  <path d="${borda}" fill="url(#g)"/>
  <g clip-path="url(#c)">
    <rect width="${L}" height="${A}" fill="url(#ret)" opacity="0.10" mask="url(#mr)"/>
    ${linhas}
    <polygon points="0,${A} 0,${A - 70} 330,0 420,0 90,${A}" fill="${cor}" opacity="0.22"/>
    <polygon points="430,0 452,0 122,${A} 100,${A}" fill="${cor}" opacity="0.45"/>
    <line x1="140" y1="${A + 10}" x2="${L - 60}" y2="-10" stroke="${TEMA.neon}" stroke-width="10" opacity="0.35" filter="url(#b)"/>
    <line x1="140" y1="${A + 10}" x2="${L - 60}" y2="-10" stroke="${TEMA.neon}" stroke-width="1.6" opacity="0.55"/>
  </g>
  <path d="${borda}" fill="none" stroke="${cor}" stroke-width="5"/>
  <path d="M${18 + CORTE},18 L260,18 M18,${18 + CORTE} L18,120" stroke="${TEMA.neon}" stroke-width="2.5" fill="none"/>
  <path d="M${L - 18 - CORTE},${A - 18} L${L - 260},${A - 18} M${L - 18},${A - 18 - CORTE} L${L - 18},${A - 120}" stroke="${TEMA.neon}" stroke-width="2.5" fill="none"/>
  <line x1="18" y1="${18 + CORTE}" x2="${18 + CORTE}" y2="18" stroke="${TEMA.neon}" stroke-width="2.5"/>
  <line x1="${L - 18}" y1="${A - 18 - CORTE}" x2="${L - 18 - CORTE}" y2="${A - 18}" stroke="${TEMA.neon}" stroke-width="2.5"/>
</svg>`);
}

/** Ícone do perfil: hexágono com aro azul e fio ciano, camisa de treino com gola em V e faixa diagonal ciano. */
function icone(cor: string) {
  const d = ICONE, c = d / 2;
  const hexa = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  // camisa centrada em (105, 112), ~120 de largura
  const camisa = "M72,58 L88,50 Q105,66 122,50 L138,58 L166,78 L152,104 L138,96 L138,162 Q105,170 72,162 L72,96 L58,104 L44,78 Z";
  return Buffer.from(`<svg width="${d}" height="${d}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="hx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16245A"/><stop offset="1" stop-color="${TEMA.aro}"/></linearGradient>
    <linearGradient id="cm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B86FF"/><stop offset="1" stop-color="#2447C9"/></linearGradient>
    <radialGradient id="gl" cx="0.5" cy="0.45" r="0.5"><stop offset="0" stop-color="${TEMA.neon}" stop-opacity="0.35"/><stop offset="1" stop-color="${TEMA.neon}" stop-opacity="0"/></radialGradient>
    <clipPath id="cc"><path d="${camisa}"/></clipPath>
    <filter id="bl"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>
  <polygon points="${hexa(c - 3)}" fill="url(#hx)" stroke="${cor}" stroke-width="5"/>
  <polygon points="${hexa(c - 13)}" fill="none" stroke="${TEMA.neon}" stroke-width="2.5"/>
  <circle cx="${c}" cy="${c}" r="80" fill="url(#gl)"/>
  <path d="${camisa}" fill="${TEMA.neon}" opacity="0.6" filter="url(#bl)"/>
  <path d="${camisa}" fill="url(#cm)" stroke="#0A0F24" stroke-width="5" stroke-linejoin="round"/>
  <g clip-path="url(#cc)">
    <polygon points="40,150 150,40 172,40 62,150" fill="${TEMA.neon}" opacity="0.9"/>
    <polygon points="40,174 172,42 180,42 48,174" fill="#FFFFFF" opacity="0.55"/>
    <path d="M72,96 L72,162 Q90,166 98,166 L98,96 Z" fill="#000" opacity="0.18"/>
  </g>
  <path d="M88,50 Q105,66 122,50 L116,48 Q105,58 94,48 Z" fill="#0A0F24"/>
  <path d="${camisa}" fill="none" stroke="#0A0F24" stroke-width="5" stroke-linejoin="round"/>
</svg>`);
}

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function texto(t: string, tam: number, cor: string, fonte: Fonte, op: { espaco?: number; inclina?: number; alfa?: number } = {}) {
  const ls = op.espaco ? ` letter_spacing="${Math.round(op.espaco * 1024)}"` : "";
  const fa = op.alfa != null && op.alfa < 1 ? ` alpha="${Math.round(op.alfa * 100)}%"` : "";
  let buf = await sharp({ text: { text: `<span foreground="${cor}"${fa}${ls}>${escapar(t)}</span>`, font: `${fonte.nome} ${tam}`, fontfile: fonte.arquivo, rgba: true, dpi: 72 } })
    .png()
    .toBuffer();
  if (op.inclina) buf = await sharp(buf).affine([[1, -op.inclina], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const meta = await sharp(buf).metadata();
  return { input: buf, w: meta.width!, h: meta.height! };
}

const cor = TEMA.marca;
const x = MARGEM + ICONE + 44;
const [rotulo, titulo, resumo, numero] = await Promise.all([
  texto("EGO · REGISTRO DE JOGADOR", 24, TEMA.neon, FONTES.rotulo, { espaco: 4 }),
  texto("PERFIL DO JOGADOR", 66, TEMA.texto, FONTES.titulo, { espaco: 1, inclina: INCLINA }),
  texto("Nível, atributos, linhagens e equipamento", 28, TEMA.suave, FONTES.texto),
  texto("10", 250, cor, FONTES.titulo, { inclina: INCLINA, alfa: 0.32 }),
]);
const altura = rotulo.h + 10 + titulo.h + 8 + resumo.h;
const y = Math.round((A - altura) / 2);
await sharp(fundo(cor))
  .composite([
    { input: numero.input, left: L - MARGEM - numero.w + 10, top: Math.round((A - numero.h) / 2) + 6 },
    { input: await sharp(icone(cor)).png().toBuffer(), left: MARGEM, top: Math.round((A - ICONE) / 2) },
    { input: rotulo.input, left: x, top: y },
    { input: titulo.input, left: x - Math.round(INCLINA * 10), top: y + rotulo.h + 10 },
    { input: resumo.input, left: x, top: y + rotulo.h + 10 + titulo.h + 8 },
  ])
  .png({ compressionLevel: 9 })
  .toFile(OUT);
console.log(`banner salvo em ${OUT}`);
