// Telas do jogador desenhadas com dados reais: atributos, giro, linhagens, mochila, item, missões, treino, builds,
// ranking, traços, passe, loja, tutorial, criação de ficha e avisos. Cada função devolve o WebP pronto.
// Quem chama decide a mensagem (src/screens.ts etc.); se o desenho falhar, a tela cai na versão em texto.

import {
  ATTR_LABEL,
  BUILD_SLOT2_LEVEL,
  CHECKIN_REWARD,
  FLOW_UNLOCK_LEVEL,
  FOCUS_MATCHES_PER_DAY,
  GACHA_ODDS,
  MATERIAL_LABEL,
  MAX_PLUS,
  MAX_RESONANCE,
  MAX_TRAIT_SLOTS,
  PASS_REWARD_ICON,
  FREE_ROLL_ICON,
  FREE_ROLL_SHORT,
  getCosmetic,
  type PassReward,
  PITY,
  SLOTS,
  TRAINING_CYCLE,
  traitSlotCost,
  TUTORIAL_STEPS,
  UNIQUE_INFO,
  allLineages,
  brl,
  getFlow,
  getLineage,
  getTechnique,
  getTrait,
  itemName,
  itemStats,
  masteryFrame,
  type MasteryFrame,
  levelFromXp,
  packIcon, packTotal,
  statLabel,
  upgradeChance,
  type AttrKey,
  type CosmeticDef,
  type GearSlot,
  type Item,
  type MaterialId,
} from "@ego/content";
import { capsOf, dayKey, lineageSlotsAt, type CharacterRow, type MissionRow, type PassView, type Repo, type SpinResult, type TutorialView } from "@ego/db";
import { photoOf } from "../profile-card";
import { staminaOf } from "../traits-ui";
import { ALTURA_MAX, ATTR_ICONE, COR, RAR, RAR_NOME, Tela, carta, chanfro, recorteCarta, temIcone, fotoChanfrada, fotoHexagono, hexagono, limpo, mil, quadro, quebrar, selo } from "./kit";

const W = 1000;
const M = 36;
const CW = W - M * 2;

/** Molduras dos marcos de maestria. */
const COR_MOLDURA: Record<MasteryFrame, string> = { bronze: "#CD7F32", prata: "#D5DCE8", ouro: "#F5C542" };
export const ICONE_MATERIAL: Record<MaterialId, string> = { travas: "material-travas", couro: "material-couro", tecido: "material-tecido", fragmento: "fragmento", ascensao: "material-ascensao", essencia_comum: "essencia-comum", essencia_rara: "essencia-rara", essencia_epica: "essencia-epica", essencia_lendaria: "essencia-lendaria", essencia_mitica: "essencia-mitica" };
const iconeSlot = (s: GearSlot) => (s === "luvas" ? "luvas-goleiro" : s);
const attrsDe = (c: CharacterRow): AttrKey[] => (c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"]);
const ORDEM = ["mitica", "lendaria", "epica", "rara", "comum"];
const corDe = (c: CharacterRow) => RAR[getLineage(c.lineages[0])?.rarity ?? "comum"];
const slotsDe = (c: CharacterRow) => (Object.keys(SLOTS) as GearSlot[]).filter((s) => !SLOTS[s].keeperOnly || c.position === "goleiro");

/** Título de bloco: traço na cor da tela + rótulo. */
const secao = (t: Tela, nome: string, y: number, direita = "") => {
  t.svg(`<path d="M${M + 6},${y - 13} L${M + 14},${y - 13} L${M + 8},${y + 13} L${M},${y + 13} Z" fill="${t.cor}"/>`);
  t.txt(nome.toUpperCase(), M + 28, y, 27, { fonte: "rotulo", esp: 2.5, cor: COR.texto });
  if (direita) t.txt(direita, W - M, y, 26, { a: "d", cor: COR.suave });
};

// ---------- perfil ----------

/** Arte de moldura (assets/art/perfil/<id>.webp, geometria de apps/activity/client/site/moldura.ts) encolhida para caber na cabeça. */
const MOLD = { k: 0.65, x: 17, y: 23, w: 520, h: 640, fx: 60, fy: 70, fw: 400, fh: 500 };

/** Foto do jogador com a raridade embaixo, dentro da moldura equipada (sem moldura: fio na cor da linhagem). */
function retrato(t: Tela, src: Buffer, rar: keyof typeof RAR, mold?: CosmeticDef): void {
  const cor = RAR[rar];
  const { k } = MOLD;
  // abertura da foto
  const f = mold?.arte ? { x: MOLD.x + MOLD.fx * k, y: MOLD.y + MOLD.fy * k, w: MOLD.fw * k, h: MOLD.fh * k, c: 0 } : mold ? { x: 48, y: 48, w: 276, h: 366, c: 24 } : { x: 38, y: 38, w: 296, h: 386, c: 28 };
  if (mold) {
    const [c1, c2] = mold.preview.colors;
    const cores = mold.fx === "prisma" ? ["#ff2d55", "#ff9f0a", "#ffe600", "#2bff88", "#19e3ff", "#3d6bff", "#b14dff", "#ff3dd4"] : [c1, c2, c1];
    t.svg(`<defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1">${cores.map((q, i) => `<stop offset="${(i / (cores.length - 1)).toFixed(3)}" stop-color="${q}"/>`).join("")}</linearGradient><filter id="mb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>`);
    if (!mold.arte) t.svg(`<path d="${chanfro(34, 34, 304, 394, 30)}" fill="url(#mg)" filter="url(#mb)" opacity="0.8"/><path d="${chanfro(34, 34, 304, 394, 30)}" fill="url(#mg)"/><path d="${chanfro(37, 37, 298, 388, 28)}" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.45"/><path d="${chanfro(f.x - 2, f.y - 2, f.w + 4, f.h + 4, f.c)}" fill="${COR.noite}"/>`);
  } else t.svg(`<path d="${chanfro(34, 34, 304, 394, 30)}" fill="${COR.painel}" stroke="${cor}" stroke-width="5"/>`);
  t.buf(fotoChanfrada(src, f.w, f.h, f.c), f.x, f.y);
  const base = f.y + f.h;
  t.svg(`<defs><linearGradient id="pf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${COR.noite}" stop-opacity="0"/><stop offset="1" stop-color="${COR.noite}"/></linearGradient></defs><rect x="${f.x}" y="${base - 94}" width="${f.w - f.c - 2}" height="94" fill="url(#pf)"/>`);
  if (mold?.arte) t.arte(`perfil/${mold.id}`, MOLD.x, MOLD.y, MOLD.w * k, MOLD.h * k);
  const ry = base - (mold?.arte ? 44 : 34);
  t.icone(`raridade-${rar}`, f.x + 36, ry, 52).txt(RAR_NOME[rar].toUpperCase(), f.x + 68, ry, 27, { fonte: "rotulo", cor, esp: 2 });
}

export async function perfilArt(repo: Repo, c: CharacterRow, avatar: string | null): Promise<Buffer[]> {
  const l = getLineage(c.lineages[0]);
  const cor = corDe(c);
  const lv = levelFromXp(c.xpTotal);
  const caps = capsOf(c);
  const keys = attrsDe(c);
  const gear = repo.equippedItems(c.discordId);
  const ultimas = repo.matchesOf(c.discordId, 8);
  const t = new Tela(W, 1192, cor).cenario("bg-perfil", { escuro: 0.55 }).cortar(462, 994);

  // cabeça: foto, nome, nível
  retrato(t, await photoOf(repo, c, avatar), l?.rarity ?? "comum", getCosmetic(repo.premium.equipped(c.discordId).moldura));
  const x = 372;
  t.txt("EGO · REGISTRO DE JOGADOR", x, 58, 24, { fonte: "rotulo", cor: COR.neon, esp: 3.5 });
  t.txt(c.name.toUpperCase(), x - 2, 114, 66, { fonte: "titulo", tilt: 0.14, esp: 1, max: W - x - 50, min: 34 });
  t.txt(`${l?.name ?? "?"} · ${c.position === "goleiro" ? "Goleiro" : "Linha"} · ${c.team ?? "Sem time"}`, x, 172, 30, { cor: COR.suave, max: W - x - 50 });
  t.painel(x, 204, W - M - x, 112, { cor, corte: 20 });
  t.txt("NÍVEL", x + 26, 232, 22, { fonte: "rotulo", cor: COR.suave, esp: 2 }).txt(lv.level, x + 26, 278, 54, { fonte: "titulo", tilt: 0.12 });
  t.txt(lv.need ? `${mil(lv.into)} / ${mil(lv.need)} XP` : `Prestígio ${lv.prestige.level}`, x + 138, 238, 27);
  if (lv.need) t.txt(`faltam ${mil(lv.need - lv.into)}`, W - M - 22, 238, 24, { a: "d", cor: COR.suave });
  t.barra(x + 136, 264, W - M - x - 160, 30, lv.need ? lv.into / lv.need : lv.prestige.into / lv.prestige.need, { ate: lv.need ? COR.neon : COR.ouro });
  const foco = Math.max(0, FOCUS_MATCHES_PER_DAY - (c.daily.day === dayKey() ? c.daily.matches : 0));
  const bw = (W - M - x - 24) / 3;
  ([["moeda-jogo", mil(c.coins), "moedas"], ["bau", `${foco}/${FOCUS_MATCHES_PER_DAY}`, "foco hoje"], ["trofeu-regional", String(c.streak), "seguidas"]] as const).forEach(([ic, v, r], i) => {
    const bx = x + i * (bw + 12);
    t.painel(bx, 332, bw, 96, { corte: 14 }).icone(ic, bx + 40, 380, 60).txt(v, bx + 78, 366, 34, { fonte: "titulo", max: bw - 90, min: 20 }).txt(r, bx + 78, 402, 24, { cor: COR.suave, max: bw - 88, min: 20 });
  });

  // atributos (esquerda) e linhagens (direita)
  let y = 510;
  const aw = 560;
  secao(t, "Atributos", y);
  keys.forEach((k, i) => {
    const ry = y + 52 + i * 52;
    t.icone(ATTR_ICONE[k], M + 24, ry, 46).txt(ATTR_LABEL[k], M + 60, ry, 27, { max: 150 });
    t.blocos(M + 212, ry - 11, 256, 22, c.attrs[k], 20, { cor: k === l?.specialty ? cor : COR.marca, teto: caps[k], gap: 3 });
    t.txt(`${c.attrs[k]}/${caps[k]}`, M + aw, ry, 30, { a: "d", fonte: "titulo", cor: c.attrs[k] >= caps[k] ? COR.ouro : COR.texto });
  });
  const rx = M + aw + 36, rw = W - M - rx;
  t.txt("LINHAGENS", rx, y, 27, { fonte: "rotulo", esp: 2.5 });
  for (let i = 0; i < 3; i++) {
    const ry = y + 28 + i * 102;
    const g = c.lineages[i] ? getLineage(c.lineages[i]) : null;
    const m = g ? repo.progress.mastery.list(c.discordId, c.lineages).find((q) => q.lineage === g.id) : null;
    // moldura da linhagem: marcos 5, 15 e 30 de maestria
    const mold = masteryFrame(m?.level ?? 1);
    t.painel(rx, ry, rw, 90, { cor: g ? (mold ? COR_MOLDURA[mold] : RAR[g.rarity]) : COR.fio, corte: 14, op: g ? 0.9 : 0.5, ...(mold ? { fio: 6 } : {}) });
    if (g) t.icone(`raridade-${g.rarity}`, rx + 42, ry + 45, 58).txt(g.name, rx + 82, ry + 32, 30, { max: rw - 100 }).txt(`${i ? "secundária" : "principal"} · maestria ${m?.level ?? 1}`, rx + 82, ry + 64, 23, { cor: COR.suave, max: rw - 96, min: 18 });
    else t.icone(i >= lineageSlotsAt(c.level) ? "area-trancada" : "carta-virada", rx + 42, ry + 45, 50, 0.7).txt(i >= lineageSlotsAt(c.level) ? `Nível ${i === 1 ? 10 : 30}` : "Espaço livre", rx + 82, ry + 45, 26, { cor: COR.apagado });
  }

  // traço, flow, fôlego
  y = 874;
  const tr = c.traits[0] ? getTrait(c.traits[0]) : undefined;
  const fl = getFlow(c.flows.equipped);
  const st = staminaOf(c, repo.rosterOf(c.discordId)?.gearFx);
  const cw3 = (CW - 24) / 3;
  ([
    ["despertar", "TRAÇO", tr ? `${tr.name}${c.traits.length > 1 ? ` +${c.traits.length - 1}` : ""}` : c.traitPending ? "Escolha pendente" : "Sem traço", tr ? RAR[tr.rarity] : COR.fio],
    ["fluxo", "FLOW", fl ? fl.name : c.level >= FLOW_UNLOCK_LEVEL ? "Escolha no site" : `Libera no nível ${FLOW_UNLOCK_LEVEL}`, fl ? COR.neon : COR.fio],
    ["folego", "FÔLEGO", `${st.max} · +${st.regen}/turno`, COR.ok],
  ] as const).forEach(([ic, r, v, k], i) => {
    const bx = M + i * (cw3 + 12);
    t.painel(bx, y, cw3, 92, { cor: k, corte: 16, faixa: k }).icone(ic, bx + 52, y + 46, 60).txt(r, bx + 92, y + 28, 22, { fonte: "rotulo", cor: k === COR.fio ? COR.suave : k, esp: 2 }).txt(v, bx + 92, y + 62, 27, { max: cw3 - 108, min: 20 });
  });

  // equipamento e últimas partidas
  y = 1040;
  secao(t, "Equipamento", y);
  slotsDe(c).forEach((s, i) => {
    const it = gear.find((g) => g.slot === s);
    quadro(t, M + i * 102, y + 26, 90, iconeSlot(s), it ? RAR[it.rarity] : COR.fio, { canto: it?.plus ? `+${it.plus}` : undefined, op: it ? 1 : 0.28 });
  });
  const ux = 672;
  t.txt("ÚLTIMAS PARTIDAS", ux, y, 27, { fonte: "rotulo", esp: 2.5 });
  if (!ultimas.length) t.txt("Nenhuma ainda", ux, y + 70, 27, { cor: COR.apagado });
  ultimas.slice(0, 5).forEach((m, i) => {
    const [k, v] = m.winner === "draw" ? [COR.ouro, "E"] : m.winner === m.team ? [COR.ok, "V"] : [COR.mal, "D"];
    const bx = ux + i * 58;
    t.svg(`<path d="${chanfro(bx, y + 40, 50, 62, 10)}" fill="${k}" fill-opacity="0.2" stroke="${k}" stroke-width="2.5"/>`).txt(v, bx + 25, y + 71, 34, { a: "c", fonte: "titulo", cor: k });
  });
  return t.render();
}

// ---------- atributos ----------

export async function atributosArt(c: CharacterRow): Promise<Buffer[]> {
  const caps = capsOf(c);
  const keys = attrsDe(c);
  const t = new Tela(W, 606, COR.marca).cenario("bg-treino", { escuro: 0.72 }).cabecalho("treino", "Distribuir pontos", "Atributos", { max: 480 });
  t.painel(W - M - 270, 42, 270, 78, { cor: c.freePoints ? COR.ok : COR.fio, corte: 16 }).txt(c.freePoints, W - M - 196, 81, 50, { a: "c", fonte: "titulo", cor: c.freePoints ? COR.ok : COR.apagado }).txt("pontos", W - M - 140, 66, 25, { cor: COR.suave }).txt("livres", W - M - 140, 96, 25, { cor: COR.suave });
  keys.forEach((k, i) => {
    const w = (CW - 16) / 2, x = M + (i % 2) * (w + 16), y = 158 + Math.floor(i / 2) * 128;
    const cheio = c.attrs[k] >= caps[k];
    t.painel(x, y, w, 114, { corte: 16, cor: cheio ? COR.ouro : COR.fio });
    t.icone(ATTR_ICONE[k], x + 56, y + 57, 80).txt(ATTR_LABEL[k], x + 108, y + 36, 31, { max: 160 });
    if (c.trained[k]) t.txt(`+${c.trained[k]} treino`, x + 274, y + 38, 22, { cor: COR.ok, max: 80, min: 16 });
    t.blocos(x + 108, y + 66, w - 130, 24, c.attrs[k], 20, { teto: caps[k], cor: cheio ? COR.ouro : COR.marca, gap: 3 });
    t.txt(`${c.attrs[k]}`, x + w - 62, y + 34, 44, { a: "d", fonte: "titulo", cor: cheio ? COR.ouro : COR.texto }).txt(`/${caps[k]}`, x + w - 58, y + 38, 27, { fonte: "titulo", cor: COR.suave });
  });
  t.txt(cheios(keys, c, caps), W / 2, 562, 26, { a: "c", cor: COR.suave, max: CW - 40 });
  return t.render();
}
const cheios = (keys: AttrKey[], c: CharacterRow, caps: Record<AttrKey, number>) => {
  const n = keys.filter((k) => c.attrs[k] >= caps[k]).length;
  return n ? `Dourado = no teto da linhagem (${n} de ${keys.length}) · blocos escuros não abrem com esta linhagem` : "Blocos escuros ficam acima do teto da sua linhagem principal";
};

// ---------- giro ----------

export async function giroArt(c: CharacterRow): Promise<Buffer[]> {
  const goleiro = c.position === "goleiro";
  const rs = (["comum", "rara", "epica", "lendaria", "mitica"] as const).filter((r) => !goleiro || r !== "mitica");
  const pool = allLineages().filter((l) => l.position === c.position);
  const tem = pool.filter((l) => c.owned[l.id]).length;
  const garantias = goleiro ? 1 : 2;
  const t = new Tela(W, 604, COR.ouro).cenario("bg-giro", { escuro: 0.45 }).cabecalho("giro", `Linhagens de ${goleiro ? "goleiro" : "linha"} · você tem ${tem}/${pool.length}`, "Giro de linhagem", { max: 560 }).saldo("moeda-jogo", mil(c.coins));
  const gap = 14, cw = Math.min(190, (CW - gap * (rs.length - 1)) / rs.length);
  const x0 = (W - cw * rs.length - gap * (rs.length - 1)) / 2;
  rs.forEach((r, i) => {
    const p = r === "lendaria" && goleiro ? GACHA_ODDS.lendaria + GACHA_ODDS.mitica : GACHA_ODDS[r];
    const x = x0 + i * (cw + gap);
    const id = `g${i}`;
    t.svg(`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${RAR[r]}" stop-opacity="0.55"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="0.9"/></linearGradient></defs><path d="${chanfro(x, 170, cw, 290, 22)}" fill="${COR.painel}"/><path d="${chanfro(x, 170, cw, 290, 22)}" fill="url(#${id})" stroke="${RAR[r]}" stroke-width="4"/>`);
    // um personagem da raridade por dia, dando preferência a quem o jogador ainda não tem
    const da = pool.filter((l) => l.rarity === r);
    const faltam = da.filter((l) => !c.owned[l.id]);
    const l = (faltam.length ? faltam : da)[Math.floor(Date.now() / 86_400_000) % (faltam.length || da.length || 1)];
    if (l) {
      t.buf(recorteCarta(l.id, Math.round(cw) - 8, 176), x + 4, 174);
      t.svg(`<defs><linearGradient id="gf${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.5" stop-color="${COR.noite}" stop-opacity="0"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="0.95"/></linearGradient></defs><rect x="${x + 4}" y="174" width="${cw - 8}" height="177" fill="url(#gf${i})"/><path d="${chanfro(x, 170, cw, 290, 22)}" fill="none" stroke="${RAR[r]}" stroke-width="4"/>`);
    }
    t.icone(`raridade-${r}`, x + 34, 330, 52);
    t.txt(RAR_NOME[r], x + cw / 2, 374, 30, { a: "c", cor: RAR[r], max: cw - 16 });
    t.txt(`${(p * 100).toLocaleString("pt-BR")}%`, x + cw / 2, 416, 46, { a: "c", fonte: "titulo", max: cw - 16 });
  });
  const linha = (i: number, r: "lendaria" | "mitica", nome: string, feito: number, total: number) => {
    const w = (CW - 16 * (garantias - 1)) / garantias, x = M + i * (w + 16), y = 480;
    t.painel(x, y, w, 96, { cor: RAR[r], corte: 16 }).icone(`raridade-${r}`, x + 50, y + 48, 60).txt(nome, x + 92, y + 32, 28, { max: w - 250 });
    t.barra(x + 92, y + 56, w - 116, 24, feito / total, { de: RAR[r], ate: "#FFFFFF" });
    t.txt(`faltam ${total - feito}`, x + w - 22, y + 32, 30, { a: "d", fonte: "titulo" });
  };
  linha(0, "lendaria", "Garantia lendária", c.pity.sinceLegendary, PITY.lendaria);
  if (!goleiro) linha(1, "mitica", "Garantia mítica", c.pity.sinceMythic, PITY.mitica);
  return t.render();
}

/** Uma carta grande com os dados da linhagem (resultado de giro, criação de ficha, detalhe da coleção). */
export async function linhagemArt(id: string, o: { rotulo: string; estado?: string; nova?: boolean; cenario?: string }): Promise<Buffer[]> {
  const l = getLineage(id)!;
  const cor = RAR[l.rarity];
  const keys = (Object.keys(l.caps) as AttrKey[]).filter((k) => (l.position === "goleiro" ? k !== "finalizacao" : k !== "reflexo"));
  const t = new Tela(W, 612, cor).cenario(o.cenario ?? "bg-giro", { escuro: 0.5 });
  t.svg(`<defs><radialGradient id="lz"><stop offset="0" stop-color="${cor}" stop-opacity="0.55"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient></defs><circle cx="226" cy="306" r="300" fill="url(#lz)"/>`);
  carta(t, 46, 36, 360, l, { nova: o.nova });
  const x = 440, w = W - M - x - 6;
  t.txt(o.rotulo.toUpperCase(), x, 64, 25, { fonte: "rotulo", cor: COR.neon, esp: 3.5, max: w });
  t.txt(l.name.toUpperCase(), x - 2, 122, 70, { fonte: "titulo", tilt: 0.14, max: w, min: 40 });
  t.icone(`raridade-${l.rarity}`, x + 22, 188, 48).txt(`${RAR_NOME[l.rarity]} · ${l.position === "goleiro" ? "Goleiro" : "Linha"}`, x + 54, 188, 31, { cor });
  t.txt(`Estilo: ${l.style}`, x, 234, 28, { cor: COR.suave, max: w });
  t.txt("TETOS DE ATRIBUTO", x, 288, 24, { fonte: "rotulo", esp: 2.5, cor: COR.suave });
  if (o.estado) t.txt(o.estado, x + w, 288, 25, { a: "d", cor: COR.ok, max: 250 });
  keys.forEach((k, i) => {
    const y = 330 + i * 46;
    t.icone(ATTR_ICONE[k], x + 20, y, 40).txt(ATTR_LABEL[k], x + 52, y, 26, { cor: k === l.specialty ? cor : COR.texto });
    t.blocos(x + 204, y - 10, 246, 20, l.caps[k], 20, { cor: k === l.specialty ? cor : COR.marca, gap: 3 });
    t.txt(l.caps[k], x + w, y, 31, { a: "d", fonte: "titulo", cor: k === l.specialty ? cor : COR.texto });
  });
  return t.render();
}

export async function resultadoGiroArt(c: CharacterRow, rs: SpinResult[]): Promise<Buffer[]> {
  if (rs.length === 1) {
    const r = rs[0];
    return linhagemArt(r.lineage.id, { rotulo: "Resultado do giro", nova: r.isNew, estado: r.isNew ? "Nova na coleção" : `Ressonância ${Math.min(MAX_RESONANCE, r.copies - 1)}` });
  }
  const lista = [...rs].sort((a, b) => ORDEM.indexOf(a.rarity) - ORDEM.indexOf(b.rarity) || Number(b.isNew) - Number(a.isNew));
  const cor = RAR[lista[0].rarity];
  const cw = 174, ch = 261, gap = (CW - cw * 5) / 4;
  const linhas = Math.ceil(lista.length / 5);
  const novas = rs.filter((r) => r.isNew).length;
  const t = new Tela(W, linhas > 1 ? 766 : 449, cor).cortar(...(linhas > 1 ? [449] : [])).cenario("bg-giro", { escuro: 0.45 }).cabecalho("giro", novas ? `${novas} nova${novas > 1 ? "s" : ""} na coleção` : "Repetidas viram Ressonância", `Giro ${rs.length}×`, { max: 560 }).saldo("moeda-jogo", mil(c.coins));
  lista.forEach((r, i) => carta(t, M + (i % 5) * (cw + gap), i < 5 ? 160 : 477, cw, r.lineage, { nova: r.isNew, sub: r.isNew ? undefined : `R${Math.min(MAX_RESONANCE, r.copies - 1)}` }));
  return t.render();
}

// ---------- linhagens ----------

export async function linhagensArt(c: CharacterRow): Promise<Buffer[]> {
  const n = lineageSlotsAt(c.level);
  const tem = Object.keys(c.owned).map((i) => getLineage(i)!).filter(Boolean).sort((a, b) => ORDEM.indexOf(a.rarity) - ORDEM.indexOf(b.rarity));
  const linhas = Math.ceil(tem.length / 4);
  const t = new Tela(W, 606 + linhas * 74, corDe(c)).cortar(562).cenario("bg-linhagens", { escuro: 0.5 }).cabecalho("carta-virada", `Coleção · ${tem.length} de ${allLineages().length}`, "Linhagens");
  const cw = 236, gap = 60, x0 = (W - cw * 3 - gap * 2) / 2;
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * (cw + gap);
    const l = c.lineages[i] ? getLineage(c.lineages[i]) : null;
    if (l) carta(t, x, 152, cw, l);
    else {
      const preso = i >= n;
      t.arte("carta-verso", x, 152, cw, cw * 1.5, { op: preso ? 0.3 : 0.6 });
      t.icone(preso ? "area-trancada" : "carta-virada", x + cw / 2, 152 + cw * 0.66, 96).txt(preso ? `Nível ${i === 1 ? 10 : 30}` : "Livre", x + cw / 2, 152 + cw * 1.08, 34, { a: "c", fonte: "titulo" });
    }
    t.txt(i ? `Espaço ${i + 1}` : "Principal", x + cw / 2, 530, 27, { a: "c", cor: i ? COR.suave : COR.ouro });
  }
  const w = (CW - 36) / 4;
  tem.forEach((l, i) => {
    const x = M + (i % 4) * (w + 12), y = 590 + Math.floor(i / 4) * 74;
    const uso = c.lineages.includes(l.id);
    t.painel(x, y, w, 62, { cor: RAR[l.rarity], corte: 12, fio: uso ? 4 : 2, fundo: uso ? COR.royal : COR.painel }).icone(`raridade-${l.rarity}`, x + 34, y + 31, 42);
    const r = c.owned[l.id] > 1 ? `R${Math.min(MAX_RESONANCE, c.owned[l.id] - 1)}` : "";
    t.txt(l.name, x + 62, y + 31, 28, { max: w - (r ? 116 : 76), min: 20 });
    if (r) t.txt(r, x + w - 14, y + 31, 24, { a: "d", fonte: "titulo", cor: RAR[l.rarity] });
  });
  return t.render();
}

// ---------- mochila ----------

const MAX_GRADE = 14;

export async function mochilaArt(c: CharacterRow, itens: Item[]): Promise<Buffer[]> {
  const equipados = new Set(Object.values(c.equipped));
  const soltos = itens.filter((i) => !equipados.has(i.id));
  const grade = soltos.slice(0, MAX_GRADE);
  const linhas = Math.max(1, Math.ceil(grade.length / 7));
  const mats = (Object.entries(c.materials) as [MaterialId, number][]).filter(([, q]) => q > 0);
  const lm = Math.ceil(mats.length / 5);
  const yGrade = 418, yMat = yGrade + 30 + linhas * 156 + 24;
  const t = new Tela(W, yMat + (mats.length ? 34 + lm * 72 + 14 : 0), COR.marca).cortar(372).cenario("bg-vestiario", { escuro: 0.6 }).cabecalho("bau", `${itens.length} ${itens.length === 1 ? "item" : "itens"} · ${mats.length} materiais`, "Mochila", { max: 560 }).saldo("moeda-jogo", mil(c.coins));
  const slots = slotsDe(c);
  const sw = (CW - 12 * (slots.length - 1)) / slots.length;
  slots.forEach((s, i) => {
    const it = itens.find((q) => q.slot === s && equipados.has(q.id));
    const x = M + i * (sw + 12), cor = it ? RAR[it.rarity] : COR.fio;
    t.painel(x, 156, sw, 186, { cor, corte: 18, op: it ? 0.92 : 0.6 });
    quadro(t, x + sw / 2 - 54, 170, 108, iconeSlot(s), cor, { canto: it?.plus ? `+${it.plus}` : undefined, op: it ? 1 : 0.3 });
    t.txt(SLOTS[s].name, x + sw / 2, 298, 25, { a: "c", max: sw - 14, min: 19 }).txt(it ? `${it.quality}%` : "vazio", x + sw / 2, 326, 23, { a: "c", cor: it ? cor : COR.apagado });
  });
  secao(t, "Guardados", yGrade, soltos.length > MAX_GRADE ? `+${soltos.length - MAX_GRADE} no menu` : "");
  if (!grade.length) t.txt(itens.length ? "Tudo o que você tem está equipado." : "Jogue partidas e treinos na Activity para ganhar drops.", W / 2, yGrade + 100, 28, { a: "c", cor: COR.suave, max: CW });
  const gd = 122, gg = (CW - gd * 7) / 6;
  grade.forEach((it, i) => {
    const x = M + (i % 7) * (gd + gg), y = yGrade + 30 + Math.floor(i / 7) * 156;
    quadro(t, x, y, gd, iconeSlot(it.slot), RAR[it.rarity], { canto: it.plus ? `+${it.plus}` : undefined });
    if (it.unique) t.icone("despertar", x + gd - 18, y + 18, 38);
    t.txt(`${it.quality}%`, x + gd / 2, y + gd + 17, 23, { a: "c", cor: COR.suave });
  });
  if (mats.length) {
    secao(t, "Materiais", yMat);
    const mw = (CW - 48) / 5;
    mats.forEach(([k, q], i) => {
      const x = M + (i % 5) * (mw + 12), y = yMat + 26 + Math.floor(i / 5) * 72;
      t.painel(x, y, mw, 60, { corte: 12 }).icone(ICONE_MATERIAL[k], x + 36, y + 30, 46).txt(mil(q), x + mw - 16, y + 30, 32, { a: "d", fonte: "titulo", max: mw - 78, min: 20 });
    });
  }
  return t.render();
}

export async function itemArt(c: CharacterRow, it: Item): Promise<Buffer[]> {
  const cor = RAR[it.rarity];
  const stats = itemStats(it);
  const un = it.unique ? UNIQUE_INFO[it.unique] : null;
  const passo = Math.min(44, (587 - 288 - (un ? 116 : 24)) / stats.length);
  const H = Math.max(520, Math.round(288 + stats.length * passo + (un ? 144 : 52)));
  const t = new Tela(W, H, cor).cenario("bg-vestiario", { escuro: 0.6 });
  quadro(t, 46, 50, 330, iconeSlot(it.slot), cor, { canto: it.plus ? `+${it.plus}` : undefined });
  const on = c.equipped[it.slot] === it.id;
  t.etiqueta(on ? "EQUIPADO" : "NA MOCHILA", 46, 418, 330, { cor: on ? COR.ok : COR.suave, size: 28, h: 48 });
  const x = 414, w = W - M - x - 6;
  t.txt(`${SLOTS[it.slot].name.toUpperCase()} · ${RAR_NOME[it.rarity].toUpperCase()}`, x, 66, 26, { fonte: "rotulo", cor, esp: 3 });
  t.txt(`${SLOTS[it.slot].name}${it.plus ? ` +${it.plus}` : ""}`.toUpperCase(), x - 2, 118, 62, { fonte: "titulo", tilt: 0.14, max: w });
  t.txt("Qualidade", x, 180, 27, { cor: COR.suave }).barra(x + 150, 166, 276, 28, it.quality / 100, { de: cor, ate: COR.texto }).txt(`${it.quality}%`, x + w, 180, 34, { a: "d", fonte: "titulo" });
  t.txt("Aprimorar", x, 232, 27, { cor: COR.suave }).blocos(x + 150, 219, 276, 26, it.plus, MAX_PLUS, { cor: COR.ouro }).txt(it.plus >= MAX_PLUS ? "MÁX" : `${Math.round(upgradeChance(it) * 100)}%`, x + w, 232, 34, { a: "d", fonte: "titulo", cor: it.plus >= MAX_PLUS ? COR.ouro : COR.texto });
  let y = 288;
  t.txt("EFEITOS", x, y, 24, { fonte: "rotulo", esp: 2.5, cor: COR.suave });
  for (const s of stats) {
    y += passo;
    const ruim = s.k === "sprintCusto" ? s.v > 0 : s.v < 0;
    const ic = s.k === "attr" ? ATTR_ICONE[s.attr] : s.k === "fluxoGanho" ? "fluxo" : s.k === "folegoRegen" ? "folego" : "acao-corrida";
    t.icone(ic, x + 20, y, 40).txt(statLabel(s), x + 54, y, 30, { cor: ruim ? COR.mal : COR.texto, max: w - 60 });
  }
  if (un) {
    y += 34;
    t.painel(x, y, w, 82, { cor: COR.ouro, corte: 14 }).icone("despertar", x + 44, y + 41, 56).txt(un.name, x + 86, y + 28, 28, { cor: COR.ouro }).txt(un.desc, x + 86, y + 58, 23, { cor: COR.suave, max: w - 100, min: 18 });
  }
  return t.render();
}

// ---------- missões ----------

export async function missoesArt(c: CharacterRow, missoes: MissionRow[], bonus: MissionRow, diaria: boolean): Promise<Buffer[]> {
  const feitas = missoes.filter((m) => m.completedAt).length;
  const descs = await Promise.all(missoes.map((m) => quebrar(limpo(m.def.desc), 25, 540, 2)));
  // resumo em cima (check-in e bônus); as missões em blocos de até três
  const yb = diaria ? 244 : 158, rh = 158, base = yb + 132, grupo = 3 * (rh + 12) + 44;
  const yDe = (i: number) => base + Math.floor(i / 3) * grupo + 28 + (i % 3) * (rh + 12);
  const t = new Tela(W, yDe(missoes.length - 1) + rh + 28, COR.ok).cortar(...Array.from({ length: Math.ceil(missoes.length / 3) }, (_, i) => base + i * grupo)).cenario("bg-missoes", { escuro: 0.66 }).cabecalho("missao", diaria ? "Renovam à meia-noite" : "Renovam no domingo", `Missões ${diaria ? "diárias" : "semanais"}`, { max: 620 });
  t.txt(`${feitas}/${missoes.length}`, W - M - 14, 84, 66, { a: "d", fonte: "titulo", tilt: 0.12, cor: feitas === missoes.length ? COR.ok : COR.texto });
  if (diaria) {
    const ok = c.missions.checkin;
    t.painel(M, 156, CW, 74, { cor: ok ? COR.ok : COR.ouro, corte: 16, faixa: ok ? COR.ok : COR.ouro }).icone("check-in", M + 54, 193, 54).txt(ok ? "Check-in feito hoje" : "Check-in do dia", M + 98, 193, 31);
    if (ok) selo(t, "ok", W - M - 40, 193, 22);
    else {
      let x = W - M - 22;
      const mats = (Object.entries(CHECKIN_REWARD.materials) as [MaterialId, number][]).filter(([, q]) => q > 0);
      for (const [ic, q] of [...mats.map(([k, v]) => [ICONE_MATERIAL[k], v] as const).reverse(), ["moeda-jogo", CHECKIN_REWARD.coins] as const]) {
        t.txt(q, x, 193, 32, { a: "d", fonte: "titulo" });
        x -= 26 + String(q).length * 17;
        t.icone(ic, x, 193, 44);
        x -= 44;
      }
    }
  }
  missoes.forEach((m, i) => {
    const y = yDe(i);
    const ok = !!m.completedAt, n = Math.min(m.goal, m.progress);
    const cor = ok ? COR.ok : n ? COR.marca : COR.fio;
    t.painel(M, y, CW, rh, { cor, corte: 20, faixa: cor });
    quadro(t, M + 26, y + 22, 112, m.def.icon, cor);
    t.txt(m.def.name, M + 162, y + 30, 33, { max: 400 }).paragrafo(descs[i], M + 162, y + (descs[i].length > 1 ? 64 : 72), 25, { cor: COR.suave, salto: 29, max: 545 });
    t.barra(M + 162, y + 118, 430, 24, n / m.goal, ok ? { de: COR.ok, ate: "#A7F3C5" } : {}).txt(`${n}/${m.goal}`, M + 608, y + 130, 30, { fonte: "titulo" });
    // recompensa à direita
    const rx = W - M - 20;
    if (ok) {
      selo(t, "ok", rx - 30, y + 46, 28);
      t.txt("Paga", rx, y + 104, 27, { a: "d", cor: COR.ok });
    } else {
      const linhas: [string, string][] = [["xp", `${m.xp} XP`], ["moeda-jogo", mil(m.coins)], ...(Object.entries(m.materials) as [MaterialId, number][]).filter(([, q]) => q > 0).slice(0, 1).map(([k, q]): [string, string] => [ICONE_MATERIAL[k], `×${q}`])];
      const y0 = y + rh / 2 - ((linhas.length - 1) * 44) / 2;
      linhas.forEach(([ic, v], k) => t.icone(ic, rx - 142, y0 + k * 44, 40).txt(v, rx, y0 + k * 44, 29, { a: "d", fonte: "titulo", max: 112 }));
    }
  });
  const y = yb, n = Math.min(bonus.goal, bonus.progress);
  t.painel(M, y, CW, 104, { cor: COR.ouro, corte: 20, faixa: COR.ouro }).icone("bau", M + 76, y + 52, 92).txt(diaria ? "Bônus diário" : "Bônus semanal", M + 140, y + 34, 32, { cor: COR.ouro });
  t.blocos(M + 140, y + 60, 420, 24, n, bonus.goal, { cor: COR.ouro });
  if (bonus.completedAt) selo(t, "ok", W - M - 52, y + 52, 28);
  else t.txt(`+${bonus.xp} XP${bonus.coins ? ` · ${mil(bonus.coins)} moedas` : ""}`, W - M - 22, y + 52, 30, { a: "d", fonte: "titulo", max: 330 });
  return t.render();
}

// ---------- treino ----------

export async function treinoArt(repo: Repo, c: CharacterRow): Promise<Buffer[]> {
  const v = repo.progress.training.view(c.discordId)!;
  const cyc = v.cycle;
  const t = new Tela(W, 606, COR.marca).cenario("bg-treino", { escuro: 0.55 });
  t.arte(cyc ? `pose-${cyc.attr}` : "pose-camisa", 610, 110, 370, 400, { op: cyc ? 1 : 0.5 });
  t.svg(`<defs><linearGradient id="tp" x1="0" y1="0" x2="0" y2="1"><stop offset="0.6" stop-color="${COR.noite}" stop-opacity="0"/><stop offset="1" stop-color="${COR.noite}" stop-opacity="0.9"/></linearGradient></defs><rect x="560" y="110" width="430" height="400" fill="url(#tp)"/>`);
  t.cabecalho("treino", `Pontos de treino ${v.trainedTotal}/${v.limit}`, "Treino especializado");
  const w = 560, n = v.sessionDays.length, S = TRAINING_CYCLE.sessions;
  t.painel(M, 156, w, 332, { cor: cyc ? COR.neon : COR.fio, corte: 24 });
  if (cyc) {
    t.txt("FOCO ATUAL", M + 30, 188, 25, { fonte: "rotulo", esp: 3, cor: COR.neon });
    t.icone(ATTR_ICONE[cyc.attr], M + 74, 246, 84).txt(ATTR_LABEL[cyc.attr].toUpperCase(), M + 136, 246, 54, { fonte: "titulo", tilt: 0.14, max: w - 170 });
    t.txt("Sessões em dias diferentes", M + 30, 314, 28, { cor: COR.suave }).txt(`${n}/${S}`, M + w - 28, 314, 40, { a: "d", fonte: "titulo" });
    t.blocos(M + 30, 340, w - 60, 40, n, S, { cor: n >= S ? COR.ok : COR.marca, gap: 8 });
    const dias = Math.max(0, TRAINING_CYCLE.minDays - v.daysLeft);
    const pend = cyc.status === "pending";
    t.txt(pend ? "Ciclo concluído: ponto pendente" : "Dias do ciclo", M + 30, 412, 28, { cor: pend ? COR.ok : COR.suave, max: w - 180 });
    if (!pend) t.txt(`${dias}/${TRAINING_CYCLE.minDays}`, M + w - 28, 412, 40, { a: "d", fonte: "titulo" });
    t.barra(M + 30, 438, w - 60, 28, pend ? 1 : dias / TRAINING_CYCLE.minDays, pend ? { de: COR.ok, ate: "#A7F3C5" } : {});
  } else {
    t.txt("NENHUM FOCO ATIVO", M + 30, 190, 25, { fonte: "rotulo", esp: 3, cor: COR.neon }).txt("ESCOLHA UM ATRIBUTO", M + 30, 240, 48, { fonte: "titulo", tilt: 0.14, max: w - 60 });
    ([[`${S}`, "sessões em dias diferentes"], [`${TRAINING_CYCLE.minDays}`, "dias no mínimo por ciclo"], ["+1", "ponto permanente no fim"]] as const).forEach(([a, b], i) => {
      const y = 312 + i * 66;
      t.svg(`<polygon points="${hexagono(M + 70, y, 32)}" fill="${COR.royal}" stroke="${COR.neon}" stroke-width="3"/>`).txt(a, M + 70, y, 30, { a: "c", fonte: "titulo" }).txt(b, M + 126, y, 30, { max: w - 150 });
    });
  }
  const keys = v.trainable, bw = (CW - 12 * (keys.length - 1)) / keys.length;
  keys.forEach((k, i) => {
    const x = M + i * (bw + 12), on = cyc?.attr === k;
    t.painel(x, 506, bw, 72, { corte: 14, cor: on ? COR.neon : COR.fio, fundo: on ? COR.royal : COR.painel }).icone(ATTR_ICONE[k], x + 38, 542, 50).txt(`+${c.trained[k]}`, x + bw - 16, 542, 34, { a: "d", fonte: "titulo", cor: c.trained[k] ? COR.ok : COR.apagado });
  });
  return t.render();
}

// ---------- builds ----------

export async function buildsArt(repo: Repo, c: CharacterRow): Promise<Buffer[]> {
  const n = repo.progress.builds.slotsAt(c.level);
  const t = new Tela(W, 614, COR.marca).cenario("bg-vestiario", { escuro: 0.62 }).cabecalho("chuteira", "Uma troca por dia", "Builds");
  const w = (CW - 20) / 2;
  for (let i = 0; i < 2; i++) {
    const x = M + i * (w + 20), s = c.builds.slots[i], uso = c.builds.active === i, preso = i >= n;
    const lins = uso ? c.lineages : (s?.lineages ?? []);
    t.painel(x, 152, w, 436, { cor: uso ? COR.ok : COR.fio, corte: 24, fio: uso ? 4 : 2 });
    t.txt(`BUILD ${i + 1}`, x + 28, 192, 44, { fonte: "titulo", tilt: 0.14 });
    if (uso) t.etiqueta("EM USO", x + w - 148, 192, 124, { cor: COR.ok, cheia: true });
    if (preso || (!s && !uso)) {
      t.icone(preso ? "area-trancada" : "chuteira", x + w / 2, 356, 150, 0.75).txt(preso ? `Libera no nível ${BUILD_SLOT2_LEVEL}` : "Espaço vazio", x + w / 2, 474, 32, { a: "c", cor: COR.suave }).txt(preso ? `faltam ${BUILD_SLOT2_LEVEL - c.level}` : "salve a configuração atual aqui", x + w / 2, 516, 26, { a: "c", cor: COR.apagado });
      continue;
    }
    const cw = 130, g = (w - 48 - cw * 3) / 2;
    for (let k = 0; k < 3; k++) {
      const l = lins[k] ? getLineage(lins[k]) : null, cx = x + 24 + k * (cw + g);
      if (l) carta(t, cx, 228, cw, l);
      else t.arte("carta-verso", cx, 228, cw, cw * 1.5, { op: 0.28 });
    }
    const load = (uso ? c.loadout : (s?.loadout ?? [])).map((id) => getTechnique(id)?.name ?? id);
    t.txt("TÉCNICAS", x + 28, 452, 23, { fonte: "rotulo", esp: 2.5, cor: COR.suave });
    load.slice(0, 4).forEach((nome, k) => t.txt(nome, x + 28 + (k % 2) * ((w - 48) / 2), 490 + Math.floor(k / 2) * 38, 25, { max: (w - 64) / 2, min: 19 }));
    if (!load.length) t.txt("nenhuma montada", x + 28, 490, 25, { cor: COR.apagado });
    if (load.length > 4) t.txt(`+${load.length - 4} técnica(s)`, x + 28, 564, 23, { cor: COR.suave });
  }
  return t.render();
}

// ---------- ranking ----------

export type Posicao = { discordId: string; name: string; value: number; level: number; lineage: string };

/** Ranking. `fotos` traz a foto (ficha ou avatar) dos 3 primeiros; sem ela, o pódio mostra a gema da linhagem. */
export async function rankingArt(lista: Posicao[], titulo: string, unidade: (p: Posicao) => string, quem: string, fotos: (Buffer | null)[] = []): Promise<Buffer[]> {
  const resto = lista.slice(3);
  const t = new Tela(W, 612 + (resto.length ? resto.length * 70 + 46 : 0), COR.ouro).cortar(...(resto.length ? [612] : [])).cenario("bg-ranking", { escuro: 0.4 }).cabecalho("ranking", "EGO · Os melhores do servidor", `Ranking · ${titulo}`);
  // pódio: 1º no meio, 2º à esquerda, 3º à direita
  t.arte("podio", 110, 322, 780, 300, { fit: "contain" });
  const lugar = [
    { x: 500, y: 342, cor: COR.ouro, d: 118 },
    { x: 268, y: 430, cor: COR.prata, d: 98 },
    { x: 732, y: 452, cor: COR.bronze, d: 98 },
  ];
  lugar.forEach((p, i) => {
    const j = lista[i];
    if (!j) return;
    const l = getLineage(j.lineage), topo = p.y - p.d / 2, r = p.d / 2 + 8, gema = `raridade-${l?.rarity ?? "comum"}`;
    t.svg(`<polygon points="${hexagono(p.x, topo, r)}" fill="${COR.painel}" stroke="${p.cor}" stroke-width="5"/>`);
    const foto = fotos[i];
    if (foto) {
      // foto do jogador dentro do hexágono; a gema da linhagem vira um selo no canto
      const rf = r - 4;
      t.buf(fotoHexagono(foto, rf), p.x - rf, topo - rf);
      t.svg(`<polygon points="${hexagono(p.x, topo, r)}" fill="none" stroke="${p.cor}" stroke-width="5"/>`);
      const sx = p.x + r * 0.78, sy = topo + r * 0.5, sr = i ? 22 : 26;
      t.svg(`<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${COR.painel}" stroke="${p.cor}" stroke-width="3"/>`).icone(gema, sx, sy, sr * 1.5);
    } else t.icone(gema, p.x, topo, p.d - 26);
    t.txt(j.name, p.x, topo - p.d / 2 - 66, i ? 30 : 36, { a: "c", max: 236, min: 20, cor: j.discordId === quem ? COR.neon : COR.texto });
    t.txt(i + 1, p.x, [486, 546, 549][i], i ? 64 : 104, { a: "c", fonte: "titulo", tilt: 0.1, cor: p.cor });
    t.txt(unidade(j), p.x, topo - p.d / 2 - 30, 26, { a: "c", cor: p.cor, max: 236 });
  });
  if (!lista.length) t.txt("Ninguém ainda. O primeiro lugar está vago.", W / 2, 300, 32, { a: "c", cor: COR.suave });
  resto.forEach((j, i) => {
    const y = 640 + i * 70, eu = j.discordId === quem, l = getLineage(j.lineage);
    t.painel(M, y, CW, 60, { corte: 12, cor: eu ? COR.neon : COR.fio, fundo: eu ? COR.royal : COR.painel });
    t.txt(i + 4, M + 48, y + 30, 36, { a: "c", fonte: "titulo", cor: eu ? COR.neon : COR.suave }).icone(`raridade-${l?.rarity ?? "comum"}`, M + 112, y + 30, 42).txt(j.name, M + 146, y + 30, 30, { max: 500 }).txt(unidade(j), W - M - 24, y + 30, 30, { a: "d", fonte: "titulo", max: 230 });
  });
  return t.render();
}

// ---------- traços ----------

export async function tracosArt(ids: (string | null)[], o: { titulo: string; rotulo: string; livres: number; escolha?: boolean }): Promise<Buffer[]> {
  const defs = ids.map((i) => (i ? getTrait(i) : undefined));
  const descs = await Promise.all(defs.map(async (d) => (d ? quebrar(limpo(d.desc), 26, 720, 3) : [])));
  const alturas = defs.map((d, i) => (d ? 108 + descs[i].length * 33 : 96));
  const melhor = defs.filter(Boolean).sort((a, b) => ORDEM.indexOf(a!.rarity) - ORDEM.indexOf(b!.rarity))[0];
  // o traço que não cabe no bloco abre o próximo
  const cortes: number[] = [], ys: number[] = [];
  let pos = 160;
  for (const h of alturas) {
    if (pos + h + 28 - (cortes.at(-1) ?? 0) > ALTURA_MAX) {
      cortes.push(pos + 14);
      pos += 42;
    }
    ys.push(pos);
    pos += h + 14;
  }
  const t = new Tela(W, pos + 14, o.escolha ? RAR.mitica : melhor ? RAR[melhor.rarity] : COR.marca).cortar(...cortes).cenario("bg-linhagens", { escuro: 0.6 }).cabecalho("despertar", o.rotulo, o.titulo);
  defs.forEach((d, i) => {
    const h = alturas[i], y = ys[i];
    if (d) {
      const cor = RAR[d.rarity];
      t.painel(M, y, CW, h, { cor, corte: 20, faixa: cor, fio: 3 });
      quadro(t, M + 26, y + h / 2 - 54, 108, ATTR_ICONE[d.focus], cor);
      t.txt(d.name, M + 160, y + 34, 36, { cor, max: 480 }).etiqueta(RAR_NOME[d.rarity], W - M - 172, y + 34, 150, { cor });
      t.txt(limpo(d.flavor), M + 160, y + 72, 24, { cor: COR.apagado, max: CW - 190, min: 20 }).paragrafo(descs[i], M + 160, y + 108, 26, { cor: COR.texto, salto: 33, max: CW - 185 });
    } else {
      const livre = i < o.livres;
      t.painel(M, y, CW, h, { corte: 20, op: 0.6, cor: livre ? COR.neon : COR.fio }).icone(livre ? "giro" : "area-trancada", M + 80, y + h / 2, 66, livre ? 1 : 0.7);
      t.txt(livre ? `Espaço ${i + 1} pronto para girar` : `Espaço ${i + 1} trancado`, M + 160, y + h / 2, 32, { cor: livre ? COR.texto : COR.apagado });
      if (!livre) t.icone("moeda-premium", W - M - 124, y + h / 2, 44).txt(traitSlotCost(i + 1), W - M - 24, y + h / 2, 34, { a: "d", fonte: "titulo", max: 74 });
    }
  });
  return t.render();
}
export const tracosDaFicha = (c: CharacterRow) => tracosArt(c.traitPending ? [...c.traitPending.choices] : Array.from({ length: MAX_TRAIT_SLOTS }, (_, i) => c.traits[i] ?? null), c.traitPending ? { titulo: "Traço Mítico", rotulo: "Escolha um dos três", livres: 3, escolha: true } : { titulo: "Traços", rotulo: "Características natas · valem em toda partida", livres: c.traitSlots });

// ---------- passe ----------

const ROXO_PASSE = "#7C5CFF";

/** Níveis por página: uma fileira só, com a trilha gratuita em cima e a premium embaixo. */
export const PASSE_POR_PAGINA = 5;

const MAT_ICONE = (m: string) => (m === "fragmento" ? m : m.startsWith("essencia_") ? m.replace("_", "-") : `material-${m}`);

/** Arte da recompensa do passe: o ícone certo de cada coisa; visual sem arte própria vira a prévia nas cores dele. */
function iconeRecompensa(t: Tela, r: PassReward, cx: number, cy: number, tam: number, op: number) {
  switch (r.type) {
    case "giro":
      return void t.icone(FREE_ROLL_ICON[r.kind], cx, cy, tam, op);
    case "material":
      return void t.icone(MAT_ICONE(r.material), cx, cy, tam, op);
    case "item":
      return void t.icone(r.slot ? (r.slot === "luvas" ? "luvas-goleiro" : r.slot) : "chuteira", cx, cy, tam, op);
    case "flow":
      return void t.icone(temIcone(`flow-${r.id}`) ? `flow-${r.id}` : "fluxo", cx, cy, tam, op);
    case "cosmetico": {
      const c = getCosmetic(r.id);
      if (c?.icon && temIcone(c.icon)) return void t.icone(c.icon, cx, cy, tam, op);
      if (!c) return void t.icone("loja", cx, cy, tam, op);
      const [a, b] = c.preview.colors, id = `cp${r.id.replace(/[^a-z0-9]/g, "")}${Math.round(cx)}${Math.round(cy)}`, rr = tam * 0.46;
      t.svg(`<defs><radialGradient id="${id}"><stop offset="0.35" stop-color="${b}" stop-opacity="0.9"/><stop offset="1" stop-color="${a}" stop-opacity="0.15"/></radialGradient><linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><g opacity="${op}"><circle cx="${cx}" cy="${cy}" r="${rr}" fill="url(#${id})"/><circle cx="${cx}" cy="${cy}" r="${rr - 4}" fill="none" stroke="url(#${id}l)" stroke-width="7"/></g>`);
      return void t.icone(`visual-${c.kind}`, cx, cy, tam * 0.6, op);
    }
    default:
      return void t.icone(PASS_REWARD_ICON[r.type], cx, cy, tam, op);
  }
}

export async function passeArt(v: PassView, pagina: number): Promise<Buffer[]> {
  const s = v.season!;
  const t = new Tela(W, 826, ROXO_PASSE).cortar(536).cenario("bg-passe", { escuro: 0.5 }).cabecalho("passe-temporada", v.premium ? "Premium ativo" : "Trilha gratuita", s.name, { max: 570 });
  t.painel(W - M - 208, 40, 208, 84, { cor: ROXO_PASSE, corte: 16 }).txt("NÍVEL", W - M - 188, 82, 24, { fonte: "rotulo", cor: COR.suave, esp: 2 }).txt(`${v.level}/50`, W - M - 20, 82, 42, { a: "d", fonte: "titulo", max: 110 });
  t.barra(M, 152, CW, 36, v.max ? 1 : v.into / v.need, { de: ROXO_PASSE, ate: COR.neon }).txt(v.max ? "Passe completo" : `${mil(v.into)} / ${mil(v.need)} XP`, W / 2, 170, 25, { a: "c" });
  const cw = (CW - 48) / 5;
  t.svg(`<rect x="${M}" y="231" width="${CW}" height="6" fill="${COR.fio}"/>`);
  t.txt("GRATUITA", M + 4, 284, 26, { fonte: "rotulo", esp: 3, cor: COR.suave });
  t.icone("premium", M + 20, 570, 40).txt("PREMIUM", M + 50, 570, 26, { fonte: "rotulo", esp: 3, cor: "#B9A5FF" });
  v.levels.slice(pagina * PASSE_POR_PAGINA, (pagina + 1) * PASSE_POR_PAGINA).forEach((l, i) => {
    const x = M + i * (cw + 12), y = 208, atual = l.level === v.level, pago = l.level <= v.level;
    t.svg(`<path d="${chanfro(x + cw / 2 - 48, y, 96, 52, 12)}" fill="${atual ? COR.neon : pago ? ROXO_PASSE : COR.painel}" stroke="${atual ? COR.neon : pago ? ROXO_PASSE : COR.fio}" stroke-width="2"/>`).txt(l.level, x + cw / 2, y + 26, 36, { a: "c", fonte: "titulo", cor: atual ? COR.noite : COR.texto });
    const celula = (cy: number, q: typeof l.free, prem: boolean) => {
      const est = q.state, pronto = est === "disponivel", feito = est === "resgatado", preso = est === "bloqueado" || est === "premium" || est === "expirado";
      const cor = pronto ? COR.ouro : feito ? COR.ok : prem ? ROXO_PASSE : COR.fio;
      t.painel(x, cy, cw, 200, { corte: 18, cor, fundo: prem ? "#1A1240" : COR.painel, fio: pronto ? 4 : 2 });
      if (!q.reward) return void t.txt("—", x + cw / 2, cy + 100, 34, { a: "c", cor: COR.apagado });
      iconeRecompensa(t, q.reward, x + cw / 2, cy + 82, 116, feito ? 0.35 : preso ? 0.75 : 1);
      t.txt(q.reward.type === "giro" ? `${q.reward.amount}× ${FREE_ROLL_SHORT[q.reward.kind]}` : "amount" in q.reward ? `${q.reward.type === "material" ? "×" : ""}${mil(q.reward.amount)}` : q.label.replace(/^Equipamento /, "").replace(/^Flow: /, ""), x + cw / 2, cy + 168, 32, { a: "c", max: cw - 18, min: 18, cor: feito ? COR.apagado : COR.texto });
      if (feito) selo(t, "ok", x + cw - 32, cy + 32, 24);
      else if (preso) t.icone(est === "premium" ? "premium" : "area-trancada", x + cw - 30, cy + 30, 42);
      else if (pronto) t.svg(`<circle cx="${x + cw - 26}" cy="${cy + 26}" r="12" fill="${COR.ouro}"/>`);
    };
    celula(308, l.free, false);
    celula(598, l.premium, true);
  });
  return t.render();
}

// ---------- loja ----------

export async function lojaArt(repo: Repo, uid: string): Promise<Buffer[]> {
  const v = repo.premium.view(uid, 0), p = repo.pass.view(uid), wk = repo.weekly.view(uid);
  const of = wk.visible ? wk.offers.slice(0, 5) : [];
  const t = new Tela(W, of.length ? 724 : 290, COR.roxo).cortar(...(of.length ? [282] : [])).cenario("bg-loja", { escuro: 0.45 }).cabecalho("loja", `${v.collection.length} ${v.collection.length === 1 ? "visual" : "visuais"} na coleção`, "Loja Premium", { max: 560 }).saldo("moeda-premium", mil(v.balance));
  t.painel(M, 158, CW, 96, { cor: ROXO_PASSE, corte: 18, faixa: ROXO_PASSE }).icone("passe-temporada", M + 66, 206, 78).txt("Passe de Batalha", M + 122, 188, 31);
  t.txt(p.season ? `${p.season.name} · nível ${p.level}/50` : "Nenhuma temporada ativa", M + 122, 226, 26, { cor: COR.suave, max: 480 });
  if (p.season && p.premium) t.etiqueta("PREMIUM", W - M - 180, 206, 156, { cor: COR.ouro, cheia: true, size: 27, h: 46 });
  else if (p.canBuy) t.icone("moeda-premium", W - M - 138, 206, 52).txt(mil(p.season!.premiumPrice), W - M - 24, 206, 40, { a: "d", fonte: "titulo", max: 86 });
  if (of.length) {
    secao(t, "Vitrine da semana", 326, "revele no portal");
    const cw = Math.min(172, (CW - 12 * (of.length - 1)) / of.length), x0 = (W - cw * of.length - 12 * (of.length - 1)) / 2;
    of.forEach((o, i) => {
      const x = x0 + i * (cw + 12), cor = RAR[o.def.rarity], ch = cw * 1.5;
      t.svg(`<defs><radialGradient id="lo${i}"><stop offset="0" stop-color="${cor}" stop-opacity="0.7"/><stop offset="1" stop-color="${cor}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${x + cw / 2}" cy="${356 + ch / 2}" rx="${cw * 0.68}" ry="${ch * 0.58}" fill="url(#lo${i})"/>`);
      t.arte("carta-verso", x, 356, cw, ch, { op: o.purchased ? 0.35 : 1 }).arte(`moldura-${o.def.rarity}`, x, 356, cw, ch);
      t.txt(o.purchased ? o.def.name : RAR_NOME[o.def.rarity], x + cw / 2, 356 + ch * 0.868, 24, { a: "c", cor, max: cw * 0.76, min: 15 });
      if (o.purchased) selo(t, "ok", x + cw / 2, 356 + ch * 0.42, 34);
      else {
        t.icone("moeda-premium", x + cw / 2 - 42, 652, 42).txt(mil(o.price), x + cw / 2 - 14, 652, 34, { fonte: "titulo", max: 80 });
        if (o.discountPct) t.etiqueta(`−${o.discountPct}%`, x + cw - 72, 376, 74, { cor: COR.ok, cheia: true, size: 23, h: 34 });
      }
    });
  }
  return t.render();
}

export async function pacotesArt(repo: Repo, uid: string): Promise<Buffer[]> {
  const v = repo.premium.view(uid, 0), fp = v.firstPurchase;
  const ps = v.packs.slice(0, 8), cols = ps.length <= 4 ? Math.max(1, ps.length) : ps.length <= 6 ? 3 : 4, linhas = Math.ceil(ps.length / cols);
  const t = new Tela(W, ps.length ? 486 + (linhas - 1) * 352 : 290, COR.roxo).cortar(...Array.from({ length: Math.max(0, linhas - 1) }, (_, i) => 486 + i * 352)).cenario("bg-loja", { escuro: 0.5 }).cabecalho("moeda-premium", fp.enabled && !fp.used ? `Primeira compra +${fp.percent}%` : "Moeda de apoio do projeto", "Ego Shards", { max: 560 }).saldo("moeda-premium", mil(v.balance));
  if (!ps.length) t.txt("Pacotes em definição", W / 2, 210, 34, { a: "c", cor: COR.suave });
  const w = Math.min(300, (CW - 14 * (cols - 1)) / cols);
  ps.forEach((p, i) => {
    const naLinha = Math.min(cols, ps.length - Math.floor(i / cols) * cols);
    const x = (W - w * naLinha - 14 * (naLinha - 1)) / 2 + (i % cols) * (w + 14), y = 162 + Math.floor(i / cols) * 352;
    const extra = fp.enabled && !fp.used ? Math.floor((p.base * fp.percent) / 100) : 0;
    t.painel(x, y, w, 296, { cor: COR.roxo, corte: 22, fundo: "#150F36" }).icone(packIcon(packTotal(p)), x + w / 2, y + 74, 112 + Math.min(4, i) * 6);
    t.txt(p.name, x + w / 2, y + 150, 27, { a: "c", cor: COR.suave, max: w - 24 }).txt(mil(packTotal(p) + extra), x + w / 2, y + 192, 46, { a: "c", fonte: "titulo", max: w - 24 });
    if (p.bonus + extra) t.txt(`+${mil(p.bonus + extra)} de bônus`, x + w / 2, y + 226, 23, { a: "c", cor: COR.ok, max: w - 20 });
    t.etiqueta(brl(p.priceCents), x + 22, y + 264, w - 44, { cor: COR.ouro, cheia: true, size: 28, h: 44 });
  });
  return t.render();
}

// ---------- trilhas de etapas (tutorial e ficha) ----------

export interface Etapa {
  nome: string;
  icone: string;
  feita: boolean;
  atual: boolean;
}

export async function etapasArt(o: { rotulo: string; titulo: string; icone: string; etapas: Etapa[]; cor?: string; cenario: string; lado?: string }): Promise<Buffer[]> {
  const cor = o.cor ?? COR.marca;
  const t = new Tela(W, 350, cor).cenario(o.cenario, { escuro: 0.5 }).cabecalho(o.icone, o.rotulo, o.titulo, { max: o.lado ? 640 : undefined });
  if (o.lado) t.txt(o.lado, W - M - 16, 84, 64, { a: "d", fonte: "titulo", tilt: 0.12, cor });
  const n = o.etapas.length, passo = CW / n;
  o.etapas.forEach((_, i) => {
    const x = M + passo * (i + 0.5);
    if (i) t.svg(`<path d="M${x - passo + 48},218 L${x - 48},218" stroke="${o.etapas[i - 1].feita ? COR.ok : COR.fio}" stroke-width="7" stroke-linecap="round"/>`);
  });
  o.etapas.forEach((e, i) => {
    const x = M + passo * (i + 0.5), k = e.atual ? COR.neon : e.feita ? COR.ok : COR.fio, r = e.atual ? 52 : 43;
    if (e.atual) t.svg(`<defs><radialGradient id="et"><stop offset="0.4" stop-color="${COR.neon}" stop-opacity="0.5"/><stop offset="1" stop-color="${COR.neon}" stop-opacity="0"/></radialGradient></defs><circle cx="${x}" cy="218" r="82" fill="url(#et)"/>`);
    t.svg(`<polygon points="${hexagono(x, 218, r)}" fill="${e.atual ? COR.royal : COR.painel}" stroke="${k}" stroke-width="${e.atual ? 6 : 4}"/>`).icone(e.icone, x, 218, r * 1.3, e.atual || e.feita ? 1 : 0.4);
    if (e.feita && !e.atual) selo(t, "ok", x + 32, 186, 16);
    t.txt(e.nome, x, 304, 27, { a: "c", max: passo - 6, min: 19, cor: e.atual ? COR.texto : e.feita ? COR.suave : COR.apagado });
  });
  return t.render();
}

const TUT_ICONE = ["bola", "check-in", "xp", "material-ascensao", "bau"];
const TUT_CURTO = ["Jogar", "Ficha", "Evoluir", "Build", "Concluir"];
export const tutorialArt = (v: TutorialView) =>
  etapasArt({
    rotulo: `Tutorial · etapa ${v.step + 1} de ${TUTORIAL_STEPS.length}`,
    titulo: TUTORIAL_STEPS[v.step].title,
    icone: TUT_ICONE[v.step] ?? "guia",
    cenario: v.step === 0 ? "bg-estadio" : "bg-corredor",
    cor: v.claimedAt ? COR.ok : COR.marca,
    lado: `${v.done}/${v.total}`,
    etapas: TUTORIAL_STEPS.map((s, i) => ({ nome: TUT_CURTO[i] ?? s.title, icone: TUT_ICONE[i] ?? "guia", feita: s.check ? !!v.checks[s.check] : !!v.claimedAt, atual: i === v.step })),
  });

// ---------- ficha pronta ----------

export interface FichaArte {
  nome: string;
  idade: number;
  sexo: string;
  linhagem: string;
  traco?: string | null;
  personagem: string;
  obra: string;
  imagem: Buffer | null;
}

export async function fichaArt(f: FichaArte, estado: { texto: string; cor: string; rotulo: string }): Promise<Buffer[]> {
  const l = getLineage(f.linhagem), tr = f.traco ? getTrait(f.traco) : undefined;
  const foto = f.imagem ? await fotoChanfrada(f.imagem, 340, 452, 30).catch(() => null) : null;
  const t = new Tela(W, 540, estado.cor).cenario("bg-corredor", { escuro: 0.6 });
  t.svg(`<path d="${chanfro(40, 40, 348, 460, 32)}" fill="${COR.painel}" stroke="${RAR[l?.rarity ?? "comum"]}" stroke-width="5"/>`);
  if (foto) t.buf(foto, 44, 44);
  else t.icone("ficha-aparencia", 214, 270, 200, 0.5);
  const x = 424, w = W - M - x - 6;
  t.txt(estado.rotulo.toUpperCase(), x, 62, 24, { fonte: "rotulo", cor: COR.neon, esp: 3, max: w - 190 }).etiqueta(estado.texto, x + w - 176, 62, 176, { cor: estado.cor, cheia: true, size: 26, h: 44 });
  t.txt(f.nome.toUpperCase(), x - 2, 126, 62, { fonte: "titulo", tilt: 0.14, max: w, min: 30 }).txt(`${f.idade} anos · ${f.sexo}`, x, 182, 29, { cor: COR.suave });
  const linha = (y: number, ic: string, rotulo: string, valor: string, sub: string, cor: string) => t.painel(x, y, w, 90, { cor, corte: 16, faixa: cor }).icone(ic, x + 56, y + 45, 62).txt(rotulo, x + 100, y + 27, 22, { fonte: "rotulo", esp: 2, cor: COR.suave }).txt(valor, x + 100, y + 60, 31, { max: w - 290, min: 20 }).txt(sub, x + w - 20, y + 60, 25, { a: "d", cor, max: 180, min: 18 });
  linha(214, `raridade-${l?.rarity ?? "comum"}`, "LINHAGEM", l?.name ?? f.linhagem, RAR_NOME[l?.rarity ?? "comum"], RAR[l?.rarity ?? "comum"]);
  linha(314, tr ? ATTR_ICONE[tr.focus] : "ficha-traco", "TRAÇO", tr?.name ?? "—", tr ? RAR_NOME[tr.rarity] : "", tr ? RAR[tr.rarity] : COR.fio);
  linha(414, "ficha-aparencia", "APARÊNCIA", f.personagem, f.obra, COR.marca);
  return t.render();
}

// ---------- faixa (avisos, boas-vindas, drops) ----------

export interface Faixa {
  icone: string;
  rotulo: string;
  titulo: string;
  resumo?: string;
  cor?: string;
  cenario?: string;
  /** Número gigante apagado à direita (nível, quantidade). */
  numero?: string | number;
  /** Arte à direita no lugar do número (pose, emblema). */
  pose?: string;
  premios?: { icone: string; texto: string }[];
}

export async function faixaArt(f: Faixa): Promise<Buffer[]> {
  const cor = f.cor ?? COR.marca;
  const pr = f.premios?.slice(0, 4) ?? [];
  const lado = f.pose ? 250 : f.numero !== undefined ? 190 : 0;
  const max = W - 300 - M - lado;
  const res = f.resumo ? await quebrar(limpo(f.resumo), 28, max, 2) : [];
  const t = new Tela(W, 300 + (pr.length ? 86 : 0), cor).cenario(f.cenario ?? "bg-corredor", { escuro: 0.5 });
  if (f.pose) t.arte(f.pose, W - 290, 6, 280, 290 + (pr.length ? 60 : 0));
  else if (f.numero !== undefined) t.txt(f.numero, W - M - 12, 150, 210, { a: "d", fonte: "titulo", tilt: 0.16, cor, max: 260, min: 80 });
  t.svg(`<polygon points="${hexagono(158, 150, 108)}" fill="${COR.painel}" stroke="${cor}" stroke-width="6"/><polygon points="${hexagono(158, 150, 95)}" fill="none" stroke="${COR.neon}" stroke-width="2.5"/>`).icone(f.icone, 158, 150, 132);
  const y0 = res.length > 1 ? 78 : res.length ? 92 : 112;
  t.txt(f.rotulo.toUpperCase(), 300, y0, 25, { fonte: "rotulo", cor: COR.neon, esp: 3.5, max });
  t.txt(f.titulo.toUpperCase(), 298, y0 + 56, 64, { fonte: "titulo", tilt: 0.14, esp: 1, max, min: 32 });
  t.paragrafo(res, 300, y0 + 112, 28, { cor: COR.suave, salto: 36, max });
  const pw = pr.length ? (CW - 12 * (pr.length - 1)) / pr.length : 0;
  pr.forEach((p, i) => {
    const x = M + i * (pw + 12);
    t.painel(x, 290, pw, 70, { corte: 14, cor: COR.ouro }).icone(p.icone, x + 44, 325, 54).txt(p.texto, x + 84, 325, 30, { max: pw - 98, min: 18 });
  });
  return t.render();
}

const fixas = new Map<string, Promise<Buffer[]>>();
/** Faixa que não muda (boas-vindas, regras): desenhada uma vez. */
export function faixaFixa(chave: string, f: Faixa): Promise<Buffer[]> {
  let b = fixas.get(chave);
  if (!b) {
    b = faixaArt(f);
    b.catch(() => fixas.delete(chave));
    fixas.set(chave, b);
  }
  return b;
}
