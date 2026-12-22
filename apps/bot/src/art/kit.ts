// Motor das telas em imagem do bot (sharp, sem navegador). Uma tela é uma `Tela`: vai recebendo formas (SVG), imagens
// e textos na ordem em que aparecem e no fim vira um WebP. Cores e motivos: .claude/tema-visual.md.
//
// Legibilidade: a imagem de 1000 px aparece com ~550 px no computador e ~350 px no celular. Por isso o menor texto
// daqui é 24 (use 28+ para o que o jogador precisa ler).

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ATTR_LABEL, type AttrKey, type Rarity } from "@ego/content";
import { naFila } from "../fila";

const asset = (p: string) => fileURLToPath(new URL(`../../assets/${p}`, import.meta.url));
const iconFile = (p: string) => fileURLToPath(new URL(`../../../../assets/icons/${p}.png`, import.meta.url));
/** O ícone já existe em assets/icons? (artes novas chegam depois do código) */
export const temIcone = (nome: string) => existsSync(iconFile(nome));

// ---------- tema ----------

export const COR = {
  noite: "#070B1A",
  fundo: "#0F1A3D",
  royal: "#1B2F7A",
  painel: "#0B1430",
  fio: "#2A3B7A",
  marca: "#3B6CFF",
  neon: "#22D3EE",
  texto: "#FFFFFF",
  suave: "#A9BAF0",
  apagado: "#64739F",
  ouro: "#F5C542",
  prata: "#C7D0E0",
  bronze: "#D08B5B",
  ok: "#4ADE80",
  mal: "#FF4D5E",
  roxo: "#8B5CF6",
} as const;
export const RAR: Record<string, string> = { comum: "#9CA3AF", rara: "#3B82F6", epica: "#A855F7", lendaria: "#F5C542", mitica: "#22D3EE" };
export const RAR_NOME: Record<string, string> = { comum: "Comum", rara: "Rara", epica: "Épica", lendaria: "Lendária", mitica: "Mítica" };
export const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
export const mil = (n: number) => n.toLocaleString("pt-BR");
export const ATTR_ICONE: Record<AttrKey, string> = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };

const FONTE = {
  titulo: { file: asset("fonts/Anton-Regular.ttf"), name: "Anton" },
  rotulo: { file: asset("fonts/BarlowSemiCondensed-SemiBold.ttf"), name: "Barlow Semi Condensed SemiBold," },
  texto: { file: asset("fonts/Barlow-SemiBold.ttf"), name: "Barlow SemiBold," },
} as const;
export type Fonte = keyof typeof FONTE;

// ---------- texto ----------

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Tira marcação do Discord (negrito, itálico, código, emoji do app) para o texto entrar na imagem. */
export const limpo = (t: string) => t.replace(/<a?:\w+:\d+>/g, "").replace(/\*\*|__|`/g, "").replace(/(^|\s)\*(\S[^*]*)\*/g, "$1$2").replace(/\s+/g, " ").trim();

interface Glifos {
  input: Buffer;
  w: number;
  h: number;
  /** Meio da altura das maiúsculas (o `y` de quem chama cai aqui). */
  meio: number;
}

/**
 * O sharp corta o texto no contorno da tinta ("xxx" e "ÁÉ" saem com alturas diferentes). Um prefixo invisível com o
 * glifo mais alto e o mais baixo fixa a altura, e as colunas vazias dele são cortadas depois: a linha de base não dança.
 */
const SENTINELA = `<span alpha="1">Ág</span> `;

async function bruto(markup: string, font: (typeof FONTE)[Fonte], size: number) {
  return sharp({ text: { text: markup, font: `${font.name} ${size}`, fontfile: font.file, rgba: true, dpi: 72 } }).raw().toBuffer({ resolveWithObject: true });
}

function caixa(data: Buffer, w: number, h: number) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
  return { x0, x1, y0, y1 };
}

const meios = new Map<string, Promise<number>>();
function meioDe(fonte: Fonte, size: number): Promise<number> {
  const k = `${fonte}${size}`;
  let m = meios.get(k);
  if (!m) {
    m = bruto(`${SENTINELA}<span foreground="#fff">H</span>`, FONTE[fonte], size).then(({ data, info }) => {
      const c = caixa(data, info.width, info.height);
      return (c.y0 + c.y1) / 2;
    });
    meios.set(k, m);
  }
  return m;
}

const textos = new Map<string, Promise<Glifos>>();
const LIMITE_TEXTOS = 2500;

async function desenha(t: string, size: number, cor: string, fonte: Fonte, esp: number, tilt: number): Promise<Glifos> {
  const ls = esp ? ` letter_spacing="${Math.round(esp * 1024)}"` : "";
  const { data, info } = await bruto(`${SENTINELA}<span foreground="${cor}"${ls}>${esc(t)}</span>`, FONTE[fonte], size);
  const c = caixa(data, info.width, info.height);
  const meio = await meioDe(fonte, size);
  if (c.x1 < 0) return { input: await sharp({ create: { width: 1, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer(), w: 1, h: 1, meio: 0 };
  let img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).extract({ left: c.x0, top: 0, width: c.x1 - c.x0 + 1, height: info.height });
  if (tilt) img = sharp(await img.png().toBuffer()).affine([[1, -tilt], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } });
  const r = await img.png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
  return { input: r.data, w: r.info.width, h: r.info.height, meio };
}

function glifos(t: string, size: number, cor: string, fonte: Fonte, esp: number, tilt: number): Promise<Glifos> {
  const k = `${size}|${cor}|${fonte}|${esp}|${tilt}|${t}`;
  let g = textos.get(k);
  if (g) textos.delete(k);
  else {
    g = desenha(t, size, cor, fonte, esp, tilt);
    g.catch(() => textos.delete(k));
  }
  textos.set(k, g);
  if (textos.size > LIMITE_TEXTOS) textos.delete(textos.keys().next().value!);
  return g;
}

export interface TxtOp {
  cor?: string;
  fonte?: Fonte;
  /** Onde fica o `x`: começo, meio ou fim do texto. */
  a?: "e" | "c" | "d";
  /** Largura máxima: diminui a letra até `min` e depois corta com "…". */
  max?: number;
  min?: number;
  esp?: number;
  tilt?: number;
}

/** As medidas do texto na escala do desenho. */
const maior = (size: number, o: TxtOp): TxtOp => ({ ...o, max: o.max && o.max * ESCALA, min: (o.min ?? Math.max(22, Math.round(size * 0.7))) * ESCALA, esp: o.esp && o.esp * ESCALA });

async function caber(t: string, size: number, o: TxtOp): Promise<Glifos> {
  const cor = o.cor ?? COR.texto, fonte = o.fonte ?? "texto", esp = o.esp ?? 0, tilt = o.tilt ?? 0;
  let g = await glifos(t, size, cor, fonte, esp, tilt);
  if (!o.max || g.w <= o.max) return g;
  const min = o.min ?? Math.max(22, Math.round(size * 0.7));
  let s = Math.max(min, Math.floor((size * o.max) / g.w));
  g = await glifos(t, s, cor, fonte, esp, tilt);
  // a largura não encolhe na mesma proporção da letra (borda, inclinação): aperta mais um pouco antes de cortar o texto
  for (let k = 0; k < 4 && g.w > o.max && s > min; k++) {
    s = Math.max(min, Math.min(s - 1, Math.floor((s * o.max) / g.w)));
    g = await glifos(t, s, cor, fonte, esp, tilt);
  }
  let txt = [...t];
  while (g.w > o.max && txt.length > 1) {
    txt = txt.slice(0, Math.max(1, Math.min(txt.length - 1, Math.floor((txt.length * o.max) / g.w) - 1)));
    g = await glifos(`${txt.join("").trimEnd()}…`, s, cor, fonte, esp, tilt);
  }
  return g;
}

/** Quebra em linhas que cabem em `max` (até `linhas`; o que sobra vira "…" na última). */
export async function quebrar(t: string, size: number, max: number, linhas: number, fonte: Fonte = "texto"): Promise<string[]> {
  const out: string[] = [];
  let atual = "";
  const w = async (x: string) => (await glifos(x, size, COR.texto, fonte, 0, 0)).w;
  const palavras = t.split(/\s+/).filter(Boolean);
  for (let i = 0; i < palavras.length; i++) {
    const tenta = atual ? `${atual} ${palavras[i]}` : palavras[i];
    if (!atual || (await w(tenta)) <= max) atual = tenta;
    else if (out.length === linhas - 1) {
      out.push(`${atual} ${palavras.slice(i).join(" ")}`);
      return out;
    } else {
      out.push(atual);
      atual = palavras[i];
    }
  }
  if (atual) out.push(atual);
  return out;
}

// ---------- imagens ----------

const imagens = new Map<string, Promise<Buffer | null>>();
/** Imagem do disco no tamanho pedido (guardada em memória). `null` se o arquivo não existe. */
function doDisco(file: string, w: number, h: number, fit: "contain" | "cover", op = 1): Promise<Buffer | null> {
  const k = `${file}|${w}|${h}|${fit}|${op}`;
  let b = imagens.get(k);
  if (!b) {
    b = existsSync(file)
      ? (async () => {
          let img = sharp(file).resize(w, h, { fit, background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha();
          if (op < 1) img = sharp(await img.png().toBuffer()).composite([{ input: Buffer.from([0, 0, 0, Math.round(op * 255)]), raw: { width: 1, height: 1, channels: 4 }, tile: true, blend: "dest-in" }]);
          return img.png({ compressionLevel: 2 }).toBuffer();
        })()
      : Promise.resolve(null);
    b.catch(() => imagens.delete(k));
    imagens.set(k, b);
  }
  return b;
}

/** Polígono com o canto de cima à esquerda e o de baixo à direita cortados (a forma de toda peça do EGO). */
export const chanfro = (x: number, y: number, w: number, h: number, c: number) => `M${x + c},${y} L${x + w},${y} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x},${y + h} L${x},${y + c} Z`;
export const hexagono = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");

/** Foto recortada num hexágono de ponta para cima (raio r, em medidas da tela); devolve o quadrado 2r × 2r. */
export async function fotoHexagono(src: Buffer, r: number): Promise<Buffer> {
  const l = Math.round(2 * r * ESCALA), c = l / 2;
  const mask = Buffer.from(`<svg width="${l}" height="${l}" xmlns="http://www.w3.org/2000/svg"><polygon points="${hexagono(c, c, c)}" fill="#fff"/></svg>`);
  const pic = await sharp(src).rotate().resize(l, l, { fit: "cover", position: "attention" }).ensureAlpha().png().toBuffer();
  return sharp(pic).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

/** Foto recortada no chanfro. */
export async function fotoChanfrada(src: Buffer, lw: number, lh: number, lc: number): Promise<Buffer> {
  const w = Math.round(lw * ESCALA), h = Math.round(lh * ESCALA), c = lc * ESCALA;
  const mask = Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><path d="${chanfro(0, 0, w, h, c)}" fill="#fff"/></svg>`);
  const pic = await sharp(src).rotate().resize(w, h, { fit: "cover", position: "attention" }).ensureAlpha().png().toBuffer();
  return sharp(pic).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
}

// ---------- tela ----------

/** As telas são medidas em 1000 de largura e desenhadas em 1500: nítidas no celular e ao abrir a imagem. */
export const ESCALA = 1.5;
/**
 * O Discord limita a imagem a 350 px de altura e encolhe a largura junto. Com 1000 de largura, um bloco de até 615 ocupa
 * o container inteiro; tela mais alta é dividida com `cortar` em blocos empilhados.
 */
export const ALTURA_MAX = 615;

type Camada = { svg: string } | { pos: () => Promise<sharp.OverlayOptions | null> };

export interface PainelOp {
  cor?: string;
  fundo?: string;
  op?: number;
  corte?: number;
  fio?: number;
  /** Faixa vertical colorida na esquerda. */
  faixa?: string;
}

export class Tela {
  private camadas: Camada[] = [];
  private n = 0;
  private cortes: number[] = [];
  constructor(
    readonly w: number,
    readonly h: number,
    readonly cor: string = COR.marca,
  ) {}

  /** Divide a tela nestas alturas: cada pedaço vira uma imagem, com a própria moldura. Deixe 28 livres de cada lado. */
  cortar(...ys: number[]): this {
    this.cortes.push(...ys);
    return this;
  }

  svg(s: string): this {
    const u = this.camadas.at(-1);
    if (u && "svg" in u) u.svg += s;
    else this.camadas.push({ svg: s });
    return this;
  }

  txt(t: string | number, x: number, y: number, size: number, o: TxtOp = {}): this {
    const s = o.fonte === "titulo" ? String(t).replace(/×/g, "x").replace(/−/g, "-") : String(t); // a Anton não tem × nem −
    if (!s) return this;
    this.camadas.push({
      pos: async () => {
        const g = await caber(s, size * ESCALA, maior(size, o));
        const px = x * ESCALA;
        const left = o.a === "c" ? px - g.w / 2 : o.a === "d" ? px - g.w : px;
        return { input: g.input, left: Math.round(left), top: Math.round(y * ESCALA - g.meio) };
      },
    });
    return this;
  }

  /** Título com banho de metal (prata, ouro ou gelo) e sombra dura: para banner de evento. */
  metal(t: string, x: number, y: number, size: number, o: TxtOp & { tom?: "prata" | "ouro" | "gelo" } = {}): this {
    const s = t.toUpperCase().replace(/×/g, "x");
    this.camadas.push({
      pos: async () => {
        const op = { ...maior(size, o), fonte: "titulo" as const };
        const [g, sombra] = await Promise.all([caber(s, size * ESCALA, { ...op, cor: "#FFFFFF" }), caber(s, size * ESCALA, { ...op, cor: "#030611" })]);
        const c = { prata: ["#FFFFFF", "#C9D3E6", "#7E8BA8", "#F4F7FF"], ouro: ["#FFF3C4", "#F5C542", "#A8741A", "#FFE08A"], gelo: ["#FFFFFF", "#8DEBFF", "#2B7BFF", "#D8F8FF"] }[o.tom ?? "prata"];
        const banho = Buffer.from(`<svg width="${g.w}" height="${g.h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0.18" stop-color="${c[0]}"/><stop offset="0.5" stop-color="${c[1]}"/><stop offset="0.56" stop-color="${c[2]}"/><stop offset="0.85" stop-color="${c[3]}"/></linearGradient></defs><rect width="${g.w}" height="${g.h}" fill="url(#m)"/></svg>`);
        const d = Math.max(3, Math.round((size * ESCALA) / 18)), px = x * ESCALA;
        const frente = await sharp(g.input).composite([{ input: banho, blend: "in" }]).png().toBuffer();
        const input = await sharp({ create: { width: g.w + d, height: g.h + d, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: sombra.input, left: d, top: d }, { input: frente, left: 0, top: 0 }]).png().toBuffer();
        return { input, left: Math.round(o.a === "c" ? px - g.w / 2 : o.a === "d" ? px - g.w : px), top: Math.round(y * ESCALA - g.meio) };
      },
    });
    return this;
  }

  /** Texto em várias linhas; `y` é o meio da 1ª linha. */
  paragrafo(linhas: string[], x: number, y: number, size: number, o: TxtOp & { salto?: number } = {}): this {
    linhas.forEach((l, i) => this.txt(l, x, y + i * (o.salto ?? Math.round(size * 1.3)), size, o));
    return this;
  }

  /** Imagem pronta, já na escala do desenho (ESCALA); a posição é na medida da tela. */
  buf(b: Buffer | null | Promise<Buffer | null>, left: number, top: number): this {
    this.camadas.push({ pos: async () => { const input = await b; return input ? { input, left: Math.round(left * ESCALA), top: Math.round(top * ESCALA) } : null; } });
    return this;
  }

  /** Ícone de assets/icons centrado em (cx, cy). */
  icone(nome: string, cx: number, cy: number, tam: number, op = 1): this {
    const d = Math.round(tam * ESCALA);
    return this.buf(doDisco(iconFile(nome), d, d, "contain", op), cx - tam / 2, cy - tam / 2);
  }

  /** Arte de assets/art (pose, moldura, pódio…). */
  arte(nome: string, x: number, y: number, w: number, h: number, o: { fit?: "contain" | "cover"; op?: number } = {}): this {
    return this.buf(doDisco(asset(`art/${nome}.webp`), Math.round(w * ESCALA), Math.round(h * ESCALA), o.fit ?? "contain", o.op), x, y);
  }

  painel(x: number, y: number, w: number, h: number, o: PainelOp = {}): this {
    const c = o.corte ?? 18;
    const d = chanfro(x, y, w, h, c);
    this.svg(`<path d="${d}" fill="${o.fundo ?? COR.painel}" fill-opacity="${o.op ?? 0.86}" stroke="${o.cor ?? COR.fio}" stroke-width="${o.fio ?? 2}"/>`);
    if (o.faixa) {
      const id = `fx${this.n++}`;
      this.svg(`<clipPath id="${id}"><path d="${d}"/></clipPath><rect x="${x}" y="${y}" width="9" height="${h}" fill="${o.faixa}" clip-path="url(#${id})"/>`);
    }
    return this;
  }

  /** Barra de progresso chanfrada (0 a 1). */
  barra(x: number, y: number, w: number, h: number, pct: number, o: { de?: string; ate?: string; corte?: number } = {}): this {
    const p = Math.max(0, Math.min(1, pct));
    const id = `b${this.n++}`;
    const c = o.corte ?? Math.round(h / 2.6);
    this.svg(`<defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${o.de ?? COR.marca}"/><stop offset="1" stop-color="${o.ate ?? COR.neon}"/></linearGradient></defs><path d="${chanfro(x, y, w, h, c)}" fill="#060A18" stroke="${COR.fio}" stroke-width="2"/>`);
    if (p > 0) {
      const lw = Math.max(h, (w - 6) * p);
      this.svg(`<path d="${chanfro(x + 3, y + 3, lw, h - 6, Math.max(2, c - 2))}" fill="url(#${id})"/><path d="M${x + 3 + c},${y + 5.5} L${x + lw - 2},${y + 5.5}" stroke="#fff" stroke-width="3" opacity="0.35"/>`);
    }
    return this;
  }

  /** Barra em blocos (sessões, vagas, atributos). `teto`: até onde dá para chegar; o resto sai riscado. */
  blocos(x: number, y: number, w: number, h: number, cheio: number, total: number, o: { cor?: string; teto?: number; extra?: number; corExtra?: string; gap?: number } = {}): this {
    const gap = o.gap ?? 5;
    const bw = (w - gap * (total - 1)) / total;
    let s = "";
    for (let i = 0; i < total; i++) {
      const bx = x + i * (bw + gap);
      const on = i < cheio;
      const ex = !on && i < cheio + (o.extra ?? 0);
      const fora = o.teto !== undefined && i >= o.teto;
      const k = Math.min(6, bw / 4);
      const cor = on ? (o.cor ?? COR.marca) : ex ? (o.corExtra ?? COR.ok) : fora ? "#0A1024" : "#1A2654";
      s += `<path d="M${(bx + k).toFixed(1)},${y} L${(bx + bw).toFixed(1)},${y} L${(bx + bw - k).toFixed(1)},${y + h} L${bx.toFixed(1)},${y + h} Z" fill="${cor}"${fora ? ' opacity="0.75"' : ""}/>`;
      if (on || ex) s += `<path d="M${(bx + k).toFixed(1)},${y} L${(bx + bw).toFixed(1)},${y} L${(bx + bw - 1.5).toFixed(1)},${y + h * 0.28} L${(bx + k - 1.5).toFixed(1)},${y + h * 0.28} Z" fill="#fff" opacity="0.3"/>`;
    }
    return this.svg(s);
  }

  /** Etiqueta pequena com fundo (estado, raridade). `y` é o meio. Largura fixa para alinhar. */
  etiqueta(t: string, x: number, y: number, w: number, o: { cor?: string; cheia?: boolean; size?: number; h?: number } = {}): this {
    const cor = o.cor ?? COR.neon, h = o.h ?? 38;
    this.svg(`<path d="${chanfro(x, y - h / 2, w, h, 9)}" fill="${o.cheia ? cor : COR.painel}" fill-opacity="${o.cheia ? 1 : 0.92}" stroke="${cor}" stroke-width="2"/>`);
    return this.txt(t, x + w / 2, y, o.size ?? 24, { a: "c", fonte: "rotulo", cor: o.cheia ? COR.noite : cor, max: w - 20, min: 18 });
  }

  /** Cenário + escurecimento + moldura na cor da tela. Sem o arquivo do cenário, fica só o degradê da casa. */
  cenario(nome: string | null, o: { escuro?: number } = {}): this {
    const { w, h } = this;
    const k = o.escuro ?? 0.6;
    this.svg(`<defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${COR.noite}"/><stop offset="0.55" stop-color="${COR.fundo}"/><stop offset="1" stop-color="${COR.royal}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#cg)"/>`);
    if (nome) this.buf(doDisco(asset(`art/${nome}.webp`), Math.round(w * ESCALA), Math.round(h * ESCALA), "cover"), 0, 0);
    const linhas = [0.08, 0.19, 0.31, 0.46, 0.58, 0.73, 0.87].map((p, i) => `<line x1="${w * 0.45 + ((i * 89) % 240)}" y1="${h * p + 26}" x2="${w}" y2="${h * p - 20}" stroke="${COR.neon}" stroke-width="${i % 3 ? 1.5 : 3}" opacity="${i % 3 ? 0.1 : 0.18}"/>`).join("");
    this.svg(`<defs>
      <linearGradient id="vz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COR.noite}" stop-opacity="${k * 0.75}"/><stop offset="0.3" stop-color="${COR.noite}" stop-opacity="${k}"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="${Math.min(0.95, k + 0.3)}"/></linearGradient>
      <pattern id="ret" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="6" cy="6" r="2.1" fill="${COR.neon}"/></pattern>
      <linearGradient id="rf" x1="0" x2="1"><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="rm"><rect width="${w}" height="${h}" fill="url(#rf)"/></mask></defs>
      <rect width="${w}" height="${h}" fill="url(#vz)"/><rect width="${w}" height="${h}" fill="url(#ret)" opacity="0.07" mask="url(#rm)"/>${linhas}
      <polygon points="0,150 0,96 120,0 176,0" fill="${this.cor}" opacity="0.28"/><polygon points="196,0 212,0 0,182 0,168" fill="${this.cor}" opacity="0.6"/>`);
    return this;
  }

  /** Cabeçalho padrão: ícone, rótulo ciano e título grande. Ocupa os primeiros 150 px. */
  cabecalho(icone: string, rotulo: string, titulo: string, o: { max?: number } = {}): this {
    const max = o.max ?? this.w - 210;
    this.svg(`<defs><radialGradient id="cb"><stop offset="0" stop-color="${COR.noite}" stop-opacity="0.85"/><stop offset="0.55" stop-color="${COR.noite}" stop-opacity="0.6"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${this.w * 0.38}" cy="78" rx="${this.w * 0.42}" ry="92" fill="url(#cb)"/>`);
    return this.icone(icone, 92, 80, 112)
      .txt(rotulo.toUpperCase(), 166, 50, 25, { fonte: "rotulo", cor: COR.neon, esp: 3.5, max })
      .txt(titulo.toUpperCase(), 164, 100, 58, { fonte: "titulo", esp: 1, tilt: 0.14, max, min: 34 });
  }

  /** Saldo no canto do cabeçalho: ícone + número, alinhado à direita. */
  saldo(icone: string, valor: string, y = 80, w = 214): this {
    const x = this.w - 36 - w;
    return this.painel(x, y - 32, w, 64, { corte: 14, cor: this.cor }).icone(icone, x + 40, y, 50).txt(valor, x + w - 20, y, 34, { a: "d", fonte: "titulo", max: w - 94, min: 20 });
  }

  /** Um arquivo por bloco (um só, se a tela não tem cortes). */
  render(): Promise<Buffer[]> {
    return naFila(() => this.desenhar());
  }

  private async desenhar(): Promise<Buffer[]> {
    const { w, h } = this;
    const W = Math.round(w * ESCALA), H = Math.round(h * ESCALA);
    const desenho = (dentro: string, altura: number, px: number) => Buffer.from(`<svg width="${W}" height="${px}" viewBox="0 0 ${w} ${altura}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${dentro}</svg>`);
    const ops = await Promise.all(this.camadas.map(async (k): Promise<sharp.OverlayOptions | null> => ("svg" in k ? { input: desenho(k.svg, h, H), left: 0, top: 0 } : k.pos())));
    const cheio = await sharp({ create: { width: W, height: H, channels: 4, background: COR.noite } }).composite(ops.filter((o): o is sharp.OverlayOptions => !!o)).raw().toBuffer();
    const ys = [0, ...this.cortes, h];
    const c = 34;
    return Promise.all(
      ys.slice(1).map(async (fim, i) => {
        const a = fim - ys[i], top = Math.round(ys[i] * ESCALA), alto = Math.min(Math.round(a * ESCALA), H - top);
        const borda = `<path d="${chanfro(4, 4, w - 8, a - 8, c)}" fill="none" stroke="${this.cor}" stroke-width="5"/>
      <path d="M${16 + c},17 L250,17 M17,${16 + c} L17,${Math.min(130, a / 2)} M17,${16 + c} L${16 + c},17" stroke="${COR.neon}" stroke-width="2.5" fill="none"/>
      <path d="M${w - 16 - c},${a - 17} L${w - 250},${a - 17} M${w - 17},${a - 16 - c} L${w - 17},${Math.max(a - 130, a / 2)} M${w - 17},${a - 16 - c} L${w - 16 - c},${a - 17}" stroke="${COR.neon}" stroke-width="2.5" fill="none"/>`;
        const pedaco = await sharp(cheio, { raw: { width: W, height: H, channels: 4 } }).extract({ left: 0, top, width: W, height: alto }).raw().toBuffer();
        const mascara = `<path d="${chanfro(1.5, 1.5, w - 3, a - 3, c + 1)}" fill="#fff"/>`;
        // smartSubsample: sem ele, texto colorido fino sai borrado
        return sharp(pedaco, { raw: { width: W, height: alto, channels: 4 } })
          .composite([{ input: desenho(borda, a, alto) }, { input: desenho(mascara, a, alto), blend: "dest-in" }])
          .webp({ quality: 94, alphaQuality: 95, smartSubsample: true, effort: 2 })
          .toBuffer();
      }),
    );
  }
}

// ---------- peças compostas ----------

const POSE: Record<string, string> = { finalizacao: "pose-finalizacao", passe: "pose-passe", drible: "pose-drible", velocidade: "pose-velocidade", defesa: "pose-defesa", fisico: "pose-fisico", reflexo: "pose-reflexo" };

/** Carta de linhagem: jogador anônimo da especialidade, moldura da raridade e o nome na placa. */
export function carta(t: Tela, x: number, y: number, w: number, l: { id?: string; name: string; rarity: Rarity | string; specialty: string }, o: { apagada?: boolean; sub?: string; nova?: boolean } = {}): void {
  const h = Math.round(w * 1.5);
  const cor = RAR[l.rarity];
  const id = `ct${Math.round(x)}_${Math.round(y)}`;
  t.svg(`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${cor}" stop-opacity="0.95"/><stop offset="0.75" stop-color="${COR.noite}"/></linearGradient></defs><path d="${chanfro(x + w * 0.05, y + h * 0.05, w * 0.9, h * 0.9, w * 0.09)}" fill="${COR.noite}"/><path d="${chanfro(x + w * 0.05, y + h * 0.05, w * 0.9, h * 0.9, w * 0.09)}" fill="url(#${id})" opacity="0.8"/>`);
  const propria = l.id && existsSync(asset(`art/carta-${l.id}.webp`));
  const deitada = l.specialty === "defesa" || l.specialty === "reflexo";
  if (propria) t.arte(`carta-${l.id}`, x + w * 0.05, y + h * 0.062, w * 0.9, h * 0.75, { fit: "cover" });
  else t.arte(`${POSE[l.specialty] ?? POSE.finalizacao}${deitada ? "-carta" : ""}`, x + w * 0.1, y + h * 0.09, w * 0.8, h * 0.69, { fit: deitada ? "cover" : "contain" });
  t.arte(`moldura-${l.rarity}`, x, y, w, h);
  t.txt(l.name.toUpperCase(), x + w / 2, y + h * 0.868, Math.round(w * 0.135), { a: "c", fonte: "titulo", max: w * 0.76, min: Math.round(w * 0.07), esp: 0.5 });
  if (o.nova) t.etiqueta("NOVA", x + w * 0.58, y + h * 0.75, w * 0.36, { cor: COR.ok, cheia: true, size: Math.max(18, Math.round(w * 0.11)), h: Math.max(28, Math.round(w * 0.16)) });
  else if (o.sub) t.etiqueta(o.sub, x + w * 0.65, y + h * 0.75, w * 0.29, { cor, size: Math.max(18, Math.round(w * 0.11)), h: Math.max(28, Math.round(w * 0.16)) });
  if (o.apagada) t.svg(`<path d="${chanfro(x, y, w, h, w * 0.1)}" fill="${COR.noite}" opacity="0.6"/>`);
}

/** Quadro quadrado de item/ícone na cor da raridade. */
export function quadro(t: Tela, x: number, y: number, d: number, icone: string | null, cor: string, o: { canto?: string; op?: number } = {}): void {
  const id = `qd${Math.round(x)}_${Math.round(y)}`;
  t.svg(`<defs><radialGradient id="${id}"><stop offset="0" stop-color="${cor}" stop-opacity="0.5"/><stop offset="1" stop-color="${cor}" stop-opacity="0.06"/></radialGradient></defs><path d="${chanfro(x, y, d, d, d * 0.14)}" fill="${COR.painel}" fill-opacity="0.95"/><path d="${chanfro(x, y, d, d, d * 0.14)}" fill="url(#${id})" stroke="${cor}" stroke-width="3"/>`);
  if (icone) t.icone(icone, x + d / 2, y + d / 2, Math.round(d * 0.78), o.op);
  if (o.canto) {
    t.svg(`<path d="${chanfro(x + d - d * 0.42, y + d - d * 0.28, d * 0.42, d * 0.28, d * 0.07)}" fill="${cor}"/>`);
    t.txt(o.canto, x + d - d * 0.21, y + d - d * 0.14, Math.round(d * 0.19), { a: "c", fonte: "titulo", cor: COR.noite });
  }
}

/** Selo de estado desenhado (feito, trancado), para não depender de emoji. */
export function selo(t: Tela, tipo: "ok" | "nao" | "vazio", cx: number, cy: number, r: number): void {
  if (tipo === "ok") t.svg(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${COR.ok}"/><path d="M${cx - r * 0.45},${cy + r * 0.02} L${cx - r * 0.1},${cy + r * 0.38} L${cx + r * 0.48},${cy - r * 0.34}" fill="none" stroke="${COR.noite}" stroke-width="${r * 0.26}" stroke-linecap="round" stroke-linejoin="round"/>`);
  else if (tipo === "nao") t.svg(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${COR.mal}"/><path d="M${cx - r * 0.36},${cy - r * 0.36} L${cx + r * 0.36},${cy + r * 0.36} M${cx + r * 0.36},${cy - r * 0.36} L${cx - r * 0.36},${cy + r * 0.36}" stroke="#fff" stroke-width="${r * 0.26}" stroke-linecap="round"/>`);
  else t.svg(`<circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="${COR.noite}" stroke="${COR.apagado}" stroke-width="3.5"/>`);
}

const recortes = new Map<string, Promise<Buffer | null>>();
/** Rosto e tronco da carta da linhagem num retângulo com o canto de cima cortado (null: ainda sem arte). */
export function recorteCarta(id: string, lw: number, lh: number): Promise<Buffer | null> {
  const w = Math.round(lw * ESCALA), h = Math.round(lh * ESCALA), c = 19 * ESCALA;
  const k = `${id}|${w}|${h}`;
  let b = recortes.get(k);
  if (!b) {
    const file = asset(`art/carta-${id}.webp`);
    b = !existsSync(file)
      ? Promise.resolve(null)
      : sharp(file)
          .resize(w, h, { fit: "cover", position: "top" })
          .flatten({ background: COR.noite })
          .ensureAlpha()
          .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><path d="M${c},0 L${w},0 L${w},${h} L0,${h} L0,${c} Z" fill="#fff"/></svg>`), blend: "dest-in" }])
          .png()
          .toBuffer();
    b.catch(() => recortes.delete(k));
    recortes.set(k, b);
  }
  return b;
}
