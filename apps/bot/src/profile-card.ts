// Cartão do /perfil (imagem 1200×420 gerada na hora com sharp, no molde da skill banner-discord):
// foto da ficha numa moldura chanfrada, nome, linhagem, nível com barra de XP, radar dos atributos com o teto
// da linhagem e os chips de Traço, Flow e Fôlego. Sem foto: avatar do Discord; sem nada: silhueta.

import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { ATTR_LABEL, FLOW_UNLOCK_LEVEL, getFlow, getLineage, getTrait, levelFromXp, type AttrKey } from "@ego/content";
import { capsOf, type CharacterRow, type Repo } from "@ego/db";
import { staminaOf } from "./traits-ui";

const asset = (p: string) => fileURLToPath(new URL(`../assets/${p}`, import.meta.url));
const FONT = {
  titulo: { file: asset("fonts/Anton-Regular.ttf"), name: "Anton" },
  rotulo: { file: asset("fonts/BarlowSemiCondensed-SemiBold.ttf"), name: "Barlow Semi Condensed SemiBold," },
  texto: { file: asset("fonts/Barlow-SemiBold.ttf"), name: "Barlow SemiBold," },
};
type Font = (typeof FONT)[keyof typeof FONT];

const W = 1200, H = 420, CUT = 30, TILT = 0.16;
const T = { g: ["#070B1A", "#0F1A3D", "#1B2F7A"], neon: "#22D3EE", texto: "#FFFFFF", suave: "#8FA6E8", gold: "#F5C542" };
export const RARITY_HEX: Record<string, string> = { comum: "#9CA3AF", rara: "#3B82F6", epica: "#A855F7", lendaria: "#F5C542", mitica: "#22D3EE" };
const RARITY_NAME: Record<string, string> = { comum: "COMUM", rara: "RARA", epica: "ÉPICA", lendaria: "LENDÁRIA", mitica: "MÍTICA" };
const SHORT: Record<AttrKey, string> = { finalizacao: "FIN", passe: "PAS", drible: "DRI", velocidade: "VEL", defesa: "DEF", fisico: "FÍS", reflexo: "REF" };

const chamfer = (x: number, y: number, w: number, h: number, c: number) => `M${x + c},${y} L${x + w},${y} L${x + w},${y + h - c} L${x + w - c},${y + h} L${x},${y + h} L${x},${y + c} Z`;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function txt(t: string, size: number, color: string, font: Font, op: { spacing?: number; tilt?: number; maxW?: number } = {}) {
  const ls = op.spacing ? ` letter_spacing="${Math.round(op.spacing * 1024)}"` : "";
  let buf = await sharp({ text: { text: `<span foreground="${color}"${ls}>${esc(t)}</span>`, font: `${font.name} ${size}`, fontfile: font.file, rgba: true, dpi: 72 } }).png().toBuffer();
  let meta = await sharp(buf).metadata();
  if (op.maxW && meta.width! > op.maxW) {
    buf = await sharp(buf).resize({ width: op.maxW }).png().toBuffer();
    meta = await sharp(buf).metadata();
  }
  if (op.tilt) {
    buf = await sharp(buf).affine([[1, -op.tilt], [0, 1]], { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    meta = await sharp(buf).metadata();
  }
  return { input: buf, w: meta.width!, h: meta.height! };
}

/** Fundo, moldura da foto, barra de XP, radar e chips (tudo em SVG; os textos entram depois). */
function base(o: { rar: string; xpPct: number; radar: { pts: string; cap: string; axes: string; rings: string }; chips: { x: number; w: number; color: string }[] }) {
  const [g0, g1, g2] = T.g;
  const border = chamfer(6, 6, W - 12, H - 12, CUT);
  const lines = [40, 72, 101, 133, 160, 190, 222, 251, 280, 312, 344, 371]
    .map((y, i) => `<line x1="${560 + ((i * 89) % 240)}" y1="${y + 20}" x2="${W}" y2="${y - 26}" stroke="${T.neon}" stroke-width="${i % 3 === 0 ? 3 : 1.4}" opacity="${i % 3 === 0 ? 0.22 : 0.1}" stroke-linecap="round"/>`)
    .join("");
  const chips = o.chips.map((c) => `<path d="${chamfer(c.x, 332, c.w, 52, 12)}" fill="#0B1430" fill-opacity="0.88" stroke="${c.color}" stroke-width="2"/><rect x="${c.x + 10}" y="344" width="5" height="28" rx="2" fill="${c.color}"/>`).join("");
  return Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g0}"/><stop offset="0.55" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient>
    <pattern id="ret" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="6" cy="6" r="2.1" fill="${T.neon}"/></pattern>
    <linearGradient id="fr" x1="0" y1="0" x2="1" y2="0"><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="mr"><rect width="${W}" height="${H}" fill="url(#fr)"/></mask>
    <linearGradient id="xp" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3B6CFF"/><stop offset="1" stop-color="${T.neon}"/></linearGradient>
    <radialGradient id="rg" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${o.rar}" stop-opacity="0.28"/><stop offset="1" stop-color="${o.rar}" stop-opacity="0"/></radialGradient>
    <filter id="b" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="5"/></filter>
    <clipPath id="c"><path d="${border}"/></clipPath>
  </defs>
  <path d="${border}" fill="url(#g)"/>
  <g clip-path="url(#c)">
    <rect width="${W}" height="${H}" fill="url(#ret)" opacity="0.09" mask="url(#mr)"/>
    ${lines}
    <polygon points="250,${H} 520,0 590,0 320,${H}" fill="${o.rar}" opacity="0.10"/>
    <polygon points="600,0 618,0 348,${H} 330,${H}" fill="${o.rar}" opacity="0.30"/>
    <line x1="300" y1="${H + 10}" x2="${W - 40}" y2="-10" stroke="${T.neon}" stroke-width="10" opacity="0.22" filter="url(#b)"/>
    <circle cx="1010" cy="178" r="160" fill="url(#rg)"/>
  </g>
  <!-- moldura da foto -->
  <path d="${chamfer(36, 36, 262, 348, 26)}" fill="#0B1020" stroke="${o.rar}" stroke-width="5"/>
  <!-- barra de XP -->
  <path d="${chamfer(470, 262, 380, 22, 8)}" fill="#0B1430" stroke="#2A3B7A" stroke-width="1.5"/>
  ${o.xpPct > 0 ? `<path d="${chamfer(472, 264, Math.max(10, 376 * o.xpPct), 18, 7)}" fill="url(#xp)"/>` : ""}
  <!-- radar -->
  ${o.radar.rings}
  ${o.radar.axes}
  <polygon points="${o.radar.cap}" fill="none" stroke="${T.gold}" stroke-width="2" stroke-dasharray="6 5" opacity="0.85"/>
  <polygon points="${o.radar.pts}" fill="${o.rar}" fill-opacity="0.38" stroke="${o.rar}" stroke-width="3" stroke-linejoin="round"/>
  ${chips}
  <path d="${border}" fill="none" stroke="${o.rar}" stroke-width="5"/>
  <path d="M${18 + CUT},18 L300,18 M18,${18 + CUT} L18,140" stroke="${T.neon}" stroke-width="2.5" fill="none"/>
  <path d="M${W - 18 - CUT},${H - 18} L${W - 300},${H - 18} M${W - 18},${H - 18 - CUT} L${W - 18},${H - 140}" stroke="${T.neon}" stroke-width="2.5" fill="none"/>
</svg>`);
}

const SILHOUETTE = Buffer.from(`<svg width="258" height="344" xmlns="http://www.w3.org/2000/svg"><rect width="258" height="344" fill="#111a3a"/><circle cx="129" cy="130" r="56" fill="#22305f"/><path d="M24 344c0-72 47-120 105-120s105 48 105 120z" fill="#22305f"/></svg>`);

async function photoOf(repo: Repo, c: CharacterRow, avatar: string | null): Promise<Buffer> {
  const f = repo.fichas.approvedOf(c.discordId);
  const img = f ? repo.fichas.image(f.id) : null;
  let src: Buffer | null = img ? Buffer.from(img.data) : null;
  if (!src && avatar) {
    try {
      const r = await fetch(avatar.replace(/size=\d+/, "size=512"), { signal: AbortSignal.timeout(4000) });
      if (r.ok) src = Buffer.from(await r.arrayBuffer());
    } catch {
      /* sem avatar: silhueta */
    }
  }
  const mask = Buffer.from(`<svg width="258" height="344" xmlns="http://www.w3.org/2000/svg"><path d="${chamfer(0, 0, 258, 344, 24)}" fill="#fff"/></svg>`);
  const fade = Buffer.from(`<svg width="258" height="344" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="#070B1A" stop-opacity="0"/><stop offset="1" stop-color="#070B1A" stop-opacity="0.75"/></linearGradient></defs><rect width="258" height="344" fill="url(#f)"/></svg>`);
  let pic: Buffer;
  try {
    pic = await sharp(src ?? SILHOUETTE).rotate().resize(258, 344, { fit: "cover", position: "attention" }).png().toBuffer();
  } catch {
    pic = await sharp(SILHOUETTE).png().toBuffer();
  }
  return sharp(pic).composite([{ input: fade }, { input: mask, blend: "dest-in" }]).png().toBuffer();
}

/** Gera o cartão do perfil. */
export async function profileCard(repo: Repo, c: CharacterRow, avatar: string | null): Promise<Buffer> {
  const l = getLineage(c.lineages[0]);
  const rar = RARITY_HEX[l?.rarity ?? "comum"];
  const lv = levelFromXp(c.xpTotal);
  const xpPct = lv.need ? lv.into / lv.need : 1;
  const caps = capsOf(c);
  const keys: AttrKey[] = c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"];

  // radar
  const cx = 1010, cy = 178, R = 100, MAXV = 20;
  const at = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const poly = (vals: number[]) => vals.map((v, i) => at(i, (R * Math.max(0.06, Math.min(MAXV, v))) / MAXV).map((n) => n.toFixed(1)).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${keys.map((_, i) => at(i, R * k).map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="#3B4C8F" stroke-width="${k === 1 ? 2 : 1}" opacity="${k === 1 ? 0.9 : 0.5}"/>`).join("");
  const axes = keys.map((_, i) => { const [x, y] = at(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#3B4C8F" stroke-width="1" opacity="0.6"/>`; }).join("");

  // chips: Traço · Flow · Fôlego
  const trait = c.traits?.[0] ? getTrait(c.traits[0]) : undefined;
  const flow = getFlow(c.flows?.equipped);
  const st = staminaOf(c);
  const chips = [
    { x: 330, w: 270, label: "TRAÇO", value: trait ? trait.name : c.traitPending ? "Escolha pendente" : "Sem traço", color: trait ? RARITY_HEX[trait.rarity] : "#56648f" },
    { x: 612, w: 270, label: "FLOW", value: flow ? flow.name : c.level >= FLOW_UNLOCK_LEVEL ? "Escolha no site" : `Nível ${FLOW_UNLOCK_LEVEL}`, color: flow ? T.neon : "#56648f" },
    { x: 894, w: 270, label: "FÔLEGO", value: `${st.max} máx · +${st.regen}/turno`, color: "#4ADE80" },
  ];

  const svg = base({ rar, xpPct, radar: { pts: poly(keys.map((k) => c.attrs[k])), cap: poly(keys.map((k) => caps[k])), axes, rings }, chips });

  const [label, name, sub, lvLabel, lvNum, xpTxt, photo, ...rest] = await Promise.all([
    txt("EGO · REGISTRO DE JOGADOR", 20, T.neon, FONT.rotulo, { spacing: 4 }),
    txt(c.name.toUpperCase(), 62, T.texto, FONT.titulo, { spacing: 1, tilt: TILT, maxW: 560 }),
    txt(`${l?.name ?? "?"} · ${RARITY_NAME[l?.rarity ?? "comum"]} · ${c.position === "goleiro" ? "GOLEIRO" : "LINHA"}`, 26, rar, FONT.rotulo, { spacing: 1.5, maxW: 520 }),
    txt("NÍVEL", 20, T.suave, FONT.rotulo, { spacing: 3 }),
    txt(String(lv.level), 92, T.texto, FONT.titulo, { tilt: TILT }),
    txt(lv.need ? `${lv.into.toLocaleString("pt-BR")} / ${lv.need.toLocaleString("pt-BR")} XP` : `PRESTÍGIO ${lv.prestige.level}`, 20, T.suave, FONT.texto),
    photoOf(repo, c, avatar),
    ...chips.flatMap((ch) => [txt(ch.label, 15, ch.color, FONT.rotulo, { spacing: 2.5 }), txt(ch.value, 21, T.texto, FONT.texto, { maxW: ch.w - 34 })]),
    ...keys.map((k) => txt(`${SHORT[k]} ${c.attrs[k]}`, 18, T.texto, FONT.rotulo, { spacing: 1 })),
  ]);
  const chipTxt = rest.slice(0, chips.length * 2);
  const axisTxt = rest.slice(chips.length * 2);

  const comp: sharp.OverlayOptions[] = [
    { input: photo, left: 38, top: 38 },
    { input: label.input, left: 334, top: 44 },
    { input: name.input, left: 330, top: 74 },
    { input: sub.input, left: 336, top: 74 + name.h + 4 },
    { input: lvLabel.input, left: 344, top: 210 },
    { input: lvNum.input, left: 336, top: 228 },
    { input: xpTxt.input, left: 472, top: 232 },
  ];
  chips.forEach((ch, i) => {
    comp.push({ input: chipTxt[i * 2].input, left: ch.x + 24, top: 338 });
    comp.push({ input: chipTxt[i * 2 + 1].input, left: ch.x + 24, top: 356 });
  });
  keys.forEach((_, i) => {
    const [x, y] = at(i, R + 26);
    const t = axisTxt[i];
    comp.push({ input: t.input, left: Math.round(x - t.w / 2), top: Math.round(y - t.h / 2) });
  });
  return sharp(svg).composite(comp).png({ compressionLevel: 8 }).toBuffer();
}

export const ATTR_NAMES = ATTR_LABEL;
