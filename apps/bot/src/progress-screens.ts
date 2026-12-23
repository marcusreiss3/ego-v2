// Telas da progressão (Components V2): /missoes, /treino, /build, consultas da staff e avisos por DM.
// Os dados vêm sempre do banco (repo.progress), nunca de contadores em memória.

import { ATTR_LABEL, BUILD_SLOT2_LEVEL, CHECKIN_REWARD, getLineage, getMission, MASTERY_REWARDS, MATERIAL_LABEL, RP_CONFIG, TRAINING_CYCLE, type AttrKey, type MaterialId } from "@ego/content";
import { timeZone, type CharacterRow, type LedgerRow, type MissionRow, type Repo } from "@ego/db";
import { faixaArt, type Faixa } from "./art/telas";
import { COR, RAR } from "./art/kit";
import { ATTR_ICON, MATERIAL_ICON, id } from "./screens";
import { ButtonStyle, bar, btn, e, emojiUrl, comArte, num, row, section, sectionBtn, select, sep, text, type Cena, type Part } from "./ui";

const when = (ms: number) => `<t:${Math.floor(ms / 1000)}:R>`;
const date = (ms: number) => `<t:${Math.floor(ms / 1000)}:d>`;

const mats = (m: Partial<Record<MaterialId, number>>) =>
  (Object.entries(m) as [MaterialId, number][])
    .filter(([, q]) => q > 0)
    .map(([k, q]) => `${e(MATERIAL_ICON[k])} ${q} ${MATERIAL_LABEL[k]}`)
    .join(" · ");

// ---------- /missoes ----------

function rewardTxt(r: MissionRow): string {
  const extra = mats(r.materials);
  return `${e("xp")} ${r.xp} XP + ${e("moeda-jogo")} ${num(r.coins)} moedas${extra ? ` · ${extra}` : ""}`;
}

function missionBlock(r: MissionRow): string {
  const have = Math.min(r.goal, r.progress);
  const left = r.goal - have;
  const [one, many] = r.def.unit;
  const state = r.completedAt ? `${e("check-in")} **Concluída**${r.rewardedAt ? " · recompensa recebida" : ""}` : have > 0 ? "Em andamento" : "Não iniciada";
  return [
    `${e(r.def.icon)} **${r.def.name}** · ${state}`,
    r.def.desc,
    `\`${bar(have, r.goal, 12)}\` Progresso: **${have}/${r.goal}**${left > 0 ? ` · Falta: ${left} ${left === 1 ? one : many}` : ""}`,
    `-# Recompensa: ${rewardTxt(r)}`,
  ].join("\n");
}

function bonusBlock(b: MissionRow, label: string): string {
  const have = Math.min(b.goal, b.progress);
  return [
    `${e("bau")} **${label}** · ${b.completedAt ? `${e("check-in")} **Recebido**` : `Progresso: **${have}/${b.goal}**`}`,
    `${b.def.desc.replace(/\.$/, "")} para receber **${b.xp} XP** adicionais${b.coins ? ` + ${num(b.coins)} moedas` : ""}.`,
    `\`${bar(have, b.goal, 12)}\``,
  ].join("\n");
}

export type MissionTab = "diaria" | "semanal";

export function missionsScreen(repo: Repo, c: CharacterRow, msg = "", tab: MissionTab = "diaria", art?: Part): Part[] {
  const v = repo.progress.missions.view(c.discordId);
  const daily = tab === "diaria";
  const p = daily ? v.daily : v.weekly;
  if (art) {
    const out: Part[] = [art];
    if (msg) out.push(text(`> ${msg}`));
    if (daily && !c.missions.checkin) out.push(row(btn(id("missoes", c.discordId, "checkin", "diaria"), "Fazer check-in", { style: ButtonStyle.Success, icon: "check-in" })));
    out.push(text(`-# O progresso conta sozinho e a recompensa cai na hora em que você conclui. Fuso: ${timeZone()}.`));
    return out;
  }
  const parts: Part[] = [
    section(
      `## ${e("missao")} Missões ${daily ? "diárias" : "semanais"}\n${daily ? `Renovam à meia-noite (${timeZone()}).` : `Renovam no domingo 00:00 (${timeZone()}).`}\nO progresso conta sozinho; a recompensa cai na hora em que você conclui.`,
      emojiUrl("missao"),
    ),
    sep(),
  ];
  if (daily) {
    parts.push(
      c.missions.checkin
        ? text(`${e("check-in")} **Check-in** feito hoje.`)
        : sectionBtn(`${e("check-in")} **Check-in diário** · ${e("moeda-jogo")} ${CHECKIN_REWARD.coins} ${mats(CHECKIN_REWARD.materials)}`, btn(id("missoes", c.discordId, "checkin", "diaria"), "Fazer check-in", { style: ButtonStyle.Success })),
      sep(true),
    );
  }
  parts.push(...p.missions.map((r) => text(missionBlock(r))), sep(true), text(bonusBlock(p.bonus, daily ? "BÔNUS DIÁRIO" : "BÔNUS SEMANAL")));
  if (msg) parts.push(text(`-# ${msg}`));
  return parts;
}

/** Botões que ficam embaixo do container do /missoes: abas diária/semanal e atalhos. */
export function missionsRows(repo: Repo, c: CharacterRow, tab: MissionTab = "diaria") {
  const v = repo.progress.missions.view(c.discordId);
  const daily = tab === "diaria";
  return [
    row(
      btn(id("missoes", c.discordId, "ver", "diaria"), `Diárias ${v.daily.done}/${v.daily.missions.length}`, { icon: "calendario-evento", style: daily ? ButtonStyle.Primary : ButtonStyle.Secondary, disabled: daily }),
      btn(id("missoes", c.discordId, "ver", "semanal"), `Semanais ${v.weekly.done}/${v.weekly.missions.length}`, { icon: "trofeu-copa", style: daily ? ButtonStyle.Secondary : ButtonStyle.Primary, disabled: !daily }),
      btn(id("missoes", c.discordId, "atualizar", tab), "Atualizar", { icon: "missao" }),
    ),
    row(btn(id("treino", c.discordId, "ver"), "Treinamento", { icon: "treino" }), btn(id("perfil", c.discordId, "ver"), "Perfil", { icon: "xp" })),
  ];
}

// ---------- /treino ----------

export function trainingScreen(repo: Repo, c: CharacterRow, opts: { msg?: string; confirm?: AttrKey; art?: Part } = {}): Part[] {
  const v = repo.progress.training.view(c.discordId)!;
  const cyc = v.cycle;
  const head = [
    `## ${e("treino")} Treinamento especializado`,
    `Escolha **um** atributo e treine em **${TRAINING_CYCLE.sessions} dias diferentes** dentro de um ciclo de pelo menos **${TRAINING_CYCLE.minDays} dias**: no fim, **+1 ponto** nele.`,
    `Pontos de treino: **${v.trainedTotal}/${v.limit}** (limite = nível ÷ 5)`,
  ].join("\n");
  const parts: Part[] = opts.art ? [opts.art] : [section(head, emojiUrl("treino")), sep()];
  if (!cyc && opts.art) parts.push(text("Escolha **um** atributo no menu para começar um ciclo."));
  else if (!cyc) parts.push(text(`${e("escada")} Nenhum foco ativo. Escolha um atributo abaixo para começar um ciclo.`));
  else {
    const days = v.sessionDays.length;
    const status =
      cyc.status === "pending"
        ? `${e("check-in")} **Ciclo concluído — ponto pendente.** ${v.pendingReason ?? ""}\n-# O ponto sai sozinho quando você puder recebê-lo. Enquanto isso, não dá para começar outro ciclo.`
        : days >= TRAINING_CYCLE.sessions
          ? `${e("check-in")} Sessões completas. O ponto sai ${when(v.readyAt!)} (mínimo de ${TRAINING_CYCLE.minDays} dias).`
          : `Faltam **${TRAINING_CYCLE.sessions - days}** sessão(ões) em dias diferentes · ciclo libera ${when(v.readyAt!)}`;
    if (opts.art) parts.push(text(status));
    else parts.push(
      text(
        [
          `${e(ATTR_ICON[cyc.attr])} **Foco: ${ATTR_LABEL[cyc.attr]}** · começou ${date(cyc.startedAt)}`,
          `\`${bar(days, TRAINING_CYCLE.sessions, 12)}\` Sessões: **${days}/${TRAINING_CYCLE.sessions}**`,
          status,
        ].join("\n"),
      ),
    );
  }
  parts.push(
    sep(),
    text(
      [
        `**Como treinar** (1 sessão por dia conta para o ciclo):`,
        `▸ Activity: treino focado do atributo em foco (Finalização, Rondo, Circuito, Arrancada, Muralha, Duelo, Reflexo).`,
        `▸ RP: ${RP_CONFIG.trainingMessages} mensagens nos canais de RP no mesmo dia, mesmo sozinho.`,
        `-# Qualquer treino válido também completa a missão diária de Treinamento. O treino em si não dá XP de personagem; as mensagens de RP dão.`,
      ].join("\n"),
    ),
  );
  const attrs = v.trainable;
  if (opts.confirm && cyc && cyc.attr !== opts.confirm) {
    parts.push(
      sep(),
      text(`${e("area-trancada")} Trocar o foco para **${ATTR_LABEL[opts.confirm]}** encerra o ciclo atual de **${ATTR_LABEL[cyc.attr]}** sem ponto e descarta as ${v.sessionDays.length} sessão(ões).`),
      row(btn(id("treino", c.discordId, "foco", opts.confirm, 1), `Trocar para ${ATTR_LABEL[opts.confirm]}`, { style: ButtonStyle.Danger }), btn(id("treino", c.discordId, "ver"), "Manter o foco", {})),
    );
  } else if (cyc?.status !== "pending") {
    parts.push(
      row(
        select(
          id("treino", c.discordId, "escolher"),
          cyc ? "Trocar o foco (descarta o ciclo atual)" : "Escolha o atributo para treinar",
          attrs.map((k) => ({ label: `${ATTR_LABEL[k]} · ${c.attrs[k]} (+${c.trained[k]} treino)`, value: k, icon: ATTR_ICON[k], default: cyc?.attr === k })),
        ),
      ),
    );
  }
  if (v.history.length) parts.push(text(`-# Histórico: ${v.history.slice(0, 5).map((h) => `${ATTR_LABEL[h.attr]} ${h.status === "granted" ? "✔ +1" : "✖ trocado"} (${date(h.endedAt ?? h.startedAt)})`).join(" · ")}`));
  if (opts.msg) parts.push(text(`${opts.art ? ">" : "-#"} ${opts.msg}`));
  return parts;
}

// ---------- /build ----------

export function buildsScreen(repo: Repo, c: CharacterRow, msg = "", art?: Part): Part[] {
  const b = repo.progress.builds;
  const slots = b.slotsAt(c.level);
  const lines = [0, 1].map((i) => {
    const s = c.builds.slots[i];
    const lock = i >= slots ? ` ${e("area-trancada")} nível ${BUILD_SLOT2_LEVEL}` : "";
    const lins = s ? s.lineages.map((l) => getLineage(l)?.name ?? l).join(" / ") : "vazio";
    return `**Build ${i + 1}**${c.builds.active === i ? " · **em uso**" : ""}${lock}\n-# ${lins}${s ? ` · salva ${date(s.savedAt)}` : ""}`;
  });
  const other = c.builds.active === 0 ? 1 : 0;
  const prob = b.swapProblem(c, other);
  const parts: Part[] = [
    ...(art ? [art, text("Guarde uma segunda configuração (linhagens, atributos, árvore e montagem) e troque quando quiser.\n-# Bloqueada em evento competitivo e durante partidas · pontos treinados ficam sempre.")] : [section(`## ${e("chuteira")} Builds\nGuarde uma segunda configuração (linhagens, atributos distribuídos, árvore e montagem) e troque quando quiser.\n-# 1 troca por dia · bloqueada em evento competitivo e durante partidas · sem desconto de redistribuição · pontos treinados ficam sempre.`, emojiUrl("chuteira")), sep(), text(lines.join("\n"))]),
    row(
      btn(id("build", c.discordId, "salvar", c.builds.active), `Salvar na Build ${c.builds.active + 1}`, { style: ButtonStyle.Primary }),
      btn(id("build", c.discordId, "salvar", other), `Salvar na Build ${other + 1}`, { disabled: slots < 2 }),
      btn(id("build", c.discordId, "trocar", other), `Usar a Build ${other + 1}`, { style: ButtonStyle.Success, disabled: !!prob }),
    ),
  ];
  if (prob && slots >= 2) parts.push(text(`-# ${prob}`));
  if (msg) parts.push(text(`-# ${msg}`));
  return parts;
}

// ---------- staff ----------

const ledgerLine = (h: LedgerRow) =>
  `\`${new Date(h.createdAt).toISOString().slice(5, 16).replace("T", " ")}\` ${h.delta >= 0 ? "+" : ""}${h.delta}${h.raw !== h.delta ? ` (de ${h.raw})` : ""} ${h.kind === "mastery" ? `maestria ${getLineage(h.lineage ?? "")?.name ?? h.lineage}` : "XP"} · ${h.source} · ${h.reason}`;

export function adminXpScreen(repo: Repo, c: CharacterRow, kind?: "char" | "mastery"): Part[] {
  const s = repo.progress.snapshot(c.discordId)!;
  const hist = repo.progress.xp.history(c.discordId, { kind, limit: 15 });
  const totals = repo.progress.xp.totalsBySource(c.discordId, Date.now() - 7 * 86_400_000);
  return [
    text(`## ${e("xp")} ${c.name} · XP\nNível **${s.level}** · ${num(s.xp.into)}/${num(s.xp.need)} · total **${num(s.xp.total)}**${s.prestige.xp ? ` · prestígio ${s.prestige.level} (${num(s.prestige.xp)})` : ""}\nRP hoje: ${s.rpGoal.xp}/${s.rpGoal.goal} (${s.rpGoal.messages} mensagens)${s.rpGoal.completed ? " · meta concluída" : ""}`),
    sep(),
    text(`**Últimos 7 dias por fonte:** ${totals.map((t) => `${t.source} ${num(t.xp)} (${t.count})`).join(" · ") || "nada"}`),
    text(`**xp_ledger** ${kind ? `(${kind === "char" ? "personagem" : "maestria"})` : ""}\n${hist.map(ledgerLine).join("\n") || "vazio"}`.slice(0, 3900)),
  ];
}

export function adminMissionsScreen(repo: Repo, c: CharacterRow): Part[] {
  const v = repo.progress.missions.view(c.discordId);
  const line = (r: MissionRow) => `\`${r.missionId}\` ${r.progress}/${r.goal}${r.completedAt ? " ✔" : ""}${r.rewardedAt ? " pago" : ""}`;
  return [
    text(`## ${e("missao")} ${c.name} · Missões`),
    text(`**Diárias** (${v.daily.key})\n${[...v.daily.missions, v.daily.bonus].map(line).join("\n")}`),
    text(`**Semanais** (${v.weekly.key})\n${[...v.weekly.missions, v.weekly.bonus].map(line).join("\n")}`),
    text(`-# Ajuste: /admin missao usuario:… missao:<id> acao:ajustar progresso:N · Reinício: acao:reiniciar`),
  ];
}

export function adminMasteryScreen(repo: Repo, c: CharacterRow): Part[] {
  const list = repo.progress.mastery.list(c.discordId, c.lineages).sort((a, b) => b.xp - a.xp);
  const today = repo.progress.mastery.today(c.discordId);
  return [
    text(`## ${e("raridade-lendaria")} ${c.name} · Maestria\nHoje: ${today.activities} atividade(s) · ${today.drills} treino(s) · ${today.xp}/1500 XP (${today.drillXp}/400 de treino)`),
    text(
      list
        .map((m) => {
          const l = getLineage(m.lineage);
          const rw = m.rewards.map((r) => MASTERY_REWARDS.find((x) => x.id === r)?.name ?? r).join(", ");
          return `${l ? e(`raridade-${l.rarity}`) : ""} **${l?.name ?? m.lineage}**${c.lineages[0] === m.lineage ? " · principal" : c.lineages.includes(m.lineage) ? " · equipada" : ""} — nível **${m.level}** · ${num(m.xp)} XP${rw ? `\n-# ${rw}` : ""}`;
        })
        .join("\n") || "Sem maestria ainda.",
    ),
  ];
}

export function adminTrainingScreen(repo: Repo, c: CharacterRow): Part[] {
  const v = repo.progress.training.view(c.discordId)!;
  const cyc = v.cycle;
  const trained = (Object.keys(c.trained) as AttrKey[]).filter((k) => c.trained[k]).map((k) => `${ATTR_LABEL[k]} +${c.trained[k]}`).join(" · ");
  return [
    text(`## ${e("treino")} ${c.name} · Treinamento\nPontos treinados: **${v.trainedTotal}/${v.limit}**${trained ? ` (${trained})` : ""}`),
    text(
      cyc
        ? `Ciclo #${cyc.id} · **${ATTR_LABEL[cyc.attr]}** · ${cyc.status} · ${v.sessionDays.length}/${TRAINING_CYCLE.sessions} sessões (${v.sessionDays.join(", ") || "—"}) · começou ${date(cyc.startedAt)}${v.pendingReason ? `\n-# Pendente: ${v.pendingReason}` : ""}`
        : "Sem ciclo ativo.",
    ),
    text(`-# Histórico: ${v.history.map((h) => `#${h.id} ${ATTR_LABEL[h.attr]} ${h.status} (${h.endReason ?? ""})`).join(" · ") || "—"}`),
  ];
}

// ---------- avisos (DM) ----------

/** Marcos de maestria liberados, um por linha, com os materiais que já caíram na mochila. */
function masteryRewardsTxt(ids: string[] = []): string {
  const linhas = ids.map((r) => {
    const def = MASTERY_REWARDS.find((x) => x.id === r);
    return def ? `**${def.name}**: ${mats(def.materials)}` : `**${r}**`;
  });
  return linhas.length ? `${linhas.join("\n")}\n-# Os materiais já estão na sua mochila, não precisa abrir nada.` : "";
}

export function notificationCard(kind: string, data: Record<string, any>): Part[] | null {
  if (kind === "missao") {
    const def = getMission(String(data.id));
    return [section(`## ${e(def?.icon ?? "missao")} Missão concluída: ${data.name}\n${data.desc}\n${data.xp ? `${e("xp")} +${data.xp} XP` : ""}${data.coins ? ` · ${e("moeda-jogo")} +${num(data.coins)}` : ""}`, emojiUrl("missao"))];
  }
  if (kind === "nivel") return [section(`## ${e("xp")} Nível ${data.level}!\nVocê subiu do nível ${data.from} para o **${data.level}**. Veja os pontos novos em **/atributos**.`, emojiUrl("xp"))];
  if (kind === "maestria") {
    const l = getLineage(String(data.lineage));
    const rw = masteryRewardsTxt(data.rewards);
    return [section(`## ${l ? e(`raridade-${l.rarity}`) : ""} Maestria ${l?.name ?? data.lineage} ${data.level}\nSua linhagem subiu de maestria.${rw ? `\n${rw}` : ""}`, l ? emojiUrl(`raridade-${l.rarity}`) : null)];
  }
  if (kind === "treino") return [section(`## ${e("treino")} Treinamento concluído\n+1 ponto treinado em **${ATTR_LABEL[data.attr as AttrKey]}** (agora +${data.trained}). Um novo ciclo começou com o mesmo foco.`, emojiUrl("treino"))];
  return null;
}

/** Faixa de cada aviso (null: aviso sem tela). */
function notificationBand(kind: string, data: Record<string, any>): Faixa | null {
  if (kind === "missao") {
    const premios = [...(data.xp ? [{ icone: "xp", texto: `+${num(data.xp)} XP` }] : []), ...(data.coins ? [{ icone: "moeda-jogo", texto: `+${num(data.coins)} moedas` }] : [])];
    return { icone: getMission(String(data.id))?.icon ?? "missao", rotulo: "Missão concluída", titulo: String(data.name), resumo: String(data.desc ?? ""), cor: COR.ok, cenario: "bg-missoes", premios };
  }
  if (kind === "nivel") return { icone: "xp", rotulo: `Nível ${data.from} concluído`, titulo: "Subiu de nível", resumo: "Tem ponto novo esperando em /atributos.", numero: data.level, cenario: "bg-estadio" };
  if (kind === "maestria") {
    const l = getLineage(String(data.lineage));
    return { icone: `raridade-${l?.rarity ?? "comum"}`, rotulo: "Maestria de linhagem", titulo: l?.name ?? String(data.lineage), resumo: "Sua linhagem subiu de maestria.", numero: data.level, cor: RAR[l?.rarity ?? "comum"], cenario: "bg-linhagens" };
  }
  if (kind === "treino") return { icone: ATTR_ICON[data.attr as AttrKey], rotulo: "Treinamento concluído", titulo: ATTR_LABEL[data.attr as AttrKey], resumo: "Um novo ciclo começou com o mesmo foco.", numero: `+${data.trained}`, cor: COR.neon, cenario: "bg-treino" };
  return null;
}

/** Aviso por DM: faixa com o resultado e, embaixo, só o que a faixa não diz. */
export async function notificationScene(kind: string, data: Record<string, any>): Promise<Cena | null> {
  const texto = notificationCard(kind, data);
  const faixa = notificationBand(kind, data);
  if (!texto || !faixa) return texto ? { parts: texto, files: [] } : null;
  const rw = kind === "maestria" ? masteryRewardsTxt(data.rewards) : "";
  const nota = kind === "nivel" ? "Use **/atributos** para distribuir os pontos." : rw;
  return comArte("aviso", `${faixa.rotulo}: ${faixa.titulo}`, () => faixaArt(faixa), (art) => (art ? [art, ...(nota ? [text(nota)] : [])] : texto));
}
