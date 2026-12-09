// Artes geradas na hora para os Jogos Regionais (sharp, sem navegador): cronograma de confrontos (uma faixa por
// jogo com brasão, nome, horário e VS, no molde dos cronogramas de liga), mata-mata e campeão. Os brasões vêm de
// assets/icons/escola-<id>.png (scripts/escudos.ts). Toda função devolve o PNG pronto para anexar.

import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getRegionalTeam } from "@ego/content";

const asset = (p: string) => fileURLToPath(new URL(`../assets/${p}`, import.meta.url));
const icon = (p: string) => fileURLToPath(new URL(`../../../assets/icons/${p}`, import.meta.url));

const FONT = {
  titulo: { file: asset("fonts/Anton-Regular.ttf"), name: "Anton" },
  rotulo: { file: asset("fonts/BarlowSemiCondensed-SemiBold.ttf"), name: "Barlow Semi Condensed SemiBold," },
  texto: { file: asset("fonts/Barlow-SemiBold.ttf"), name: "Barlow SemiBold," },
};
type Font = (typeof FONT)[keyof typeof FONT];

const W = 1200;
const NAVY = "#070B1A";
const GOLD = "#F5C542";
const CYAN = "#22D3EE";
const TZ = process.env.EGO_TZ || "America/Sao_Paulo";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const teamColor = (id: string | null) => (id ? (id === "hakuho" ? "#B9C4D6" : hex(getRegionalTeam(id)?.color ?? 0x3b6cff)) : "#4B5563");

/** "20h00" no fuso do servidor (EGO_TZ). */
export function hourLabel(ms: number): string {
  const p = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ, hour12: false }).formatToParts(new Date(ms));
  return `${p.find((x) => x.type === "hour")?.value ?? "00"}h${p.find((x) => x.type === "minute")?.value ?? "00"}`;
}

async function text(t: string, size: number, color: string, font: Font, o: { spacing?: number; slant?: number; width?: number } = {}) {
  const ls = o.spacing ? ` letter_spacing="${Math.round(o.spacing * 1024)}"` : "";
  let buf = await sharp({ text: { text: `<span foreground="${color}"${ls}>${esc(t)}</span>`, font: `${font.name} ${size}`, fontfile: font.file, rgba: true, dpi: 72, ...(o.width ? { width: o.width } : {}) } })
    .png()
    .toBuffer();
  if (o.slant) buf = await sharp(buf).affine([[1, -o.slant], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const m = await sharp(buf).metadata();
  return { input: buf, w: m.width!, h: m.height! };
}

/** Texto que cabe numa largura (reduz o tamanho até caber). */
async function fit(t: string, size: number, color: string, font: Font, max: number, o: { spacing?: number; slant?: number } = {}) {
  let s = size;
  let r = await text(t, s, color, font, o);
  while (r.w > max && s > 14) {
    s -= 4;
    r = await text(t, s, color, font, o);
  }
  return r;
}

async function crest(id: string | null, size: number): Promise<Buffer> {
  if (id && getRegionalTeam(id)) return sharp(icon(`escola-${id}.png`)).resize(size, size).png().toBuffer();
  // lugar ainda indefinido: escudo vazio com "?"
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg"><path d="M256,40 L440,92 Q446,300 256,472 Q66,300 72,92 Z" fill="#1F2937" stroke="#0A0F24" stroke-width="16"/><path d="M256,40 L440,92 Q446,300 256,472 Q66,300 72,92 Z" fill="none" stroke="#6B7280" stroke-width="12" transform="translate(256 256) scale(0.86) translate(-256 -256)"/><text x="256" y="330" font-family="Arial Black, Arial" font-size="230" font-weight="900" fill="#9CA3AF" text-anchor="middle">?</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function background(h: number, accent: string): Buffer {
  const lines = Array.from({ length: 14 }, (_, i) => {
    const y = (i * 97) % h;
    return `<line x1="${-50}" y1="${y + 80}" x2="${W + 50}" y2="${y - 80}" stroke="${CYAN}" stroke-width="${i % 3 ? 1.2 : 2.5}" opacity="${i % 3 ? 0.08 : 0.16}"/>`;
  }).join("");
  return Buffer.from(`<svg width="${W}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#0F1A3D"/><stop offset="0.5" stop-color="${NAVY}"/><stop offset="1" stop-color="#05070F"/></linearGradient>
    <pattern id="d" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="6" cy="6" r="2" fill="#FFFFFF"/></pattern>
    <radialGradient id="glow" cx="0.5" cy="0" r="0.7"><stop offset="0" stop-color="${accent}" stop-opacity="0.45"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${h}" fill="url(#g)"/>
  <rect width="${W}" height="${h}" fill="url(#glow)"/>
  <rect width="${W}" height="${h}" fill="url(#d)" opacity="0.05"/>
  ${lines}
  <rect x="6" y="6" width="${W - 12}" height="${h - 12}" rx="18" fill="none" stroke="${accent}" stroke-width="4" opacity="0.8"/>
</svg>`);
}

/** Faixa de um confronto: metade esquerda na cor do mandante, metade direita na do visitante, VS no meio. */
function rowSvg(h: number, home: string, away: string, live: boolean): Buffer {
  const cut = 40;
  return Buffer.from(`<svg width="${W - 60}" height="${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${home}" stop-opacity="0.75"/><stop offset="0.48" stop-color="${home}" stop-opacity="0.12"/></linearGradient>
    <linearGradient id="r" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${away}" stop-opacity="0.75"/><stop offset="0.48" stop-color="${away}" stop-opacity="0.12"/></linearGradient>
    <clipPath id="c"><path d="M${cut},0 L${W - 60},0 L${W - 60 - cut},${h} L0,${h} Z"/></clipPath>
  </defs>
  <path d="M${cut},0 L${W - 60},0 L${W - 60 - cut},${h} L0,${h} Z" fill="#0B1226"/>
  <g clip-path="url(#c)">
    <rect width="${(W - 60) / 2 + 30}" height="${h}" fill="url(#l)"/>
    <rect x="${(W - 60) / 2 - 30}" width="${(W - 60) / 2 + 30}" height="${h}" fill="url(#r)"/>
    <path d="M${(W - 60) / 2 + 26},0 L${(W - 60) / 2 + 56},0 L${(W - 60) / 2 - 26},${h} L${(W - 60) / 2 - 56},${h} Z" fill="#05070F" opacity="0.65"/>
    <path d="M0,${h * 0.55} L${W},${h * 0.2}" stroke="#FFFFFF" stroke-width="1.5" opacity="0.1"/>
  </g>
  <path d="M${cut},0 L${W - 60},0 L${W - 60 - cut},${h} L0,${h} Z" fill="none" stroke="${live ? "#FF4D5E" : GOLD}" stroke-width="3" opacity="0.85"/>
</svg>`);
}

export interface ArtMatch {
  home: string | null;
  away: string | null;
  /** Rótulo no lugar do nome quando a equipe ainda não existe ("1º do Grupo A"). */
  homeLabel?: string;
  awayLabel?: string;
  at: number;
  /** Etiqueta pequena acima do horário ("GRUPO A", "SEMIFINAL"). */
  tag?: string;
  score?: [number, number] | null;
  live?: boolean;
}

/**
 * Cronograma: título grande ("1ª RODADA"), linha de apoio ("JOGOS REGIONAIS · FASE DE GRUPOS") e uma faixa por
 * jogo com brasão, nome da escola, horário (ou placar) e VS.
 */
export async function scheduleArt(o: { title: string; subtitle: string; matches: ArtMatch[]; accent?: string }): Promise<Buffer> {
  const accent = o.accent ?? GOLD;
  const rowH = 168;
  const gapY = 18;
  const head = 190;
  const H = head + o.matches.length * (rowH + gapY) + 30;
  const parts: sharp.OverlayOptions[] = [];
  const title = await fit(o.title.toUpperCase(), 92, "#FFFFFF", FONT.titulo, W - 120, { spacing: 2, slant: 0.12 });
  const sub = await fit(o.subtitle.toUpperCase(), 30, accent, FONT.rotulo, W - 160, { spacing: 6 });
  parts.push({ input: title.input, left: Math.round((W - title.w) / 2), top: 26 });
  parts.push({ input: sub.input, left: Math.round((W - sub.w) / 2), top: 30 + title.h + 4 });
  const crestSize = 128;
  const half = (W - 60) / 2;
  for (const [i, m] of o.matches.entries()) {
    const y = head + i * (rowH + gapY);
    parts.push({ input: rowSvg(rowH, teamColor(m.home), teamColor(m.away), !!m.live), left: 30, top: y });
    // brasões nas pontas
    parts.push({ input: await crest(m.home, crestSize), left: 30 + 40, top: y + (rowH - crestSize) / 2 });
    parts.push({ input: await crest(m.away, crestSize), left: 30 + (W - 60) - 40 - crestSize, top: y + (rowH - crestSize) / 2 });
    // nomes (com a sigla embaixo)
    const nameOf = (id: string | null, label?: string) => (id ? getRegionalTeam(id)?.name ?? id : label ?? "A definir");
    const subOf = (id: string | null) => (id ? (getRegionalTeam(id)?.motto ?? "") : "a definir");
    const maxName = half - crestSize - 150;
    const hn = await fit(nameOf(m.home, m.homeLabel).toUpperCase(), m.home ? 54 : 38, "#FFFFFF", FONT.titulo, maxName, { slant: 0.1 });
    const an = await fit(nameOf(m.away, m.awayLabel).toUpperCase(), m.away ? 54 : 38, "#FFFFFF", FONT.titulo, maxName, { slant: 0.1 });
    const hs = await fit(subOf(m.home), 22, "#C7D2FE", FONT.texto, maxName);
    const as = await fit(subOf(m.away), 22, "#C7D2FE", FONT.texto, maxName);
    const xL = 30 + 40 + crestSize + 22;
    const xR = 30 + (W - 60) - 40 - crestSize - 22;
    const block = hn.h + 4 + hs.h;
    parts.push({ input: hn.input, left: xL, top: Math.round(y + (rowH - block) / 2) });
    parts.push({ input: hs.input, left: xL, top: Math.round(y + (rowH - block) / 2 + hn.h + 4) });
    parts.push({ input: an.input, left: xR - an.w, top: Math.round(y + (rowH - block) / 2) });
    parts.push({ input: as.input, left: xR - as.w, top: Math.round(y + (rowH - block) / 2 + an.h + 4) });
    // centro: etiqueta, horário (ou placar) e VS
    const cx = 30 + half;
    const top = m.score ? `${m.score[0]}  ×  ${m.score[1]}` : hourLabel(m.at);
    const t1 = await text(top, m.score ? 46 : 34, m.live ? "#FF8A95" : GOLD, FONT.titulo, { spacing: 1 });
    const vs = await sharp(icon("confronto-vs.png")).resize(78, 78).png().toBuffer();
    const tag = m.tag ? await text(m.tag.toUpperCase(), 18, CYAN, FONT.rotulo, { spacing: 4 }) : null;
    let cy = y + 10;
    if (tag) {
      parts.push({ input: tag.input, left: Math.round(cx - tag.w / 2), top: cy });
      cy += tag.h + 2;
    }
    parts.push({ input: t1.input, left: Math.round(cx - t1.w / 2), top: cy });
    if (!m.score) parts.push({ input: vs, left: Math.round(cx - 39), top: Math.min(y + rowH - 84, cy + t1.h + 4) });
  }
  return sharp(background(H, accent)).composite(parts).png({ compressionLevel: 9 }).toBuffer();
}

/** Banner do campeão: brasão grande, nome da escola e o placar da final. */
export async function championArt(o: { team: string; final?: string }): Promise<Buffer> {
  const H = 340;
  const color = teamColor(o.team);
  const t = getRegionalTeam(o.team);
  const parts: sharp.OverlayOptions[] = [];
  parts.push({ input: await crest(o.team, 250), left: 70, top: 45 });
  const label = await text("CAMPEÃ DOS JOGOS REGIONAIS", 28, GOLD, FONT.rotulo, { spacing: 6 });
  const name = await fit((t?.name ?? o.team).toUpperCase(), 120, "#FFFFFF", FONT.titulo, W - 420, { spacing: 2, slant: 0.12 });
  const sub = await fit(o.final ?? t?.motto ?? "", 30, "#C7D2FE", FONT.texto, W - 420);
  const x = 360;
  const block = label.h + 6 + name.h + 6 + sub.h;
  const y0 = Math.round((H - block) / 2);
  parts.push({ input: label.input, left: x, top: y0 });
  parts.push({ input: name.input, left: x, top: y0 + label.h + 6 });
  parts.push({ input: sub.input, left: x, top: y0 + label.h + 6 + name.h + 6 });
  return sharp(background(H, color)).composite(parts).png({ compressionLevel: 9 }).toBuffer();
}
