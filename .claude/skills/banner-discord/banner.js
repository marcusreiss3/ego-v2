// Molde de banner de topo (1200x300) para o bot de RP de Blue Lock.
// Visual: fundo azul-noite com retícula de mangá e linhas de velocidade, moldura de cantos cortados,
// rastro de luz ciano, número gigante apagado (ranking / camisa), título em Anton inclinado e texto em Barlow.
// Só depende de `sharp`. Copie para o projeto (ex.: src/ui/banner.ts) e ajuste TEMA, FONTES e RAIZ.
// As cores saem de .claude/tema-visual.md: mudou lá, mude aqui.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// ---- configuração ----
const RAIZ = path.resolve(process.env.BANNER_ASSETS ?? "assets");
// O sharp (Pango) NÃO lê .woff/.woff2: use .ttf (cópias na pasta fonte/ desta skill; copie para assets/fonts/).
// `nome` é o começo da descrição do Pango. Família com peso no nome ("Barlow SemiBold") precisa da vírgula no fim,
// senão o Pango lê "SemiBold" como peso, não acha a família e cai noutra fonte sem avisar.
const FONTES = {
  titulo: { arquivo: path.join(RAIZ, "fonts", "Anton-Regular.ttf"), nome: "Anton" },
  rotulo: { arquivo: path.join(RAIZ, "fonts", "BarlowSemiCondensed-SemiBold.ttf"), nome: "Barlow Semi Condensed SemiBold," },
  texto: { arquivo: path.join(RAIZ, "fonts", "Barlow-SemiBold.ttf"), nome: "Barlow SemiBold," },
};

const TEMA = {
  gradiente: ["#070B1A", "#0F1A3D", "#1B2F7A"],
  marca: "#3B6CFF", // BRAND de apps/bot/src/ui.ts: cor padrão do banner
  neon: "#22D3EE", // ciano: rastro, fios, rótulo
  texto: "#FFFFFF",
  suave: "#8FA6E8",
  aro: "#070B1A",
};

const L = 1200;
const A = 300;
const ICONE = 200;
const MARGEM = 60;
const CORTE = 34; // tamanho do canto cortado da moldura
const INCLINA = 0.16; // inclinação do título (0 = reto)

const hex = (n) => (typeof n === "number" ? `#${n.toString(16).padStart(6, "0")}` : n);
const escapar = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Polígono com o canto de cima à esquerda e o de baixo à direita cortados.
const chanfro = (x, y, w, h, c) =>
  `M${x + c},${y} L${x + w},${y} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x},${y + h} L${x},${y + c} Z`;

// ---- fundo ----
function fundo(cor) {
  const [g0, g1, g2] = TEMA.gradiente;
  // linhas de velocidade: saem da direita, levemente inclinadas
  let linhas = "";
  const ys = [38, 61, 77, 104, 131, 150, 172, 196, 219, 243, 262];
  ys.forEach((y, i) => {
    const x0 = 520 + ((i * 97) % 260);
    const larg = i % 3 === 0 ? 3 : 1.5;
    const op = i % 3 === 0 ? 0.28 : 0.14;
    linhas += `<line x1="${x0}" y1="${y + 18}" x2="${L}" y2="${y - 22}" stroke="${TEMA.neon}" stroke-width="${larg}" opacity="${op}" stroke-linecap="round"/>`;
  });
  return Buffer.from(`<svg width="${L}" height="${A}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${g0}"/><stop offset="0.55" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/>
    </linearGradient>
    <pattern id="ret" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
      <circle cx="6" cy="6" r="2.2" fill="${TEMA.neon}"/>
    </pattern>
    <linearGradient id="fadeRet" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/>
    </linearGradient>
    <mask id="mRet"><rect width="${L}" height="${A}" fill="url(#fadeRet)"/></mask>
    <filter id="brilho" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="c"><path d="${chanfro(6, 6, L - 12, A - 12, CORTE)}"/></clipPath>
  </defs>
  <path d="${chanfro(6, 6, L - 12, A - 12, CORTE)}" fill="url(#g)"/>
  <g clip-path="url(#c)">
    <rect width="${L}" height="${A}" fill="url(#ret)" opacity="0.10" mask="url(#mRet)"/>
    ${linhas}
    <polygon points="0,${A} 0,${A - 70} 330,0 420,0 90,${A}" fill="${cor}" opacity="0.22"/>
    <polygon points="430,0 452,0 122,${A} 100,${A}" fill="${cor}" opacity="0.45"/>
    <line x1="140" y1="${A + 10}" x2="${L - 60}" y2="-10" stroke="${TEMA.neon}" stroke-width="10" opacity="0.35" filter="url(#brilho)"/>
    <line x1="140" y1="${A + 10}" x2="${L - 60}" y2="-10" stroke="${TEMA.neon}" stroke-width="1.6" opacity="0.55"/>
  </g>
  <path d="${chanfro(6, 6, L - 12, A - 12, CORTE)}" fill="none" stroke="${cor}" stroke-width="5"/>
  <path d="M${18 + CORTE},18 L${260},18 M18,${18 + CORTE} L18,${120}" stroke="${TEMA.neon}" stroke-width="2.5" fill="none" stroke-linecap="square"/>
  <path d="M${L - 18 - CORTE},${A - 18} L${L - 260},${A - 18} M${L - 18},${A - 18 - CORTE} L${L - 18},${A - 120}" stroke="${TEMA.neon}" stroke-width="2.5" fill="none" stroke-linecap="square"/>
  <line x1="${18}" y1="${18 + CORTE}" x2="${18 + CORTE}" y2="18" stroke="${TEMA.neon}" stroke-width="2.5"/>
  <line x1="${L - 18}" y1="${A - 18 - CORTE}" x2="${L - 18 - CORTE}" y2="${A - 18}" stroke="${TEMA.neon}" stroke-width="2.5"/>
</svg>`);
}

// ---- texto ----
async function texto(t, tam, cor, fonte, { espaco = 0, inclina = 0, alfa = 1 } = {}) {
  const ls = espaco ? ` letter_spacing="${Math.round(espaco * 1024)}"` : "";
  const fa = alfa < 1 ? ` alpha="${Math.round(alfa * 100)}%"` : "";
  let img = sharp({
    text: {
      text: `<span foreground="${cor}"${fa}${ls}>${escapar(t)}</span>`,
      font: `${fonte.nome} ${tam}`,
      fontfile: fonte.arquivo,
      rgba: true,
      dpi: 72,
    },
  }).png();
  if (inclina) {
    img = sharp(await img.toBuffer()).affine([[1, -inclina], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png();
  }
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  return { input: data, w: info.width, h: info.height };
}

// Se passar da largura, redesenha numa fonte proporcionalmente menor.
async function caber(t, tam, max, cor, fonte, op) {
  const r = await texto(t, tam, cor, fonte, op);
  return r.w <= max ? r : texto(t, Math.floor((tam * max) / r.w), cor, fonte, op);
}

// ---- ícone ----
const cacheArte = new Map();
async function arte(rel, d) {
  const chave = `${rel}@${d}`;
  if (cacheArte.has(chave)) return cacheArte.get(chave);
  const arquivo = path.isAbsolute(rel) ? rel : path.join(RAIZ, rel);
  const buf = existsSync(arquivo)
    ? await sharp(await readFile(arquivo))
        .resize(d, d, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer()
    : null;
  cacheArte.set(chave, buf);
  return buf;
}

// Retrato (avatar, aparência da ficha) num hexágono com aro na cor do banner e fio ciano.
async function retrato(buf, cor) {
  const d = ICONE;
  const hexa = (r) => {
    const c = d / 2;
    return Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(c + r * Math.cos(a)).toFixed(1)},${(c + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
  };
  const mascara = Buffer.from(`<svg width="${d}" height="${d}" xmlns="http://www.w3.org/2000/svg"><polygon points="${hexa(d / 2 - 12)}" fill="#fff"/></svg>`);
  const foto = await sharp(buf).resize(d, d, { fit: "cover" }).composite([{ input: mascara, blend: "dest-in" }]).png().toBuffer();
  const aro = Buffer.from(
    `<svg width="${d}" height="${d}" xmlns="http://www.w3.org/2000/svg">` +
      `<polygon points="${hexa(d / 2 - 3)}" fill="${TEMA.aro}" stroke="${cor}" stroke-width="5"/>` +
      `</svg>`,
  );
  const fio = Buffer.from(
    `<svg width="${d}" height="${d}" xmlns="http://www.w3.org/2000/svg"><polygon points="${hexa(d / 2 - 12)}" fill="none" stroke="${TEMA.neon}" stroke-width="2.5"/></svg>`,
  );
  return sharp(aro).composite([{ input: foto }, { input: fio }]).png().toBuffer();
}

// ---- banner ----

/**
 * @param {{ titulo: string, resumo: string, rotulo: string, cor?: number|string,
 *           numero?: string|number, arte?: string, retrato?: Buffer|null }} d
 *   cor: a mesma da barra lateral do container (padrão: azul-elétrico da marca). Vermelho só para eliminação.
 *   numero: número gigante e apagado à direita (posição no ranking, número de camisa, rodada). Opcional.
 *   arte: PNG relativo a assets/ (ex.: um emoji do projeto em 512 px); retrato: Buffer recortado em hexágono.
 */
export async function desenharBanner(d) {
  const cor = hex(d.cor ?? TEMA.marca);
  const icone = d.retrato
    ? await retrato(d.retrato, cor).catch(() => null)
    : d.arte
      ? await arte(d.arte, ICONE)
      : null;
  const x = icone ? MARGEM + ICONE + 44 : MARGEM + 24;
  const max = L - x - MARGEM - (d.numero != null ? 120 : 0);
  const [rotulo, titulo, resumo] = await Promise.all([
    caber(d.rotulo.toUpperCase(), 24, max, TEMA.neon, FONTES.rotulo, { espaco: 4 }),
    caber(d.titulo.toUpperCase(), 66, max, TEMA.texto, FONTES.titulo, { espaco: 1, inclina: INCLINA }),
    caber(d.resumo, 28, max, TEMA.suave, FONTES.texto),
  ]);
  const altura = rotulo.h + 10 + titulo.h + 8 + resumo.h;
  const y = Math.round((A - altura) / 2);
  const camadas = [];
  if (d.numero != null) {
    const n = await texto(String(d.numero), 250, cor, FONTES.titulo, { inclina: INCLINA, alfa: 0.32 });
    camadas.push({ input: n.input, left: Math.max(0, L - MARGEM - n.w + 10), top: Math.round((A - n.h) / 2) + 6 });
  }
  if (icone) camadas.push({ input: icone, left: MARGEM, top: Math.round((A - ICONE) / 2) });
  camadas.push(
    { input: rotulo.input, left: x, top: y },
    { input: titulo.input, left: x - Math.round(INCLINA * 10), top: y + rotulo.h + 10 },
    { input: resumo.input, left: x, top: y + rotulo.h + 10 + titulo.h + 8 },
  );
  return sharp(fundo(cor)).composite(camadas).webp({ quality: 90 }).toBuffer();
}

const cache = new Map();

// Banner fixo, guardado pela chave. null se falhar (a tela usa o título em texto).
export function bannerEmCache(chave, d) {
  let b = cache.get(chave);
  if (!b) {
    b = desenharBanner(d).catch((err) => {
      console.error("Erro ao desenhar banner:", err);
      cache.delete(chave);
      return null;
    });
    cache.set(chave, b);
  }
  return b;
}

// Banner que muda a cada vez: desenha na hora. null se falhar.
export function bannerNaHora(d) {
  return desenharBanner(d).catch((err) => {
    console.error("Erro ao desenhar banner:", err);
    return null;
  });
}
