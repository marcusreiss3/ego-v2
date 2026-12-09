// Gera os banners dos eventos (assets/evento-*.png), no molde da skill banner-discord.
// Ícone: taça original dentro de um hexágono (sem logo). Uso: node --import tsx scripts/evento-banner.ts
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const asset = (p: string) => fileURLToPath(new URL(`../assets/${p}`, import.meta.url));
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

/** Taça estilizada (desenho original) dentro do hexágono com aro na cor do banner e fio ciano. */
function icone(cor: string, brilho: string) {
  const d = ICONE, c = d / 2;
  const hexa = (r: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  const taca = "M66,52 L144,52 L140,92 Q136,122 112,130 L112,146 L130,150 L130,164 L80,164 L80,150 L98,146 L98,130 Q74,122 70,92 Z";
  return Buffer.from(`<svg width="${d}" height="${d}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="hx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16245A"/><stop offset="1" stop-color="${TEMA.aro}"/></linearGradient>
    <linearGradient id="tc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.35" stop-color="${brilho}"/><stop offset="1" stop-color="${cor}"/></linearGradient>
    <radialGradient id="gl" cx="0.5" cy="0.45" r="0.5"><stop offset="0" stop-color="${TEMA.neon}" stop-opacity="0.35"/><stop offset="1" stop-color="${TEMA.neon}" stop-opacity="0"/></radialGradient>
    <filter id="bl"><feGaussianBlur stdDeviation="4"/></filter>
  </defs>
  <polygon points="${hexa(c - 3)}" fill="url(#hx)" stroke="${cor}" stroke-width="5"/>
  <polygon points="${hexa(c - 13)}" fill="none" stroke="${TEMA.neon}" stroke-width="2.5"/>
  <circle cx="${c}" cy="${c}" r="80" fill="url(#gl)"/>
  <path d="M70,60 Q40,62 46,86 Q52,104 74,104" fill="none" stroke="${cor}" stroke-width="9" stroke-linecap="round"/>
  <path d="M140,60 Q170,62 164,86 Q158,104 136,104" fill="none" stroke="${cor}" stroke-width="9" stroke-linecap="round"/>
  <path d="${taca}" fill="${TEMA.neon}" opacity="0.55" filter="url(#bl)"/>
  <path d="${taca}" fill="url(#tc)" stroke="#0A0F24" stroke-width="5" stroke-linejoin="round"/>
  <polygon points="92,58 104,58 86,112 78,104" fill="#FFFFFF" opacity="0.55"/>
  <path d="M105,70 L110,82 L123,82 L113,90 L117,103 L105,95 L93,103 L97,90 L87,82 L100,82 Z" fill="#0A0F24" opacity="0.75"/>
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

async function banner(o: { arquivo: string; cor: string; brilho: string; rotulo: string; titulo: string; resumo: string; numero: string }) {
  const x = MARGEM + ICONE + 44;
  const [rotulo, titulo, resumo, numero] = await Promise.all([
    texto(o.rotulo, 24, TEMA.neon, FONTES.rotulo, { espaco: 4 }),
    texto(o.titulo, 66, TEMA.texto, FONTES.titulo, { espaco: 1, inclina: INCLINA }),
    texto(o.resumo, 28, TEMA.suave, FONTES.texto),
    texto(o.numero, 250, o.cor, FONTES.titulo, { inclina: INCLINA, alfa: 0.32 }),
  ]);
  const altura = rotulo.h + 10 + titulo.h + 8 + resumo.h;
  const y = Math.round((A - altura) / 2);
  await sharp(fundo(o.cor))
    .composite([
      { input: numero.input, left: L - MARGEM - numero.w + 10, top: Math.round((A - numero.h) / 2) + 6 },
      { input: await sharp(icone(o.cor, o.brilho)).png().toBuffer(), left: MARGEM, top: Math.round((A - ICONE) / 2) },
      { input: rotulo.input, left: x, top: y },
      { input: titulo.input, left: x - Math.round(INCLINA * 10), top: y + rotulo.h + 10 },
      { input: resumo.input, left: x, top: y + rotulo.h + 10 + titulo.h + 8 },
    ])
    .png({ compressionLevel: 9 })
    .toFile(asset(o.arquivo));
  console.log(`banner salvo em ${asset(o.arquivo)}`);
}

await banner({ arquivo: "evento-regionais.png", cor: "#F5C542", brilho: "#FFE9A3", rotulo: "EGO · ETAPA 1 DA PROGRESSÃO", titulo: "JOGOS REGIONAIS", resumo: "8 escolas · grupos, semifinais e final", numero: "01" });
await banner({ arquivo: "evento-tabela.png", cor: "#3B6CFF", brilho: "#9DB4FF", rotulo: "JOGOS REGIONAIS · AO VIVO", titulo: "TABELA E AGENDA", resumo: "Grupos sorteados · horários das rodadas", numero: "08" });
await banner({ arquivo: "evento-campeao.png", cor: "#F5C542", brilho: "#FFFFFF", rotulo: "JOGOS REGIONAIS · ENCERRAMENTO", titulo: "TEMOS UM CAMPEÃO", resumo: "Colocação, prêmios individuais e recompensas", numero: "1º" });
await banner({ arquivo: "evento-bluelock.png", cor: "#22D3EE", brilho: "#CFFAFE", rotulo: "EGO · ETAPA 2 DA PROGRESSÃO", titulo: "BLUE LOCK", resumo: "O convite chegou. Só um sai como o melhor.", numero: "02" });
