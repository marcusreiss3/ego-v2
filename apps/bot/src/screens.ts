// Telas do bot (Components V2). Cada função devolve o container pronto e os botões usam ids "cmd|dono|ação|args".

import {
  ATTR_LABEL,
  AWARDS, BL_AWARDS, type BlAwardId,
  type AwardId,
  FOCUS_MATCHES_PER_DAY,
  GACHA_ODDS,
  ESSENCES,
  FUSE_COST,
  MATERIAL_INFO,
  MATERIAL_LABEL,
  MAX_PLUS,
  POLISH_STEP,
  RESONANCE_MASTERY_STEP,
  canPolish,
  canUseCrystal,
  fuseInto,
  masteryFrame,
  nextMasteryReward,
  polishCost,
  polishHint,
  upgradeHint,
  MAX_RESONANCE,
  PITY,
  SLOTS,
  SPIN10_COST,
  SPIN_COST,
  UNIQUE_INFO,
  allLineages,
  dismantleYield,
  getLineage,
  getTechnique,
  itemName,
  itemStats,
  reforgeCost,
  statLabel,
  upgradeChance,
  upgradeCost,
  TRAINING_CYCLE,
  FLOW_UNLOCK_LEVEL,
  MAX_TRAIT_SLOTS,
  traitSlotCost,
  getTrait,
  levelFromXp,
  type AttrKey,
  type GearSlot,
  type Item,
  type MaterialId,
} from "@ego/content";
import { capsOf, dayKey, lineageSlotsAt, respecCost, type CharacterRow, type Repo, type SpinResult } from "@ego/db";
import { readFileSync } from "node:fs";
import { faixaArt, perfilArt } from "./art/telas";
import { flowBlock, staminaOf, traitBlock, traitOddsLine } from "./traits-ui";
import { BAD, BRAND, ButtonStyle, OK, RARITY_COLOR, RARITY_LABEL, bar, btn, e, emojiUrl, gallery, cenaEdit, comArte, num, ou, rar, row, section, select, sep, text, type Cena, type Part } from "./ui";
import { AttachmentBuilder } from "discord.js";

export const id = (cmd: string, owner: string, action: string, ...args: (string | number)[]) => [cmd, owner, action, ...args].join("|");

export const ATTR_ICON: Record<AttrKey, string> = {
  finalizacao: "acao-chute",
  passe: "acao-passe",
  drible: "acao-drible",
  velocidade: "acao-corrida",
  defesa: "acao-desarme",
  fisico: "acao-proteger",
  reflexo: "acao-defesa",
};
export const MATERIAL_ICON: Record<MaterialId, string> = {
  travas: "material-travas",
  couro: "material-couro",
  tecido: "material-tecido",
  fragmento: "fragmento",
  ascensao: "material-ascensao",
  essencia_comum: "essencia-comum",
  essencia_rara: "essencia-rara",
  essencia_epica: "essencia-epica",
  essencia_lendaria: "essencia-lendaria",
  essencia_mitica: "essencia-mitica",
};
export const slotIcon = (s: GearSlot) => (s === "luvas" ? "luvas-goleiro" : s);
const attrsOf = (c: CharacterRow): AttrKey[] =>
  c.position === "goleiro" ? ["reflexo", "passe", "drible", "velocidade", "defesa", "fisico"] : ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico"];
const mainColor = (c: CharacterRow) => RARITY_COLOR[getLineage(c.lineages[0])?.rarity ?? "comum"];
const mats = (m: Partial<Record<MaterialId, number>>) =>
  (Object.entries(m) as [MaterialId, number][])
    .filter(([, q]) => q > 0)
    .map(([k, q]) => `${e(MATERIAL_ICON[k])} ${q}`)
    .join("  ");

export interface Who {
  id: string;
  name: string;
  avatar: string | null;
}

// ---------- ficha ----------

/** Animação do giro (scripts/giro-animado.ts), lida uma vez. */
const GIRO_GIF = "giro.gif";
let giroGif: Buffer | null | undefined;
function gif(): Buffer | null {
  if (giroGif === undefined) {
    try {
      giroGif = readFileSync(new URL("../assets/art/giro.gif", import.meta.url));
    } catch {
      giroGif = null;
    }
  }
  return giroGif;
}

/** Espera do giro em texto (sem a animação). */
export function spinning(label: string): Part[] {
  return [section(`## ${e("giro")} ${label}\n${e("carta-virada")} ${e("carta-virada")} ${e("carta-virada")}\n-# girando…`, emojiUrl("giro"))];
}

export function spinningScene(label: string): Cena {
  const b = gif();
  if (!b) return { parts: spinning(label), files: [] };
  return { parts: [gallery(`attachment://${GIRO_GIF}`), text(`### ${e("giro")} ${label}…`)], files: [new AttachmentBuilder(b, { name: GIRO_GIF })] };
}

/** Maestria e Ressonância de uma linhagem da coleção, com o próximo marco. */
export function masteryLine(repo: Repo, c: CharacterRow, lineageId: string): string {
  const m = repo.progress.mastery.list(c.discordId, [lineageId]).find((x) => x.lineage === lineageId)!;
  const px = nextMasteryReward(m.level);
  const mold = masteryFrame(m.level);
  const res = Math.min(MAX_RESONANCE, Math.max(0, (c.owned[lineageId] ?? 1) - 1));
  return [
    `**Maestria ${m.level}**${m.need ? ` · ${num(m.into)}/${num(m.need)} XP` : " (máx.)"}${mold ? ` · moldura de ${mold}` : ""}`,
    px ? `-# Marco no ${px.level}: ${px.name} · ${mats(px.materials)}` : "",
    res ? `-# Ressonância ${res}: +${Math.round(res * RESONANCE_MASTERY_STEP * 100)}% de XP de maestria` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function lineageBlock(lineageId: string): string {
  const l = getLineage(lineageId);
  if (!l) return "";
  const passives = l.passives.map((p) => `> **${p.name}** — ${p.desc}`).join("\n");
  const techs = l.techniques.map((t) => `${t.kind === "despertar" ? e("despertar") : e(`raridade-${l.rarity}`)} **${t.name}** · ${t.desc}`).join("\n");
  return `${passives}\n\n${techs}`;
}

// ---------- perfil ----------

/** Perfil pronto: cartão do jogador + o que não cabe na imagem (textos de traço, técnicas e treino). */
export function profileScene(repo: Repo, who: Who, self: boolean): Promise<Cena> {
  const c = repo.getCharacter(who.id)!;
  return comArte("perfil", `Perfil de ${c.name}: nível ${c.level}, linhagem ${getLineage(c.lineages[0])?.name ?? "?"}`, () => perfilArt(repo, c, who.avatar), (art) => (art ? profileShort(repo, c, self, art) : profile(repo, who, self)));
}
export const profileColor = (repo: Repo, discordId: string) => mainColor(repo.getCharacter(discordId)!);

/** Edição da resposta adiada com o perfil. */
export const profileView = async (repo: Repo, who: Who, self: boolean) => cenaEdit(profileColor(repo, who.id), await profileScene(repo, who, self));

function profileShort(repo: Repo, c: CharacterRow, self: boolean, art: Part): Part[] {
  const t = repo.progress.snapshot(c.discordId)!.training;
  const techs = c.loadout.map((tid) => `${getTechnique(tid)?.kind === "despertar" ? `${e("despertar")} ` : ""}${getTechnique(tid)?.name ?? tid}`).join(" · ");
  const lines = [
    c.profile ? `${ou("ficha-aparencia", "🖼️")} **${c.profile.appearance.character}** · *${c.profile.appearance.work}* · ${c.profile.age} anos` : "",
    ...titlesLine(repo, c.discordId),
    techs ? `${e("material-ascensao")} **Técnicas:** ${techs}` : "",
    t?.cycle ? `${e("treino")} **Treino:** ${ATTR_LABEL[t.cycle.attr]} · ${t.sessionDays.length}/${TRAINING_CYCLE.sessions} sessões${t.cycle.status === "pending" ? " · **ponto pendente**" : ""}` : "",
  ].filter(Boolean);
  const extra = [...c.traits.map((x) => traitBlock(x)), c.flows.equipped ? flowBlock(c.flows.equipped) : ""].filter(Boolean);
  return [art, ...(lines.length ? [text(lines.join("\n"))] : []), ...(extra.length ? [sep(), text(extra.join("\n"))] : []), ...(self ? profileButtons(c) : [])];
}

/** Tela de traços: espaços, traços, giro inicial (fichas antigas) e escolha do Traço Mítico. */
export function traitsScreen(c: CharacterRow, msg = "", art?: Part): Part[] {
  if (art) return [art, ...(msg ? [text(`> ${msg}`)] : []), text(traitOddsLine()), ...traitsButtons(c)];
  const parts: Part[] = [section(`## ${e("despertar")} Traços\nCaracterísticas natas do seu jogador. Valem em toda partida, somando até **+2** por rolagem.\n${traitOddsLine()}`, emojiUrl("despertar"))];
  if (msg) parts.push(text(`> ${msg}`));
  parts.push(sep());
  for (let i = 0; i < MAX_TRAIT_SLOTS; i++) {
    const id = c.traits[i];
    if (id) parts.push(text(`**Espaço ${i + 1}**\n${traitBlock(id)}`));
    else if (i < c.traitSlots) parts.push(text(`**Espaço ${i + 1}** · vazio${c.traitPending ? "" : " — gire o traço dele"}`));
    else parts.push(text(`-# Espaço ${i + 1} · ${e("area-trancada")} compre no site por **${traitSlotCost(i + 1)} Ego Shards**`));
  }
  if (c.traitPending) {
    parts.push(sep(), text(`## ${e("raridade-mitica")} Traço Mítico!\nEscolha **um** dos três:`));
    for (const t of c.traitPending.choices) parts.push(text(traitBlock(t)));
  }
  return [...parts, ...traitsButtons(c)];
}

function traitsButtons(c: CharacterRow): Part[] {
  if (c.traitPending) return [row(...c.traitPending.choices.map((t) => btn(id("traco", c.discordId, "escolher", t), getTrait(t)?.name ?? t, { style: ButtonStyle.Primary, icon: "raridade-mitica" })))];
  const out: Part[] = [];
  if (c.traits.length < c.traitSlots) out.push(row(btn(id("traco", c.discordId, "girar"), "Girar traço", { style: ButtonStyle.Primary, icon: "giro" })));
  if (c.freeRolls.traco > 0 && c.traits.length)
    out.push(
      text(`-# ${e("presente")} Você tem **${c.freeRolls.traco}** ${c.freeRolls.traco === 1 ? "giro de traço grátis" : "giros de traço grátis"}: o traço novo entra no lugar do espaço que você escolher.`),
      row(...c.traits.map((t, k) => btn(id("traco", c.discordId, "regirar", k), `Girar espaço ${k + 1} (${getTrait(t)?.name ?? t})`.slice(0, 80), { style: ButtonStyle.Danger, icon: "giro" }))),
    );
  return out;
}

/** Títulos dos eventos (Blue Lock, Campeão Regional, Artilheiro, MVP…), com a contagem de cada um. */
function titlesLine(repo: Repo, discordId: string): string[] {
  const count = new Map<AwardId, number>();
  for (const a of repo.events.awardsOf(discordId)) count.set(a.award, (count.get(a.award) ?? 0) + 1);
  const bl = new Map<BlAwardId, number>();
  for (const a of repo.bluelock.awardsOf(discordId)) bl.set(a.award, (bl.get(a.award) ?? 0) + 1);
  const all = [...[...bl].map(([a, n]) => [BL_AWARDS[a], n] as const), ...[...count].map(([a, n]) => [AWARDS[a], n] as const)];
  return all.length ? [all.map(([a, n]) => `${e(a.icon)} **${a.name}**${n > 1 ? ` ×${n}` : ""}`).join("  ·  ")] : [];
}

export function profile(repo: Repo, who: Who, self: boolean): Part[] {
  const c = repo.getCharacter(who.id)!;
  const l = getLineage(c.lineages[0]);
  const s = repo.progress.snapshot(c.discordId)!;
  const focus = Math.max(0, FOCUS_MATCHES_PER_DAY - (c.daily.day === dayKey() ? c.daily.matches : 0));
  const lv = levelFromXp(c.xpTotal);
  const xpLine =
    lv.need > 0
      ? `${e("xp")} **Nível ${lv.level}** \`${bar(lv.into, lv.need)}\` ${num(lv.into)}/${num(lv.need)} · faltam ${num(lv.need - lv.into)}`
      : `${e("xp")} **Nível ${lv.level} (máximo)** · ${e("trofeu-copa")} Prestígio **${lv.prestige.level}** \`${bar(lv.prestige.into, lv.prestige.need)}\` ${num(lv.prestige.into)}/${num(lv.prestige.need)}`;
  const head = [
    `## ${c.name}`,
    ...(c.profile ? [`${c.profile.age} anos · ${c.profile.sex === "feminino" ? "Feminino" : "Masculino"} · 🖼️ ${c.profile.appearance.character} (*${c.profile.appearance.work}*)`] : []),
    `${l ? rar(l.rarity) : ""} · **${l?.name ?? "?"}** · ${c.position === "goleiro" ? "Goleiro" : "Linha"} · ${c.team ?? "Sem time"}`,
    xpLine,
    `-# XP acumulado: ${num(lv.xpTotal)}${lv.prestige.xp && lv.need > 0 ? ` · prestígio ${lv.prestige.level}` : ""}`,
    `${e("moeda-jogo")} **${num(c.coins)}**  ·  ${e("bau")} Foco ${focus}/${FOCUS_MATCHES_PER_DAY}${c.streak ? `  ·  ${e("trofeu-regional")} ${c.streak} seguidas` : ""}`,
    ...titlesLine(repo, c.discordId),
  ].join("\n");
  const br = s.attrs.byAttr;
  const attrs = attrsOf(c)
    .map((k) => `${e(ATTR_ICON[k])} ${ATTR_LABEL[k]} **${br[k].effective}**/${br[k].cap}${br[k].trained ? ` · +${br[k].trained} treino` : ""}${br[k].stored ? ` · ${br[k].stored} guardado` : ""}`)
    .join("\n");
  const pts = `-# ${s.attrs.free} livre(s) · ${s.attrs.spent} distribuído(s) · ${s.attrs.trained} treinado(s)${s.attrs.stored ? ` · ${s.attrs.stored} guardado(s) acima do teto` : ""}`;
  const lins = s.lineages
    .map(({ id: lid, slot, mastery: m }) => {
      const x = getLineage(lid);
      const mtxt = m.need ? `maestria **${m.level}** \`${bar(m.into, m.need, 8)}\` ${num(m.into)}/${num(m.need)}` : `maestria **${m.level}** (máx.)`;
      return x ? `${e(`raridade-${x.rarity}`)} **${x.name}**${slot === 0 ? " · principal" : ` · +1 ${ATTR_LABEL[x.specialty]}`}\n-# ${mtxt}` : "";
    })
    .join("\n");
  const t = s.training;
  const trainTxt = t?.cycle
    ? `${e(ATTR_ICON[t.cycle.attr])} Foco **${ATTR_LABEL[t.cycle.attr]}** · \`${bar(t.sessionDays.length, TRAINING_CYCLE.sessions, 6)}\` ${t.sessionDays.length}/${TRAINING_CYCLE.sessions} sessões${t.cycle.status === "pending" ? " · **ponto pendente**" : t.daysLeft ? ` · ciclo libera em ${t.daysLeft} dia(s)` : ""}\n-# Pontos de treino: ${t.trainedTotal}/${t.limit}`
    : `-# Sem foco de treino (use **/treino**) · pontos de treino ${t?.trainedTotal ?? 0}/${t?.limit ?? 0}`;
  const techs = c.loadout.map((tid) => `${getTechnique(tid)?.kind === "despertar" ? e("despertar") : "▸"} ${getTechnique(tid)?.name ?? tid}`).join("\n") || "—";
  const gear = repo.equippedItems(c.discordId);
  const gearTxt = (Object.keys(SLOTS) as GearSlot[])
    .filter((sl) => !SLOTS[sl].keeperOnly || c.position === "goleiro")
    .map((sl) => {
      const it = gear.find((i) => i.slot === sl);
      return it ? `${e(slotIcon(sl))} ${itemName(it)}${it.unique ? ` ${e("despertar")}` : ""}` : `${e(slotIcon(sl))} -# vazio`;
    })
    .join("\n");
  const st = staminaOf(c, repo.rosterOf(c.discordId)?.gearFx);
  const traitsTxt = c.traits.length ? c.traits.map((t) => traitBlock(t)).join("\n") : c.traitPending ? `${e("raridade-mitica")} **Traço Mítico** esperando a sua escolha` : "-# Sem traço ainda";
  const flowTxt = c.flows.equipped ? flowBlock(c.flows.equipped) : c.level >= FLOW_UNLOCK_LEVEL ? `${e("fluxo")} Flow liberado! Escolha o seu no **site** (/site).` : `-# ${e("area-trancada")} Flow libera no nível ${FLOW_UNLOCK_LEVEL} (faltam ${FLOW_UNLOCK_LEVEL - c.level})`;
  const staminaTxt = `${e("folego")} **${st.max}** de fôlego máximo · recupera **+${st.regen}**/turno (**+${st.rest}** parado) · corrida **${st.sprint}**\n-# Cansado abaixo de ${st.tired} (−2) · Exausto abaixo de ${st.exhausted} (−4, −1 casa, sem corrida) · Físico aumenta o máximo e a recuperação`;
  const last = repo
    .matchesOf(c.discordId, 5)
    .map((m) => (m.winner === "draw" ? "🟨" : m.winner === m.team ? "🟩" : "🟥"))
    .join("");
  const parts: Part[] = [
    section(head, who.avatar ?? emojiUrl(`raridade-${l?.rarity ?? "comum"}`)),
    sep(),
    text(`### Atributos\n${attrs}\n${pts}`),
    sep(),
    text(`### Traço${c.traits.length > 1 ? "s" : ""}\n${traitsTxt}\n### Flow\n${flowTxt}\n### Fôlego\n${staminaTxt}`),
    sep(),
    text(`### Linhagens\n${lins}\n### Treinamento\n${trainTxt}\n### Técnicas montadas\n${techs}`),
    sep(),
    text(`### Equipamento\n${gearTxt}${Object.keys(c.materials).length ? `\n-# ${mats(c.materials)}` : ""}`),
  ];
  if (last) parts.push(text(`-# Últimas partidas: ${last}`));
  if (self) parts.push(...profileButtons(c));
  return parts;
}

function profileButtons(c: CharacterRow): Part[] {
  const l = getLineage(c.lineages[0]);
  return [
      row(
        btn(id("attr", c.discordId, "ver", 1), c.freePoints ? `Atributos (${c.freePoints})` : "Atributos", { icon: "acao-chute", style: c.freePoints ? ButtonStyle.Primary : ButtonStyle.Secondary }),
        btn(id("mochila", c.discordId, "ver"), "Mochila", { icon: "bau" }),
        btn(id("lin", c.discordId, "ver"), "Linhagens", { icon: `raridade-${l?.rarity ?? "comum"}` }),
        btn(id("missoes", c.discordId, "ver"), "Missões", { icon: "missao" }),
        btn(id("treino", c.discordId, "ver"), "Treino", { icon: "treino" }),
      ),
      row(btn(id("traco", c.discordId, "ver"), c.traitPending || c.traits.length < c.traitSlots ? "Traços (pendente)" : "Traços", { icon: "despertar", style: c.traitPending || c.traits.length < c.traitSlots ? ButtonStyle.Primary : ButtonStyle.Secondary })),
  ];
}

// ---------- atributos ----------

export function attributes(c: CharacterRow, amount: number, msg = "", art?: Part): Part[] {
  const caps = capsOf(c);
  const keys = attrsOf(c);
  const lines = keys.map((k) => `${e(ATTR_ICON[k])} **${ATTR_LABEL[k]}** ${c.attrs[k]}/${caps[k]} \`${bar(c.attrs[k], 20, 10)}\`${c.trained[k] ? ` · +${c.trained[k]} treino` : ""}`).join("\n");
  const cost = respecCost(c.level);
  const btns = keys.map((k) => btn(id("attr", c.discordId, "add", k, amount), `+${amount} ${ATTR_LABEL[k].slice(0, 3)}`, { icon: ATTR_ICON[k], disabled: !c.freePoints || c.attrs[k] >= caps[k], style: ButtonStyle.Primary }));
  return [
    ...(art ? [art, text(`${c.autoAttrs ? `${e("check-in")} Distribuição automática **ligada**` : "Distribuição **na mão**"}\n-# Redistribuir e trocar de linhagem não mexem nos pontos de treino.`)] : [section(`## ${e("treino")} Atributos\n**${c.freePoints}** ponto(s) livre(s) · tetos pela linhagem principal\n-# Redistribuir e trocar de linhagem não mexem nos pontos de treino.\n${c.autoAttrs ? `${e("check-in")} Distribuição automática **ligada**` : "Distribuição **na mão**"}`, emojiUrl("treino")), sep(), text(lines)]),
    ...(msg ? [text(`> ${msg}`)] : []),
    sep(),
    row(...btns.slice(0, 3)),
    row(...btns.slice(3, 6)),
    row(
      ...[1, 5, 10].map((n) => btn(id("attr", c.discordId, "ver", n), `×${n}`, { style: n === amount ? ButtonStyle.Success : ButtonStyle.Secondary })),
      btn(id("attr", c.discordId, "auto", c.autoAttrs ? 0 : 1, amount), c.autoAttrs ? "Desligar automático" : "Ligar automático"),
      btn(id("attr", c.discordId, "reset", amount), cost ? `Redistribuir (${cost})` : "Redistribuir (grátis)", { style: ButtonStyle.Danger }),
    ),
  ];
}

// ---------- giro ----------

/** Giro grátis guardado (códigos de resgate). */
const freeSpinBtn = (c: CharacterRow) =>
  c.freeRolls.linhagem > 0 ? [btn(id("giro", c.discordId, "girar", 1, "gratis"), `Giro grátis · ${c.freeRolls.linhagem} ${c.freeRolls.linhagem === 1 ? "restante" : "restantes"}`, { style: ButtonStyle.Success, icon: "presente" })] : [];

export function gacha(c: CharacterRow, art?: Part): Part[] {
  const keeper = c.position === "goleiro";
  const odds = (["comum", "rara", "epica", "lendaria", "mitica"] as const)
    .filter((r) => !keeper || r !== "mitica")
    .map((r) => `${rar(r)} **${((r === "lendaria" && keeper ? GACHA_ODDS.lendaria + GACHA_ODDS.mitica : GACHA_ODDS[r]) * 100).toLocaleString("pt-BR")}%**`)
    .join("\n");
  const pool = allLineages().filter((l) => l.position === c.position);
  const have = pool.filter((l) => c.owned[l.id]).length;
  return [
    ...(art ? [art] : [section(`## ${e("giro")} Giro de linhagem\nPool de **${keeper ? "goleiro" : "linha"}** · você tem **${have}/${pool.length}**\n${e("moeda-jogo")} **${num(c.coins)}** moedas`, emojiUrl("giro")), sep(), text(odds)]),
    text(`-# Garantia: lendária ou melhor em ${PITY.lendaria} giros${art ? "" : ` (faltam ${PITY.lendaria - c.pity.sinceLegendary})`}${keeper ? "" : ` · mítica sobe a partir do ${PITY.miticaSoftFrom} e é certa no ${PITY.mitica}${art ? "" : ` (faltam ${PITY.mitica - c.pity.sinceMythic})`}`}. Repetida vira Ressonância (até ${MAX_RESONANCE}).`),
    row(
      ...freeSpinBtn(c),
      btn(id("giro", c.discordId, "girar", 1), `Girar 1× · ${num(SPIN_COST)}`, { style: ButtonStyle.Primary, icon: "giro", disabled: c.coins < SPIN_COST }),
      btn(id("giro", c.discordId, "girar", 10), `Girar 10× · ${num(SPIN10_COST)}`, { style: ButtonStyle.Success, icon: "bau", disabled: c.coins < SPIN10_COST }),
    ),
  ];
}

/** O que as repetidas do giro renderam (a imagem só mostra a Ressonância). */
function ganhoRepetidas(results: SpinResult[]): string {
  const ganho: Partial<Record<MaterialId, number>> = {};
  for (const r of results) if (r.essence) ganho[r.essence] = (ganho[r.essence] ?? 0) + 1;
  const tx = mats(ganho);
  return tx ? `-# Repetidas renderam essência: ${tx}\n` : "";
}

export function gachaResult(c: CharacterRow, results: SpinResult[], art?: Part, mostrarNova = false): Part[] {
  const order = ["comum", "rara", "epica", "lendaria", "mitica"];
  const best = results.reduce((a, b) => (order.indexOf(b.rarity) > order.indexOf(a.rarity) ? b : a));
  const list = results
    .map((r) => `${e(`raridade-${r.rarity}`)} **${r.lineage.name}** · ${RARITY_LABEL[r.rarity]}${r.isNew ? " · **NOVA!**" : ` · Ressonância ${Math.min(MAX_RESONANCE, r.copies - 1)}${r.essence ? ` · ${e(MATERIAL_ICON[r.essence])} +1` : ""}`}`)
    .join("\n");
  return [
    ...(art ? [art, ...(mostrarNova ? [text(list)] : []), text(results.length === 1 ? lineageBlock(best.lineage.id) : `### ${e(`raridade-${best.rarity}`)} Melhor do giro: ${best.lineage.name}\n-# ${RARITY_LABEL[best.rarity]} · ${best.lineage.style} · toque em Linhagens para ver e equipar`)] : [section(`## ${e(`raridade-${best.rarity}`)} ${best.lineage.name}\n**${RARITY_LABEL[best.rarity]}** · ${best.lineage.style}${best.isNew ? " · nova na coleção!" : ""}`, emojiUrl(`raridade-${best.rarity}`)), sep(), text(list)]),
    text(`${ganhoRepetidas(results)}-# ${e("moeda-jogo")} ${num(c.coins)} moedas restantes`),
    row(
      ...freeSpinBtn(c),
      btn(id("giro", c.discordId, "girar", 1), `De novo 1× · ${num(SPIN_COST)}`, { icon: "giro", disabled: c.coins < SPIN_COST }),
      btn(id("giro", c.discordId, "girar", 10), `10× · ${num(SPIN10_COST)}`, { icon: "bau", disabled: c.coins < SPIN10_COST }),
      btn(id("lin", c.discordId, "ver"), "Linhagens", { icon: `raridade-${best.rarity}` }),
    ),
  ];
}

// ---------- linhagens ----------

export function lineages(repo: Repo, c: CharacterRow, picked: string | null, msg = "", art?: Part): Part[] {
  const slots = lineageSlotsAt(c.level);
  const slotTxt = [0, 1, 2]
    .map((i) => {
      const lid = c.lineages[i];
      const l = lid ? getLineage(lid) : null;
      const lock = i >= slots ? ` ${e("area-trancada")} nível ${i === 1 ? 10 : 30}` : "";
      return `**${i === 0 ? "Principal" : `Espaço ${i + 1}`}** · ${l ? `${e(`raridade-${l.rarity}`)} ${l.name}` : "—"}${lock}`;
    })
    .join("\n");
  const order = ["mitica", "lendaria", "epica", "rara", "comum"];
  const owned = Object.keys(c.owned)
    .map((lid) => getLineage(lid)!)
    .filter(Boolean)
    .sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity));
  const parts: Part[] = [
    ...(art ? [art, ...(msg ? [text(`> ${msg}`)] : [])] : [section(`## ${e("carta-virada")} Linhagens\n${slotTxt}`, emojiUrl(`raridade-${getLineage(c.lineages[0])?.rarity ?? "comum"}`)), sep(), text(`-# Coleção (${owned.length}): ${owned.map((l) => `${e(`raridade-${l.rarity}`)} ${l.name}${c.owned[l.id] > 1 ? ` R${Math.min(MAX_RESONANCE, c.owned[l.id] - 1)}` : ""}`).join(" · ")}`)]),
    row(select(id("lin", c.discordId, "pick"), "Escolha uma linhagem da coleção", owned.map((l) => ({ label: `${l.name} · ${RARITY_LABEL[l.rarity]}`, value: l.id, description: `${l.position === "goleiro" ? "Goleiro" : "Linha"} · ${l.style}`, icon: `raridade-${l.rarity}`, default: l.id === picked })))),
  ];
  if (picked) {
    const l = getLineage(picked)!;
    parts.push(...(art ? [text(`${masteryLine(repo, c, l.id)}\n${lineageBlock(l.id)}`)] : [sep(), text(`### ${e(`raridade-${l.rarity}`)} ${l.name}\n${masteryLine(repo, c, l.id)}\n${lineageBlock(l.id)}`)]));
    const canMain = l.position === c.position;
    parts.push(
      row(
        btn(id("lin", c.discordId, "set", 0, l.id), "Usar como principal", { style: ButtonStyle.Primary, disabled: !canMain || c.lineages[0] === l.id }),
        btn(id("lin", c.discordId, "set", 1, l.id), "Espaço 2", { disabled: slots < 2 || c.lineages[1] === l.id }),
        btn(id("lin", c.discordId, "set", 2, l.id), "Espaço 3", { disabled: slots < 3 || c.lineages[2] === l.id }),
        btn(id("lin", c.discordId, "tirar", l.id), "Tirar", { style: ButtonStyle.Danger, disabled: !c.lineages.slice(1).includes(l.id) }),
      ),
    );
    parts.push(text(`-# Trocar linhagem devolve os pontos de atributo (de graça) porque os tetos mudam.`));
  }
  if (picked && art) parts.push(row(btn(id("lin", c.discordId, "ver"), "Voltar à coleção", { icon: "carta-virada" })));
  if (msg && !art) parts.push(text(`-# ${msg}`));
  return parts;
}

// ---------- mochila ----------

export function itemLine(it: Item, equipped: boolean): string {
  return `${e(slotIcon(it.slot))} ${itemName(it)} · ${it.quality}%${equipped ? " · **equipado**" : ""}`;
}

export function backpack(repo: Repo, c: CharacterRow, msg = "", art?: Part): Part[] {
  const items = repo.items(c.discordId);
  const equippedIds = new Set(Object.values(c.equipped));
  const order = ["lendaria", "epica", "rara", "comum"];
  items.sort((a, b) => Number(equippedIds.has(b.id)) - Number(equippedIds.has(a.id)) || order.indexOf(a.rarity) - order.indexOf(b.rarity) || b.plus - a.plus);
  const parts: Part[] = art ? [art] : [
    section(`## ${e("bau")} Mochila\n${e("moeda-jogo")} **${num(c.coins)}** · ${items.length} item(ns)\n${mats(c.materials) || "-# sem materiais"}`, emojiUrl("bau")),
    sep(),
    text(items.slice(0, 12).map((it) => itemLine(it, equippedIds.has(it.id))).join("\n") || "Nada ainda. Jogue partidas contra bots e treinos na Activity para ganhar drops."),
  ];
  if (!art && items.length > 12) parts.push(text(`-# +${items.length - 12} no menu abaixo`));
  if (items.length)
    parts.push(row(select(id("mochila", c.discordId, "item"), "Escolha um item", items.slice(0, 25).map((it) => ({ label: itemName(it), value: it.id, description: `${it.quality}% · ${itemStats(it).map(statLabel).join(" · ")}`, icon: slotIcon(it.slot) })))));
  parts.push(row(btn(id("mochila", c.discordId, "mats"), "Materiais e fusão", { icon: "essencia-rara" })));
  if (msg) parts.push(text(`${art ? ">" : "-#"} ${msg}`));
  return parts;
}

/** Cada material que o jogador tem, para que serve, e a fusão de essências. */
export function materialsScreen(c: CharacterRow, msg = ""): Part[] {
  const tem = (Object.keys(MATERIAL_LABEL) as MaterialId[]).filter((m) => (c.materials[m] ?? 0) > 0);
  const linhas = tem.map((m) => `${e(MATERIAL_ICON[m])} **${num(c.materials[m]!)}** ${MATERIAL_LABEL[m]}\n-# ${MATERIAL_INFO[m].use}`);
  const fundem = ESSENCES.filter((m) => fuseInto(m) && (c.materials[m] ?? 0) >= FUSE_COST);
  return [
    section(`## ${e("bau")} Materiais\n${linhas.join("\n") || "Nenhum ainda. Partidas contra bots, treinos e missões rendem materiais."}`, emojiUrl("bau")),
    sep(),
    text(`**Fundir essências**\n${FUSE_COST} iguais viram 1 da raridade seguinte.${fundem.length ? "" : `\n-# Você ainda não tem ${FUSE_COST} iguais.`}`),
    ...(msg ? [text(`> ${msg}`)] : []),
    ...(fundem.length ? [row(...fundem.map((m) => btn(id("mochila", c.discordId, "fundir", m), `${FUSE_COST} → 1 ${MATERIAL_LABEL[fuseInto(m)!].toLowerCase()}`, { icon: MATERIAL_ICON[m] })))] : []),
    row(btn(id("mochila", c.discordId, "ver"), "Voltar", {})),
  ];
}

export function itemDetail(repo: Repo, c: CharacterRow, it: Item, msg = "", confirmDismantle = false, art?: Part): Part[] {
  const equipped = c.equipped[it.slot] === it.id;
  const up = upgradeCost(it);
  const chance = upgradeChance(it);
  const rf = reforgeCost(it);
  const dm = dismantleYield(it);
  const lp = polishCost(it);
  const lm = polishCost(it, true);
  const lapida = canPolish(it) && it.quality < 100;
  const pode = (x: typeof lp) => c.coins >= x.coins && (c.materials[x.material] ?? 0) >= x.qty;
  const podeUp = it.plus < MAX_PLUS && pode(up);
  const stats = itemStats(it).map((s) => `▸ ${statLabel(s)}`).join("\n");
  const keeperOnly = SLOTS[it.slot].keeperOnly && c.position !== "goleiro";
  const parts: Part[] = [
    ...(art ? [art] : [section(`## ${e(slotIcon(it.slot))} ${itemName(it)}\n${rar(it.rarity)} · qualidade **${it.quality}%**${equipped ? " · **equipado**" : ""}\n${stats}${it.unique ? `\n${e("despertar")} **${UNIQUE_INFO[it.unique].name}** — ${UNIQUE_INFO[it.unique].desc}` : ""}`, emojiUrl(slotIcon(it.slot))), sep()]),
    text(
      [
        it.plus >= MAX_PLUS ? `**Aprimorar**: no máximo (+${MAX_PLUS})` : `**Aprimorar** +${it.plus + 1}: ${e("moeda-jogo")} ${up.coins} · ${e(MATERIAL_ICON[up.material])} ${up.qty} ${MATERIAL_LABEL[up.material]} · chance **${Math.round(chance * 100)}%**${it.fails ? ` (garantia +${it.fails * 15}%)` : ""}\n-# ${upgradeHint(it)}`,
        it.secondaries.length ? `**Lapidar** +${POLISH_STEP}% de qualidade${lapida ? `: ${e("moeda-jogo")} ${lp.coins} · ${e(MATERIAL_ICON[lp.material])} ${lp.qty}` : ""}\n-# ${polishHint(it)}` : "",
        it.secondaries.length ? `**Reforjar** 1 efeito: ${e("moeda-jogo")} ${rf.coins} · ${e(MATERIAL_ICON[rf.material])} ${rf.qty}` : "",
        `**Desmontar** rende: ${mats(dm)}`,
        `-# +1 a +5 nunca falha. Falha gasta só o material.${canUseCrystal(it) ? " Cristal de ascensão garante o sucesso." : ""}`,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ];
  if (msg) parts.push(text(`${art ? ">" : "-#"} ${msg}`));
  parts.push(
    row(
      equipped ? btn(id("mochila", c.discordId, "tirar", it.slot, it.id), "Desequipar", {}) : btn(id("mochila", c.discordId, "equipar", it.id), "Equipar", { style: ButtonStyle.Success, disabled: keeperOnly }),
      btn(id("mochila", c.discordId, "up", it.id), `Aprimorar ${Math.round(chance * 100)}%`, { style: ButtonStyle.Primary, icon: "material-travas", disabled: !podeUp }),
      ...it.secondaries.map((s, i) => btn(id("mochila", c.discordId, "reforjar", it.id, i), `Reforjar ${statLabel(s)}`, { icon: "fragmento", disabled: c.coins < rf.coins || (c.materials.fragmento ?? 0) < rf.qty })).slice(0, 2),
    ),
  );
  parts.push(
    row(
      ...(lapida ? [btn(id("mochila", c.discordId, "lapidar", it.id, 0), "Lapidar", { icon: MATERIAL_ICON[lp.material], disabled: !pode(lp) })] : []),
      ...(lapida && (c.materials.essencia_mitica ?? 0) > 0 ? [btn(id("mochila", c.discordId, "lapidar", it.id, 1), "Lapidar a 100%", { icon: "essencia-mitica", disabled: !pode(lm) })] : []),
      ...(podeUp && canUseCrystal(it) && (c.materials.ascensao ?? 0) > 0 ? [btn(id("mochila", c.discordId, "up", it.id, "cristal"), "Aprimorar com cristal", { style: ButtonStyle.Primary, icon: "material-ascensao" })] : []),
      confirmDismantle ? btn(id("mochila", c.discordId, "desmontar", it.id, 1), "Confirmar desmontar", { style: ButtonStyle.Danger }) : btn(id("mochila", c.discordId, "desmontar", it.id, 0), "Desmontar", { style: ButtonStyle.Danger }),
      btn(id("mochila", c.discordId, "ver"), "Voltar", {}),
    ),
  );
  return parts;
}

// ---------- ranking ----------

export type RankKind = "nivel" | "vitorias" | "gols" | "assistencias";
export const RANK_LABEL: Record<RankKind, string> = { nivel: "Nível", vitorias: "Vitórias", gols: "Gols", assistencias: "Assistências" };
const RANK_UNIT: Record<Exclude<RankKind, "nivel">, [string, string]> = { vitorias: ["vitória", "vitórias"], gols: ["gol", "gols"], assistencias: ["assistência", "assistências"] };
/** "nível 12", "1 gol", "3 assistências". */
export const rankValue = (kind: RankKind, p: { level: number; value: number }) => (kind === "nivel" ? `nível ${p.level}` : `${num(p.value)} ${RANK_UNIT[kind][p.value === 1 ? 0 : 1]}`);

export function ranking(repo: Repo, kind: RankKind, viewer: string, art?: Part): Part[] {
  const list = repo.ranking(kind, 10);
  const medal = ["trofeu-copa", "trofeu-liga-neo", "trofeu-regional"];
  const lines = list
    .map((r, i) => {
      const l = getLineage(r.lineage);
      const pos = i < 3 ? e(medal[i]) : `\`${String(i + 1).padStart(2, " ")}\``;
      return `${pos} **${r.name}** ${l ? e(`raridade-${l.rarity}`) : ""} · ${rankValue(kind, r)}`;
    })
    .join("\n");
  return [
    ...(art ? [art] : [section(`## ${e("ranking")} Ranking · ${RANK_LABEL[kind]}`, emojiUrl("ranking")), sep(), text(lines || "Ninguém ainda.")]),
    row(...(Object.keys(RANK_LABEL) as RankKind[]).map((k) => btn(id("ranking", viewer, "ver", k), RANK_LABEL[k], { style: k === kind ? ButtonStyle.Primary : ButtonStyle.Secondary }))),
  ];
}

// ---------- anúncio ----------

export function announceDrop(name: string, lines: string[], rarity: string): Part[] {
  return [section(`## ${e("bau")} Drop ${RARITY_LABEL[rarity]?.toLowerCase() ?? ""}!\n**${name}** conseguiu:\n${lines.join("\n")}`, emojiUrl(`raridade-${rarity}`))];
}

/** Anúncio com faixa: gema da raridade, nome e o jogador em ação. */
export const announceScene = (name: string, lines: string[], rarity: string): Promise<Cena> =>
  comArte("drop", `Drop ${RARITY_LABEL[rarity] ?? ""} de ${name}`, () => faixaArt({ icone: `raridade-${rarity}`, rotulo: `Drop ${RARITY_LABEL[rarity] ?? ""}`, titulo: name, resumo: lines[0], cor: `#${RARITY_COLOR[rarity].toString(16).padStart(6, "0")}`, cenario: "bg-giro", pose: "pose-finalizacao" }), (art) => (art ? [art, text(lines.join("\n"))] : announceDrop(name, lines, rarity)));

export { BAD, BRAND, OK };
