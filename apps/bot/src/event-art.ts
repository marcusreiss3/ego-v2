// Artes geradas na hora para os Jogos Regionais (sharp, sem navegador): cronograma de confrontos (uma faixa por
// jogo com brasão, nome, horário e VS, no molde dos cronogramas de liga), mata-mata e campeão. Os brasões vêm de
// assets/icons/escola-<id>.png (scripts/escudos.ts). Toda função devolve o PNG pronto para anexar.

import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { naFila } from "./fila";
import { EVENT_RULES, LINEUP_ORDER, LINEUP_TAG, REGIONAL_TEAMS, STAGE_LABEL, botRefId, getMode, getRegionalTeam, getSchoolBot, inSpotArea, isBotRef } from "@ego/content";
import type { EventMatch, EventRow, PlayerLine, Repo, TeamView } from "@ego/db";
import { ALTURA_MAX, COR, Tela, chanfro, hexagono } from "./art/kit";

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

/** "23/12 · 20h00" ou, com janela, "23/12 · 15h–20h". */
const dayHourLabel = (ms: number, janelaMs = 0) => `${new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: TZ }).format(ms)} · ${janelaMs ? `${hourLabel(ms).replace(/h00$/, "h")}–${hourLabel(ms + janelaMs).replace(/h00$/, "h")}` : hourLabel(ms)}`;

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

const crests = new Map<string, Promise<Buffer>>();
function crest(id: string | null, size: number): Promise<Buffer> {
  const k = `${id}|${size}`;
  let b = crests.get(k);
  if (!b) {
    b = drawCrest(id, size);
    b.catch(() => crests.delete(k));
    crests.set(k, b);
  }
  return b;
}

async function drawCrest(id: string | null, size: number): Promise<Buffer> {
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
export async function scheduleArt(o: { title: string; subtitle: string; matches: ArtMatch[]; accent?: string; janelaMs?: number }): Promise<Buffer> {
  const accent = o.accent ?? GOLD;
  const junto = o.matches.length > 3; // quatro jogos: faixas mais baixas, para caber na altura do Discord
  const rowH = junto ? 122 : 168;
  const gapY = junto ? 12 : 18;
  const head = junto ? 170 : 190;
  const H = head + o.matches.length * (rowH + gapY) + 30;
  const parts: sharp.OverlayOptions[] = [];
  const title = await fit(o.title.toUpperCase(), junto ? 80 : 92, "#FFFFFF", FONT.titulo, W - 120, { spacing: 2, slant: 0.12 });
  const sub = await fit(o.subtitle.toUpperCase(), 30, accent, FONT.rotulo, W - 160, { spacing: 6 });
  parts.push({ input: title.input, left: Math.round((W - title.w) / 2), top: 26 });
  parts.push({ input: sub.input, left: Math.round((W - sub.w) / 2), top: 30 + title.h + 4 });
  const crestSize = junto ? 100 : 128;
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
    const top = m.score ? `${m.score[0]}  ×  ${m.score[1]}` : dayHourLabel(m.at, o.janelaMs);
    const t1 = await text(top, m.score ? 46 : 28, m.live ? "#FF8A95" : GOLD, FONT.titulo, { spacing: 1 });
    const vs = await sharp(icon("confronto-vs.png")).resize(junto ? 50 : 78).png().toBuffer();
    const tag = m.tag ? await text(m.tag.toUpperCase(), 18, CYAN, FONT.rotulo, { spacing: 4 }) : null;
    let cy = y + (junto ? 5 : 10);
    if (tag) {
      parts.push({ input: tag.input, left: Math.round(cx - tag.w / 2), top: cy });
      cy += tag.h + 2;
    }
    parts.push({ input: t1.input, left: Math.round(cx - t1.w / 2), top: cy });
    if (!m.score) parts.push({ input: vs, left: Math.round(cx - (junto ? 25 : 39)), top: Math.min(y + rowH - (junto ? 52 : 84), cy + t1.h + 4) });
  }
  return naFila(() => sharp(background(H, accent)).composite(parts).webp({ quality: 94, smartSubsample: true, effort: 3 }).toBuffer());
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

// ---------- telas do evento no molde novo (src/art/kit.ts) ----------

const LARG = 1000;
const MARG = 36;
const corEscola = (id: string | null) => teamColor(id);
const brasao = (t: Tela, id: string | null, cx: number, cy: number, d: number) => (id ? t.icone(`escola-${id}`, cx, cy, d) : t.txt("?", cx, cy, d * 0.6, { a: "c", fonte: "titulo", cor: COR.apagado }));
const nomeEscola = (id: string | null, rotulo = "A definir") => (id ? (getRegionalTeam(id)?.name ?? id) : rotulo);

/** Inscrições: as oito escolas com vagas e capitão. */
export async function escolasArt(times: TeamView[], rotulo: string): Promise<Buffer[]> {
  const total = times.reduce((n, t) => n + t.members.length, 0);
  const t = new Tela(LARG, 612, COR.ouro).cenario("bg-estadio", { escuro: 0.4 }).cabecalho("trofeu-regional", rotulo, "Jogos Regionais", { max: 600 });
  t.txt(total, LARG - MARG - 14, 70, 62, { a: "d", fonte: "titulo", tilt: 0.12, cor: COR.ouro }).txt(total === 1 ? "inscrito" : "inscritos", LARG - MARG - 12, 122, 25, { a: "d", cor: COR.suave });
  const w = (LARG - MARG * 2 - 16) / 2;
  times.forEach((e, i) => {
    const x = MARG + (i % 2) * (w + 16), y = 150 + Math.floor(i / 2) * 111, cor = corEscola(e.team.id), n = e.members.length;
    t.painel(x, y, w, 101, { cor, corte: 20, faixa: cor, op: 0.88 });
    brasao(t, e.team.id, x + 70, y + 51, 86);
    t.txt(e.team.name.toUpperCase(), x + 138, y + 24, 32, { fonte: "titulo", max: 200, min: 22 }).txt(e.full ? "CHEIA" : e.locked ? "TRAVADA" : `${n}/${EVENT_RULES.teamMax}`, x + w - 22, y + 24, 29, { a: "d", fonte: "titulo", cor: e.full ? COR.mal : e.locked ? COR.ouro : COR.suave });
    t.blocos(x + 138, y + 44, w - 164, 17, n, EVENT_RULES.teamMax, { cor: cor === "#B9C4D6" ? COR.prata : cor });
    const gol = e.keeperFull ? "com goleiro" : "gol livre";
    t.txt(e.captain ? `Capitão: ${e.captain.name} · ${gol}` : `Vaga de capitão · ${gol}`, x + 138, y + 79, 24, { cor: e.captain ? COR.texto : COR.ouro, max: w - 160, min: 17 });
  });
  return t.render();
}

/** Sorteio: os dois grupos lado a lado. */
export async function gruposArt(repo: Repo, ev: EventRow): Promise<Buffer[]> {
  const times = repo.events.teams(ev.id);
  const t = new Tela(LARG, 606, COR.ouro).cenario("bg-estadio", { escuro: 0.4 }).cabecalho("trofeu-regional", "Os 2 melhores de cada vão às semifinais", "Grupos sorteados");
  const w = (LARG - MARG * 2 - 20) / 2;
  (["A", "B"] as const).forEach((g, gi) => {
    const x = MARG + gi * (w + 20), cor = gi ? COR.neon : COR.marca;
    t.svg(`<path d="${chanfro(x, 150, w, 54, 16)}" fill="${cor}"/>`).txt(`GRUPO ${g}`, x + w / 2, 177, 36, { a: "c", fonte: "titulo", cor: gi ? COR.noite : COR.texto, esp: 1 });
    (ev.data.groups?.[g] ?? []).forEach((id, i) => {
      const y = 214 + i * 92, n = times.find((q) => q.team.id === id)?.members.length ?? 0, k = corEscola(id);
      t.painel(x, y, w, 82, { cor: k, corte: 16, faixa: k });
      brasao(t, id, x + 60, y + 41, 70);
      t.txt(nomeEscola(id).toUpperCase(), x + 112, y + 28, 33, { fonte: "titulo", max: w - 130 }).txt(n ? `${n} jogador${n > 1 ? "es" : ""}` : "elenco de bots", x + 112, y + 60, 24, { cor: COR.suave });
    });
  });
  return t.render();
}

/** Classificação dos dois grupos e o mata-mata embaixo. */
export async function tabelaArt(repo: Repo, ev: EventRow): Promise<Buffer[]> {
  const ko = repo.events.plannedKnockout(ev.id);
  const t = new Tela(LARG, ko.length ? 1144 : 944, COR.marca).cortar(540, ...(ko.length ? [944] : [])).cenario("bg-ranking", { escuro: 0.62 }).cabecalho("ranking", "Jogos Regionais · fase de grupos", "Classificação");
  const cols: [string, number][] = [["J", 560], ["V", 630], ["E", 700], ["D", 770], ["SG", 848], ["P", 932]];
  (["A", "B"] as const).forEach((g, gi) => {
    const y0 = 182 + gi * 404;
    t.txt(`GRUPO ${g}`, MARG + 4, y0, 34, { fonte: "titulo", tilt: 0.12, cor: gi ? COR.neon : COR.ouro });
    cols.forEach(([c, x]) => t.txt(c, x, y0, 25, { a: "c", fonte: "rotulo", cor: COR.suave }));
    repo.events.standings(ev.id, g).forEach((r, i) => {
      const y = y0 + 28 + i * 78, passa = i < 2;
      t.painel(MARG, y, LARG - MARG * 2, 68, { corte: 14, cor: passa ? COR.ok : COR.fio, faixa: passa ? COR.ok : undefined, fundo: passa ? "#0C1F33" : COR.painel });
      t.txt(i + 1, MARG + 42, y + 34, 36, { a: "c", fonte: "titulo", cor: passa ? COR.ok : COR.suave });
      brasao(t, r.team, MARG + 98, y + 34, 58);
      t.txt(nomeEscola(r.team), MARG + 140, y + 34, 31, { max: 350 });
      const v = [r.played, r.won, r.drawn, r.lost, r.gd > 0 ? `+${r.gd}` : r.gd, r.pts];
      v.forEach((n, k) => t.txt(n, cols[k][1], y + 34, k === 5 ? 40 : 30, { a: "c", fonte: k === 5 ? "titulo" : "texto", cor: k === 5 ? COR.texto : COR.suave }));
    });
  });
  if (ko.length) {
    const y = 972, w = (LARG - MARG * 2 - 24) / 3;
    ko.slice(0, 3).forEach((k, i) => {
      const x = MARG + i * (w + 12), final = k.stage === "final", m = k.real?.status === "encerrada" ? k.real : null, cor = final ? COR.ouro : COR.neon;
      t.painel(x, y, w, 144, { cor, corte: 18, fio: final ? 4 : 2 }).txt(final ? "FINAL" : `SEMIFINAL ${i + 1}`, x + w / 2, y + 24, 24, { a: "c", fonte: "rotulo", esp: 2.5, cor });
      ([[k.home, m?.scoreHome, 62], [k.away, m?.scoreAway, 110]] as const).forEach(([s, gols, dy]) => {
        if (s.team) t.icone(`escola-${s.team}`, x + 38, y + dy, 42);
        t.txt(nomeEscola(s.team, s.label), x + (s.team ? 66 : 20), y + dy, 26, { max: w - (s.team ? 112 : 40), min: 17, cor: s.team ? COR.texto : COR.suave });
        if (gols != null) t.txt(gols, x + w - 18, y + dy, 32, { a: "d", fonte: "titulo" });
      });
    });
  }
  return t.render();
}

/** Placar final de uma partida, com quem fez os gols, quem deu as assistências e o melhor em campo. */
export async function resultadoArt(m: EventMatch, melhor: PlayerLine | null): Promise<Buffer[]> {
  type Conta = "goals" | "assists";
  const quem = (id: string, k: Conta) => m.lines.filter((l) => l.team === id && l.stats[k] > 0).sort((a, b) => b.stats[k] - a.stats[k]).slice(0, 4);
  const linhas = (k: Conta) => Math.max(quem(m.home, k).length, quem(m.away, k).length);
  const n = Math.max(linhas("goals"), 1), na = linhas("assists");
  const hAssist = na ? na * 40 + 44 : 0; // sem assistência na partida, o painel não aparece
  const temMvp = !!melhor;
  const cheia = 440 + n * 40 + hAssist + (temMvp ? 96 : 0) > ALTURA_MAX;
  const yg = cheia ? 400 : 364;
  const H = yg + 76 + n * 40 + hAssist + (temMvp ? 96 : 0);
  const cor = m.winner ? corEscola(m.winner) : COR.marca;
  const t = new Tela(LARG, H, cor).cortar(...(cheia ? [372] : [])).cenario("bg-estadio", { escuro: 0.3 });
  t.svg(`<defs><linearGradient id="ph"><stop offset="0" stop-color="${corEscola(m.home)}" stop-opacity="0.55"/><stop offset="1" stop-color="${corEscola(m.home)}" stop-opacity="0"/></linearGradient><linearGradient id="pa"><stop offset="0" stop-color="${corEscola(m.away)}" stop-opacity="0"/><stop offset="1" stop-color="${corEscola(m.away)}" stop-opacity="0.55"/></linearGradient></defs><polygon points="0,0 460,0 360,${H} 0,${H}" fill="url(#ph)"/><polygon points="640,0 1000,0 1000,${H} 540,${H}" fill="url(#pa)"/>`);
  t.txt(`${STAGE_LABEL[m.stage]}${m.stage === "A" || m.stage === "B" ? ` · rodada ${m.round}` : ""}`.toUpperCase(), LARG / 2, 50, 27, { a: "c", fonte: "rotulo", esp: 4, cor: COR.neon });
  ([[m.home, 180], [m.away, LARG - 180]] as const).forEach(([id, x]) => {
    brasao(t, id, x, 184, 220);
    t.txt(nomeEscola(id).toUpperCase(), x, 322, 42, { a: "c", fonte: "titulo", tilt: 0.1, max: 300, cor: m.winner && m.winner !== id ? COR.suave : COR.texto });
  });
  t.txt(m.scoreHome ?? 0, LARG / 2 - 44, 190, 150, { a: "d", fonte: "titulo", tilt: 0.1 }).txt("x", LARG / 2 + 4, 206, 54, { a: "c", fonte: "titulo", cor: COR.suave }).txt(m.scoreAway ?? 0, LARG / 2 + 48, 190, 150, { fonte: "titulo", tilt: 0.1 });
  if (m.pensHome != null) t.etiqueta(`PÊNALTIS ${m.pensHome} x ${m.pensAway}`, LARG / 2 - 130, 310, 260, { cor: COR.ouro, size: 26, h: 44 });
  else t.txt(m.winner ? "FIM DE JOGO" : "EMPATE", LARG / 2, 310, 27, { a: "c", fonte: "rotulo", esp: 3, cor: COR.suave });
  const painel = (k: Conta, y: number, ls: number, icone: string, rotulo: string, vazio: string) => {
    t.painel(MARG, y, LARG - MARG * 2, ls * 40 + 30, { corte: 18 }).icone(icone, LARG / 2, y + ls * 20 + 3, 38).txt(rotulo, LARG / 2, y + ls * 20 + 36, 18, { a: "c", fonte: "rotulo", esp: 1.5, cor: COR.suave });
    for (const [id, x, a] of [[m.home, MARG + 26, "e"], [m.away, LARG - MARG - 26, "d"]] as const) {
      const l = quem(id, k);
      if (!l.length) t.txt(vazio, x, y + 35, 26, { a, cor: COR.apagado });
      l.forEach((p, i) => t.txt(`${p.name}${p.stats[k] > 1 ? ` ×${p.stats[k]}` : ""}`, x, y + 35 + i * 40, 27, { a, max: 390, min: 19 }));
    }
  };
  painel("goals", yg, n, "bola", "GOLS", "sem gols");
  if (na) painel("assists", yg + n * 40 + 44, na, "acao-passe", "ASSIST.", "sem assistências");
  if (temMvp) t.painel(MARG, H - 108, LARG - MARG * 2, 76, { cor: COR.ouro, corte: 16, faixa: COR.ouro }).icone("despertar", MARG + 60, H - 70, 60).txt("Melhor em campo", MARG + 108, H - 70, 27, { cor: COR.ouro }).txt(`${melhor.name} · ${nomeEscola(melhor.team)}`, LARG - MARG - 24, H - 70, 30, { a: "d", max: 560, min: 20 });
  return t.render();
}

const CAMPO: Record<string, [number, number]> = { G: [0.115, 0.5], "5": [0.305, 0.5], "4": [0.495, 0.5], "2": [0.66, 0.22], "3": [0.66, 0.78], "1": [0.84, 0.5] };

/** Escalação no campo: um marcador por posição, na cor da escola. */
export async function escalacaoArt(repo: Repo, ev: EventRow, time: string): Promise<Buffer[]> {
  const e = getRegionalTeam(time)!, cor = corEscola(time), l = repo.events.lineupOf(ev.id, time);
  const t = new Tela(LARG, 752, cor).cortar(156).cenario(null).cabecalho(`escola-${time}`, "Vale para a próxima partida", `Escalação · ${e.name}`);
  const w = 810, h = 540, x0 = (LARG - w) / 2, y0 = 184;
  t.arte("bg-campo", x0, y0, w, h, { fit: "cover" }).svg(`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="${COR.fio}" stroke-width="2"/>`);
  for (const s of LINEUP_ORDER) {
    const [fx, fy] = CAMPO[s], x = x0 + w * fx, y = y0 + h * fy - 14, v = l[s] ?? null;
    const bot = !v || isBotRef(v), nome = !v ? "Automático" : isBotRef(v) ? (getSchoolBot(botRefId(v))?.name ?? "Bot") : (repo.getCharacter(v)?.name ?? "?");
    t.svg(`<ellipse cx="${x}" cy="${y + 50}" rx="52" ry="13" fill="#000" opacity="0.45"/><polygon points="${hexagono(x, y, 48)}" fill="${bot ? COR.painel : cor}" stroke="${bot ? cor : "#FFFFFF"}" stroke-width="5"/>`);
    t.txt(LINEUP_TAG[s], x, y, 34, { a: "c", fonte: "titulo", cor: COR.texto });
    t.svg(`<path d="${chanfro(x - 73, y + 56, 146, 40, 10)}" fill="${COR.noite}" fill-opacity="0.92" stroke="${bot ? COR.fio : cor}" stroke-width="2"/>`).txt(nome, x, y + 76, 25, { a: "c", max: 130, min: 17, cor: bot ? COR.suave : COR.texto });
  }
  return t.render();
}

/**
 * Posições iniciais no próprio campo: uma casa por quadrado, o time ataca para a direita. O lugar escolhido fica dourado
 * com setas para onde dá para andar; ao lado, quem joga em cada lugar.
 */
export async function posicoesArt(repo: Repo, ev: EventRow, time: string, sel: string): Promise<Buffer[]> {
  const e = getRegionalTeam(time)!, cor = corEscola(time), l = repo.events.lineupOf(ev.id, time), spots = repo.events.spotsOf(ev.id, time);
  const m = getMode(EVENT_RULES.mode), meio = Math.floor(m.width / 2), gy = Math.floor(m.height / 2);
  const cw = Math.floor(594 / (meio + 1)), ch = 42, x0 = MARG, y0 = 178, w = cw * (meio + 1), h = ch * m.height;
  const t = new Tela(LARG, y0 + h + 34, cor).cortar(156).cenario(null).cabecalho(`escola-${time}`, "Onde cada um começa", `Posições · ${e.name}`);
  const fio = `stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="3" fill="none"`;
  let campo = `<clipPath id="cp"><rect x="${x0}" y="${y0}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#cp)">`;
  for (let x = 0; x <= meio; x++) for (let y = 0; y < m.height; y++) campo += `<rect x="${x0 + x * cw}" y="${y0 + y * ch}" width="${cw}" height="${ch}" fill="${(x + y) % 2 ? "#14402C" : "#184A33"}"/>`;
  // gol e linha do meio: ninguém de linha começa ali
  campo += `<rect x="${x0}" y="${y0}" width="${cw}" height="${h}" fill="#000" opacity="0.32"/><rect x="${x0 + meio * cw}" y="${y0}" width="${cw}" height="${h}" fill="#000" opacity="0.32"/>`;
  campo += `<rect x="${x0}" y="${y0 + m.areaRows[0] * ch}" width="${m.areaDepth * cw}" height="${(m.areaRows[1] - m.areaRows[0] + 1) * ch}" ${fio}/><path d="M${x0 + (meio + 0.5) * cw},${y0} v${h}" ${fio}/><ellipse cx="${x0 + (meio + 0.5) * cw}" cy="${y0 + h / 2}" rx="${cw * 1.5}" ry="${ch * 1.5}" ${fio}/></g><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="${COR.fio}" stroke-width="3"/>`;
  t.svg(campo).icone("bola", x0 + (meio + 0.5) * cw, y0 + h / 2, 34);
  const todos: Record<string, { x: number; y: number }> = { ...spots, G: { x: 0, y: gy } };
  // o escolhido primeiro: as setas ficam por baixo de quem está ao lado
  for (const s of [...LINEUP_ORDER].sort((a, b) => Number(b === sel) - Number(a === sel))) {
    const c = todos[s], x = x0 + c.x * cw, y = y0 + c.y * ch, on = s === sel;
    if (on) {
      const cx = x + cw / 2, cy = y + ch / 2, seta = (dx: number, dy: number, d: string) => (inSpotArea({ x: c.x + dx, y: c.y + dy }, EVENT_RULES.mode) ? `<path d="${d}" fill="${COR.ouro}" stroke="${COR.noite}" stroke-width="2"/>` : "");
      t.svg(
        `<rect x="${x - 5}" y="${y - 5}" width="${cw + 10}" height="${ch + 10}" rx="8" fill="${COR.ouro}" opacity="0.35"/>` +
          seta(-1, 0, `M${x - 26},${cy} l15,-12 v24 z`) + seta(1, 0, `M${x + cw + 26},${cy} l-15,-12 v24 z`) + seta(0, -1, `M${cx},${y - 24} l-13,14 h26 z`) + seta(0, 1, `M${cx},${y + ch + 24} l-13,-14 h26 z`),
      );
    }
    t.svg(`<path d="${chanfro(x + 1, y + 1, cw - 2, ch - 2, 9)}" fill="${on ? COR.ouro : s === "G" ? COR.painel : cor}" stroke="#FFFFFF" stroke-width="3"/>`);
    t.txt(LINEUP_TAG[s], x + cw / 2, y + ch / 2, 30, { a: "c", fonte: "titulo", max: cw - 10, min: 20, cor: on ? COR.noite : COR.texto });
  }
  const px = x0 + w + 20, pw = LARG - MARG - px, ph = 74;
  t.txt("ATAQUE  >>>", px + pw / 2, y0 + 22, 30, { a: "c", fonte: "rotulo", esp: 3, cor: COR.neon });
  LINEUP_ORDER.forEach((s, i) => {
    const y = y0 + 52 + i * (ph + 8), v = l[s] ?? null, on = s === sel;
    const nome = !v ? "Automático" : isBotRef(v) ? (getSchoolBot(botRefId(v))?.name ?? "Bot") : (repo.getCharacter(v)?.name ?? "?");
    t.painel(px, y, pw, ph, { corte: 14, cor: on ? COR.ouro : COR.fio, faixa: on ? COR.ouro : undefined });
    t.txt(LINEUP_TAG[s], px + 52, y + ph / 2, 34, { a: "c", fonte: "titulo", cor: on ? COR.ouro : COR.texto }).txt(nome, px + 98, y + ph / 2, 30, { max: pw - 112, min: 20, cor: !v || isBotRef(v) ? COR.suave : COR.texto });
  });
  return t.render();
}

// ---------- banners de evento (pôster no alto do anúncio) ----------

/** Rodapé do pôster: três informações com ícone. */
export function rodapePoster(t: Tela, y: number, itens: { icone: string; rotulo: string; valor: string }[], cor: string): void {
  t.painel(MARG, y, LARG - MARG * 2, 104, { corte: 20, cor, op: 0.9 });
  const w = (LARG - MARG * 2) / itens.length;
  itens.forEach((it, i) => {
    const x = MARG + i * w;
    if (i) t.svg(`<path d="M${x},${y + 24} L${x},${y + 80}" stroke="${cor}" stroke-width="2" opacity="0.6"/>`);
    t.icone(it.icone, x + 56, y + 52, 66).txt(it.rotulo.toUpperCase(), x + 98, y + 34, 22, { fonte: "rotulo", esp: 2, cor }).txt(it.valor, x + 98, y + 70, 30, { max: w - 112, min: 19 });
  });
}

/** Arte do evento inteira no topo, sumindo no azul-noite de baixo (o título entra na transição). */
export function capa(t: Tela, nome: string): void {
  const h = Math.min(Math.round((LARG * 2) / 3), t.h); // tela mais baixa que a arte: corta as sobras de cima e de baixo
  t.cenario(null).arte(nome, 0, 0, LARG, h, { fit: "cover" });
  t.svg(`<defs><linearGradient id="cp" x1="0" y1="0" x2="0" y2="1"><stop offset="0.45" stop-color="${COR.noite}" stop-opacity="0"/><stop offset="0.78" stop-color="${COR.noite}" stop-opacity="0.82"/><stop offset="1" stop-color="${COR.noite}"/></linearGradient></defs><rect width="${LARG}" height="${h + 1}" fill="url(#cp)"/><rect y="${h}" width="${LARG}" height="${t.h - h}" fill="${COR.noite}"/>`);
}

/** Tarja dourada que some nas pontas. */
const tarja = (t: Tela, texto: string, y: number) =>
  t.svg(`<defs><linearGradient id="fa"><stop offset="0" stop-color="${COR.ouro}" stop-opacity="0"/><stop offset="0.18" stop-color="${COR.ouro}"/><stop offset="0.82" stop-color="${COR.ouro}"/><stop offset="1" stop-color="${COR.ouro}" stop-opacity="0"/></linearGradient></defs><rect x="150" y="${y - 27}" width="700" height="54" fill="url(#fa)"/>`).txt(texto.toUpperCase(), LARG / 2, y, 35, { a: "c", fonte: "titulo", cor: COR.noite, esp: 1.5, max: 520 });

/** Pôster dos Jogos Regionais: a taça, a chamada, as oito escolas e as informações do torneio. */
export async function posterRegionalArt(o: { faixa: string; quando: string }): Promise<Buffer[]> {
  const t = new Tela(LARG, 903, COR.ouro).cortar(611);
  capa(t, "banner-regional");
  t.metal("Jogos Regionais", LARG / 2, 462, 136, { a: "c", tilt: 0.1, max: LARG - 100 });
  tarja(t, o.faixa, 555);
  const w = (LARG - MARG * 2) / REGIONAL_TEAMS.length;
  REGIONAL_TEAMS.forEach((e, i) => brasao(t, e.id, MARG + w * (i + 0.5), 701, 112));
  rodapePoster(t, 771, [{ icone: "calendario-evento", rotulo: "Início", valor: o.quando }, { icone: "trofeu-regional", rotulo: "Formato", valor: "Grupos e mata-mata" }, { icone: "apito", rotulo: "Partidas", valor: "5 na linha + goleiro" }], COR.ouro);
  return t.render();
}

/** A grande final: escola contra escola. */
export async function posterFinalArt(home: string, away: string, at: number, janelaMs = 0): Promise<Buffer[]> {
  const t = new Tela(LARG, 806, COR.ouro).cortar(556);
  capa(t, "banner-final");
  t.metal("A grande final", LARG / 2, 470, 124, { a: "c", tilt: 0.1, tom: "ouro", max: LARG - 120 });
  ([[home, 0], [away, 1]] as const).forEach(([id, i]) => {
    const x = i ? LARG - 120 : 120;
    t.svg(`<defs><radialGradient id="pf${i}"><stop offset="0" stop-color="${corEscola(id)}" stop-opacity="0.7"/><stop offset="1" stop-color="${corEscola(id)}" stop-opacity="0"/></radialGradient></defs><circle cx="${x}" cy="680" r="150" fill="url(#pf${i})"/>`);
    brasao(t, id, x, 680, 190);
    t.txt(nomeEscola(id).toUpperCase(), i ? x - 112 : x + 112, 680, 58, { a: i ? "d" : "e", fonte: "titulo", tilt: 0.1, max: 220, min: 30 });
  });
  t.metal("x", LARG / 2, 660, 96, { a: "c" }).etiqueta(dayHourLabel(at, janelaMs), LARG / 2 - 120, 742, 240, { cor: COR.ouro, cheia: true, size: 30, h: 48 });
  return t.render();
}
