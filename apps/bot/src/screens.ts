// Telas do bot (Components V2). Cada função devolve o container pronto e os botões usam ids "cmd|dono|ação|args".

import {
  AREA_LABEL,
  ATTR_LABEL,
  CHECKIN_REWARD,
  FOCUS_MATCHES_PER_DAY,
  GACHA_ODDS,
  MATERIAL_LABEL,
  MAX_PLUS,
  MAX_RESONANCE,
  PITY,
  SLOTS,
  SPIN10_COST,
  SPIN_COST,
  UNIQUE_INFO,
  allLineages,
  dailyMissions,
  dismantleYield,
  getLineage,
  getTechnique,
  itemName,
  itemStats,
  reforgeCost,
  statLabel,
  upgradeChance,
  upgradeCost,
  xpToNext,
  type AttrKey,
  type GearSlot,
  type Item,
  type MaterialId,
} from "@ego/content";
import { capsOf, dayKey, lineageSlotsAt, respecCost, type CharacterRow, type Repo, type SpinResult } from "@ego/db";
import { BAD, BRAND, ButtonStyle, OK, RARITY_COLOR, RARITY_LABEL, bar, btn, card, e, emojiUrl, num, rar, row, section, sectionBtn, select, sep, text, type Part } from "./ui";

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

export function fichaStart(owner: string): Part[] {
  return [
    section(`## ${e("check-in")} Criar ficha\nBem-vindo ao **EGO**. Sua primeira linhagem sai num giro: as chances são as mesmas do \`/giro\`.\n\n${e("bola")} **Linha** — chuta, passa, dribla e desarma.\n${e("luvas-goleiro")} **Goleiro** — defende o gol e repõe a bola.`, emojiUrl("carta-virada")),
    sep(),
    text(`-# Comum 50% · Rara 30% · Épica 14,5% · Lendária 5% · Mítica 0,5% (goleiro não tem mítica)`),
    row(btn(id("ficha", owner, "criar", "linha"), "Jogador de linha", { style: ButtonStyle.Primary, icon: "bola" }), btn(id("ficha", owner, "criar", "goleiro"), "Goleiro", { style: ButtonStyle.Primary, icon: "luvas-goleiro" })),
  ];
}

export function spinning(label: string): Part[] {
  return [section(`## ${e("giro")} ${label}\n${e("carta-virada")} ${e("carta-virada")} ${e("carta-virada")}\n-# girando…`, emojiUrl("giro"))];
}

export function lineageBlock(lineageId: string): string {
  const l = getLineage(lineageId);
  if (!l) return "";
  const passives = l.passives.map((p) => `> **${p.name}** — ${p.desc}`).join("\n");
  const techs = l.techniques.map((t) => `${t.kind === "despertar" ? e("despertar") : e(`raridade-${l.rarity}`)} **${t.name}** · ${t.desc}`).join("\n");
  return `${passives}\n\n${techs}`;
}

export function fichaCreated(owner: string, c: CharacterRow): Part[] {
  const l = getLineage(c.lineages[0])!;
  return [
    section(`## ${e(`raridade-${l.rarity}`)} ${l.name}\n**${RARITY_LABEL[l.rarity]}** · ${l.position === "goleiro" ? "Goleiro" : "Linha"} · ${l.style}\nFicha de **${c.name}** criada!`, emojiUrl(`raridade-${l.rarity}`)),
    sep(),
    text(lineageBlock(l.id)),
    sep(),
    text(`-# Abra a Activity no chat para jogar. Subindo de nível você ganha pontos para \`/atributos\`.`),
    row(btn(id("perfil", owner, "ver"), "Ver perfil", { icon: "xp" }), btn(id("attr", owner, "ver", 1), "Atributos", { icon: "acao-chute" }), btn(id("missoes", owner, "ver"), "Missões", { icon: "missao" })),
  ];
}

// ---------- perfil ----------

export function profile(repo: Repo, who: Who, self: boolean): Part[] {
  const c = repo.getCharacter(who.id)!;
  const l = getLineage(c.lineages[0]);
  const caps = capsOf(c);
  const focus = Math.max(0, FOCUS_MATCHES_PER_DAY - (c.daily.day === dayKey() ? c.daily.matches : 0));
  const head = [
    `## ${c.name}`,
    `${l ? rar(l.rarity) : ""} · **${l?.name ?? "?"}** · ${c.position === "goleiro" ? "Goleiro" : "Linha"} · ${AREA_LABEL[c.area]}`,
    `${e("xp")} **Nível ${c.level}** \`${bar(c.xp, xpToNext(c.level))}\` ${c.xp}/${xpToNext(c.level)}`,
    `${e("moeda-jogo")} **${num(c.coins)}**  ·  ${e("bau")} Foco ${focus}/${FOCUS_MATCHES_PER_DAY}${c.streak ? `  ·  ${e("trofeu-regional")} ${c.streak} seguidas` : ""}`,
  ].join("\n");
  const attrs = attrsOf(c)
    .map((k) => `${e(ATTR_ICON[k])} ${ATTR_LABEL[k]} **${c.attrs[k]}**/${caps[k]}`)
    .join("\n");
  const lins = c.lineages
    .map((lid, i) => {
      const x = getLineage(lid);
      return x ? `${e(`raridade-${x.rarity}`)} **${x.name}**${i === 0 ? " · principal" : ` · +1 ${ATTR_LABEL[x.specialty]}`}` : "";
    })
    .join("\n");
  const techs = c.loadout.map((t) => `${getTechnique(t)?.kind === "despertar" ? e("despertar") : "▸"} ${getTechnique(t)?.name ?? t}`).join("\n") || "—";
  const gear = repo.equippedItems(c.discordId);
  const gearTxt = (Object.keys(SLOTS) as GearSlot[])
    .filter((s) => !SLOTS[s].keeperOnly || c.position === "goleiro")
    .map((s) => {
      const it = gear.find((i) => i.slot === s);
      return it ? `${e(slotIcon(s))} ${itemName(it)}${it.unique ? ` ${e("despertar")}` : ""}` : `${e(slotIcon(s))} -# vazio`;
    })
    .join("\n");
  const last = repo
    .matchesOf(c.discordId, 5)
    .map((m) => (m.winner === "draw" ? "🟨" : m.winner === m.team ? "🟩" : "🟥"))
    .join("");
  const parts: Part[] = [
    section(head, who.avatar ?? emojiUrl(`raridade-${l?.rarity ?? "comum"}`)),
    sep(),
    text(`### Atributos${c.freePoints ? ` · ${c.freePoints} livre(s)` : ""}\n${attrs}`),
    sep(),
    text(`### Linhagens\n${lins}\n### Técnicas montadas\n${techs}`),
    sep(),
    text(`### Equipamento\n${gearTxt}${Object.keys(c.materials).length ? `\n-# ${mats(c.materials)}` : ""}`),
  ];
  if (last) parts.push(text(`-# Últimas partidas: ${last}`));
  if (self)
    parts.push(
      row(
        btn(id("attr", c.discordId, "ver", 1), c.freePoints ? `Atributos (${c.freePoints})` : "Atributos", { icon: "acao-chute", style: c.freePoints ? ButtonStyle.Primary : ButtonStyle.Secondary }),
        btn(id("mochila", c.discordId, "ver"), "Mochila", { icon: "bau" }),
        btn(id("lin", c.discordId, "ver"), "Linhagens", { icon: `raridade-${l?.rarity ?? "comum"}` }),
        btn(id("missoes", c.discordId, "ver"), "Missões", { icon: "missao" }),
      ),
    );
  return parts;
}

// ---------- atributos ----------

export function attributes(c: CharacterRow, amount: number, msg = ""): Part[] {
  const caps = capsOf(c);
  const keys = attrsOf(c);
  const lines = keys.map((k) => `${e(ATTR_ICON[k])} **${ATTR_LABEL[k]}** ${c.attrs[k]}/${caps[k]} \`${bar(c.attrs[k], 20, 10)}\``).join("\n");
  const cost = respecCost(c.level);
  const btns = keys.map((k) => btn(id("attr", c.discordId, "add", k, amount), `+${amount} ${ATTR_LABEL[k].slice(0, 3)}`, { icon: ATTR_ICON[k], disabled: !c.freePoints || c.attrs[k] >= caps[k], style: ButtonStyle.Primary }));
  return [
    section(`## ${e("treino")} Atributos\n**${c.freePoints}** ponto(s) livre(s) · tetos pela linhagem principal\n${c.autoAttrs ? `${e("check-in")} Distribuição automática **ligada**` : "Distribuição **na mão**"}`, emojiUrl("treino")),
    sep(),
    text(lines),
    ...(msg ? [text(`-# ${msg}`)] : []),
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

export function gacha(c: CharacterRow): Part[] {
  const keeper = c.position === "goleiro";
  const odds = (["comum", "rara", "epica", "lendaria", "mitica"] as const)
    .filter((r) => !keeper || r !== "mitica")
    .map((r) => `${rar(r)} **${((r === "lendaria" && keeper ? GACHA_ODDS.lendaria + GACHA_ODDS.mitica : GACHA_ODDS[r]) * 100).toLocaleString("pt-BR")}%**`)
    .join("\n");
  const pool = allLineages().filter((l) => l.position === c.position);
  const have = pool.filter((l) => c.owned[l.id]).length;
  return [
    section(`## ${e("giro")} Giro de linhagem\nPool de **${keeper ? "goleiro" : "linha"}** · você tem **${have}/${pool.length}**\n${e("moeda-jogo")} **${num(c.coins)}** moedas`, emojiUrl("giro")),
    sep(),
    text(odds),
    text(`-# Garantia: lendária ou melhor em ${PITY.lendaria} giros (faltam ${PITY.lendaria - c.pity.sinceLegendary})${keeper ? "" : ` · mítica sobe a partir do ${PITY.miticaSoftFrom} e é certa no ${PITY.mitica} (faltam ${PITY.mitica - c.pity.sinceMythic})`}. Repetida vira Ressonância (até ${MAX_RESONANCE}).`),
    row(
      btn(id("giro", c.discordId, "girar", 1), `Girar 1× · ${num(SPIN_COST)}`, { style: ButtonStyle.Primary, icon: "giro", disabled: c.coins < SPIN_COST }),
      btn(id("giro", c.discordId, "girar", 10), `Girar 10× · ${num(SPIN10_COST)}`, { style: ButtonStyle.Success, icon: "bau", disabled: c.coins < SPIN10_COST }),
    ),
  ];
}

export function gachaResult(c: CharacterRow, results: SpinResult[]): Part[] {
  const order = ["comum", "rara", "epica", "lendaria", "mitica"];
  const best = results.reduce((a, b) => (order.indexOf(b.rarity) > order.indexOf(a.rarity) ? b : a));
  const list = results
    .map((r) => `${e(`raridade-${r.rarity}`)} **${r.lineage.name}** · ${RARITY_LABEL[r.rarity]}${r.isNew ? " · **NOVA!**" : ` · Ressonância ${Math.min(MAX_RESONANCE, r.copies - 1)}`}`)
    .join("\n");
  return [
    section(`## ${e(`raridade-${best.rarity}`)} ${best.lineage.name}\n**${RARITY_LABEL[best.rarity]}** · ${best.lineage.style}${best.isNew ? " · nova na coleção!" : ""}`, emojiUrl(`raridade-${best.rarity}`)),
    sep(),
    text(list),
    text(`-# ${e("moeda-jogo")} ${num(c.coins)} moedas restantes`),
    row(
      btn(id("giro", c.discordId, "girar", 1), `De novo 1× · ${num(SPIN_COST)}`, { icon: "giro", disabled: c.coins < SPIN_COST }),
      btn(id("giro", c.discordId, "girar", 10), `10× · ${num(SPIN10_COST)}`, { icon: "bau", disabled: c.coins < SPIN10_COST }),
      btn(id("lin", c.discordId, "ver"), "Linhagens", { icon: `raridade-${best.rarity}` }),
    ),
  ];
}

// ---------- linhagens ----------

export function lineages(c: CharacterRow, picked: string | null, msg = ""): Part[] {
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
    section(`## ${e("carta-virada")} Linhagens\n${slotTxt}`, emojiUrl(`raridade-${getLineage(c.lineages[0])?.rarity ?? "comum"}`)),
    sep(),
    text(`-# Coleção (${owned.length}): ${owned.map((l) => `${e(`raridade-${l.rarity}`)} ${l.name}${c.owned[l.id] > 1 ? ` R${Math.min(MAX_RESONANCE, c.owned[l.id] - 1)}` : ""}`).join(" · ")}`),
    row(select(id("lin", c.discordId, "pick"), "Escolha uma linhagem da coleção", owned.map((l) => ({ label: `${l.name} · ${RARITY_LABEL[l.rarity]}`, value: l.id, description: `${l.position === "goleiro" ? "Goleiro" : "Linha"} · ${l.style}`, icon: `raridade-${l.rarity}`, default: l.id === picked })))),
  ];
  if (picked) {
    const l = getLineage(picked)!;
    parts.push(sep(), text(`### ${e(`raridade-${l.rarity}`)} ${l.name}\n${lineageBlock(l.id)}`));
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
  if (msg) parts.push(text(`-# ${msg}`));
  return parts;
}

// ---------- mochila ----------

export function itemLine(it: Item, equipped: boolean): string {
  return `${e(slotIcon(it.slot))} ${itemName(it)} · ${it.quality}%${equipped ? " · **equipado**" : ""}`;
}

export function backpack(repo: Repo, c: CharacterRow, msg = ""): Part[] {
  const items = repo.items(c.discordId);
  const equippedIds = new Set(Object.values(c.equipped));
  const order = ["lendaria", "epica", "rara", "comum"];
  items.sort((a, b) => Number(equippedIds.has(b.id)) - Number(equippedIds.has(a.id)) || order.indexOf(a.rarity) - order.indexOf(b.rarity) || b.plus - a.plus);
  const parts: Part[] = [
    section(`## ${e("bau")} Mochila\n${e("moeda-jogo")} **${num(c.coins)}** · ${items.length} item(ns)\n${mats(c.materials) || "-# sem materiais"}`, emojiUrl("bau")),
    sep(),
    text(items.slice(0, 12).map((it) => itemLine(it, equippedIds.has(it.id))).join("\n") || "Nada ainda. Jogue partidas contra bots e treinos na Activity para ganhar drops."),
  ];
  if (items.length > 12) parts.push(text(`-# +${items.length - 12} no menu abaixo`));
  if (items.length)
    parts.push(row(select(id("mochila", c.discordId, "item"), "Escolha um item", items.slice(0, 25).map((it) => ({ label: itemName(it), value: it.id, description: `${it.quality}% · ${itemStats(it).map(statLabel).join(" · ")}`, icon: slotIcon(it.slot) })))));
  if (msg) parts.push(text(`-# ${msg}`));
  return parts;
}

export function itemDetail(repo: Repo, c: CharacterRow, it: Item, msg = "", confirmDismantle = false): Part[] {
  const equipped = c.equipped[it.slot] === it.id;
  const up = upgradeCost(it);
  const chance = upgradeChance(it);
  const rf = reforgeCost(it);
  const dm = dismantleYield(it);
  const stats = itemStats(it).map((s) => `▸ ${statLabel(s)}`).join("\n");
  const keeperOnly = SLOTS[it.slot].keeperOnly && c.position !== "goleiro";
  const parts: Part[] = [
    section(`## ${e(slotIcon(it.slot))} ${itemName(it)}\n${rar(it.rarity)} · qualidade **${it.quality}%**${equipped ? " · **equipado**" : ""}\n${stats}${it.unique ? `\n${e("despertar")} **${UNIQUE_INFO[it.unique].name}** — ${UNIQUE_INFO[it.unique].desc}` : ""}`, emojiUrl(slotIcon(it.slot))),
    sep(),
    text(
      [
        it.plus >= MAX_PLUS ? `**Aprimorar**: no máximo (+${MAX_PLUS})` : `**Aprimorar** +${it.plus + 1}: ${e("moeda-jogo")} ${up.coins} · ${e(MATERIAL_ICON[up.material])} ${up.qty} ${MATERIAL_LABEL[up.material]} · chance **${Math.round(chance * 100)}%**${it.fails ? ` (garantia +${it.fails * 15}%)` : ""}`,
        it.secondaries.length ? `**Reforjar** 1 efeito: ${e("moeda-jogo")} ${rf.coins} · ${e(MATERIAL_ICON[rf.material])} ${rf.qty}` : "",
        `**Desmontar** rende: ${mats(dm)}`,
        `-# +1 a +5 nunca falha. Falha gasta só o material. +5 e +10 dão fôlego extra.`,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ];
  if (msg) parts.push(text(`-# ${msg}`));
  parts.push(
    row(
      equipped ? btn(id("mochila", c.discordId, "tirar", it.slot, it.id), "Desequipar", {}) : btn(id("mochila", c.discordId, "equipar", it.id), "Equipar", { style: ButtonStyle.Success, disabled: keeperOnly }),
      btn(id("mochila", c.discordId, "up", it.id), `Aprimorar ${Math.round(chance * 100)}%`, { style: ButtonStyle.Primary, icon: "material-travas", disabled: it.plus >= MAX_PLUS || c.coins < up.coins || (c.materials[up.material] ?? 0) < up.qty }),
      ...it.secondaries.map((s, i) => btn(id("mochila", c.discordId, "reforjar", it.id, i), `Reforjar ${statLabel(s)}`, { icon: "fragmento", disabled: c.coins < rf.coins || (c.materials.fragmento ?? 0) < rf.qty })).slice(0, 2),
    ),
  );
  parts.push(
    row(
      confirmDismantle ? btn(id("mochila", c.discordId, "desmontar", it.id, 1), "Confirmar desmontar", { style: ButtonStyle.Danger }) : btn(id("mochila", c.discordId, "desmontar", it.id, 0), "Desmontar", { style: ButtonStyle.Danger }),
      btn(id("mochila", c.discordId, "ver"), "Voltar", {}),
    ),
  );
  return parts;
}

// ---------- missões ----------

export function missions(c: CharacterRow, msg = ""): Part[] {
  const list = dailyMissions(c.missions.day, c.discordId, c.position);
  const parts: Part[] = [
    section(`## ${e("missao")} Missões de hoje\nRenovam à meia-noite (horário de Brasília).`, emojiUrl("missao")),
    sep(),
    c.missions.checkin
      ? text(`${e("check-in")} **Check-in** feito hoje.`)
      : sectionBtn(`${e("check-in")} **Check-in diário** · ${e("moeda-jogo")} ${CHECKIN_REWARD.coins} ${mats(CHECKIN_REWARD.materials)}`, btn(id("missoes", c.discordId, "checkin"), "Fazer check-in", { style: ButtonStyle.Success })),
    sep(),
  ];
  for (const m of list) {
    const have = Math.min(m.goal, c.missions.stats[m.stat] ?? 0);
    const done = have >= m.goal;
    const claimed = c.missions.claimed.includes(m.id);
    const reward = `${e("moeda-jogo")} ${m.coins}${m.materials ? `  ${mats(m.materials)}` : ""}`;
    const md = `**${m.label}**\n\`${bar(have, m.goal, 10)}\` ${have}/${m.goal} · ${reward}`;
    parts.push(sectionBtn(md, btn(id("missoes", c.discordId, "resgatar", m.id), claimed ? "Resgatada" : done ? "Resgatar" : "Em andamento", { style: claimed ? ButtonStyle.Secondary : done ? ButtonStyle.Success : ButtonStyle.Secondary, disabled: claimed || !done })));
  }
  if (msg) parts.push(text(`-# ${msg}`));
  return parts;
}

// ---------- ranking ----------

export type RankKind = "nivel" | "vitorias" | "gols";
const RANK_LABEL: Record<RankKind, string> = { nivel: "Nível", vitorias: "Vitórias", gols: "Gols" };

export function ranking(repo: Repo, kind: RankKind, viewer: string): Part[] {
  const list = repo.ranking(kind, 10);
  const medal = ["trofeu-copa", "trofeu-liga-neo", "trofeu-regional"];
  const lines = list
    .map((r, i) => {
      const l = getLineage(r.lineage);
      const pos = i < 3 ? e(medal[i]) : `\`${String(i + 1).padStart(2, " ")}\``;
      return `${pos} **${r.name}** ${l ? e(`raridade-${l.rarity}`) : ""} · ${kind === "nivel" ? `nível ${r.level}` : `${r.value} ${RANK_LABEL[kind].toLowerCase()}`}`;
    })
    .join("\n");
  return [
    section(`## ${e("ranking")} Ranking · ${RANK_LABEL[kind]}`, emojiUrl("ranking")),
    sep(),
    text(lines || "Ninguém ainda."),
    row(...(Object.keys(RANK_LABEL) as RankKind[]).map((k) => btn(id("ranking", viewer, "ver", k), RANK_LABEL[k], { style: k === kind ? ButtonStyle.Primary : ButtonStyle.Secondary }))),
  ];
}

// ---------- anúncio ----------

export function announceDrop(name: string, lines: string[], rarity: string): Part[] {
  return [section(`## ${e("bau")} Drop ${RARITY_LABEL[rarity]?.toLowerCase() ?? ""}!\n**${name}** conseguiu:\n${lines.join("\n")}`, emojiUrl(`raridade-${rarity}`))];
}

export { BAD, BRAND, OK };
