// Telas dos eventos (Jogos Regionais): anúncio com inscrição, confirmações, minha inscrição, escalação do
// capitão, grupos e agenda, tabela, resultado de partida, chamada da rodada, campeão e convite da próxima etapa.

import {
  AWARDS,
  EVENT_RULES,
  LINEUP_LABEL,
  LINEUP_ORDER,
  LINEUP_TAG,
  OFFICIAL_MATCH_COINS,
  PLACEMENT_LABEL,
  PLACEMENT_REWARD,
  REGIONAL_TEAMS,
  STAGE_LABEL,
  TIEBREAKERS,
  getRegionalTeam,
  performanceScore,
  type EventReward,
} from "@ego/content";
import type { EntryRow, EventMatch, EventRow, Lineup, PayoutLine, Repo, TeamView } from "@ego/db";
import { ButtonStyle, bar, btn, e, gallery, num, row, section, select, sep, emojiUrl, text, type Part } from "./ui";

export const EVENT_COLOR = 0xf5c542;
export const LIVE_COLOR = 0x3b6cff;
export const INVITE_COLOR = 0x22d3ee;

export const BANNER = {
  regionais: "evento-regionais.png",
  tabela: "evento-tabela.png",
  campeao: "evento-campeao.png",
  bluelock: "evento-bluelock.png",
} as const;

// ---------- utilidades ----------

const sec = (ms: number) => Math.floor(ms / 1000);
/** Horário que o Discord mostra no fuso de cada um. */
export const ts = (ms: number, style: "F" | "f" | "t" | "R" | "d" = "f") => `<t:${sec(ms)}:${style}>`;
export const teamName = (id: string) => getRegionalTeam(id)?.name ?? id;
const tag = (id: string) => getRegionalTeam(id)?.tag ?? id.slice(0, 3).toUpperCase();
const mention = (id: string) => (/^\d+$/.test(id) ? `<@${id}>` : id);

function rewardText(r: EventReward): string {
  return [r.coins ? `${e("moeda-jogo")} ${num(r.coins)} moedas` : "", r.xp ? `${e("xp")} ${num(r.xp)} XP` : "", r.shards ? `${e("moeda-premium")} ${r.shards} Ego Shards` : "", r.item ? `item ${r.item === "lendaria" ? "Lendário" : r.item === "epica" ? "Épico" : "Raro"}` : ""]
    .filter(Boolean)
    .join(" · ");
}

function score(m: EventMatch): string {
  if (m.status !== "encerrada") return "×";
  const pens = m.pensHome != null ? ` (${m.pensHome}×${m.pensAway} pên.)` : "";
  return `**${m.scoreHome}** × **${m.scoreAway}**${pens}`;
}

function matchLine(m: EventMatch, highlight?: string): string {
  const live = m.status === "jogando" ? ` · ${e("apito")} **ao vivo**` : "";
  const when = m.status === "agendada" ? ` · ${ts(m.scheduledAt, "t")} (${ts(m.scheduledAt, "R")})` : "";
  const name = (id: string) => (id === highlight ? `__${teamName(id)}__` : teamName(id));
  const sim = m.status === "encerrada" && m.simulated ? " · *simulada*" : "";
  return `${name(m.home)} ${score(m)} ${name(m.away)}${live}${when}${sim}`;
}

// ---------- anúncio (inscrições) ----------

function teamRow(t: TeamView): string {
  const n = t.members.length;
  const state = t.full ? ` · ${e("area-trancada")} cheia` : t.locked ? ` · ${e("area-trancada")} travada` : "";
  const cap = t.captain ? ` · ${e("chefe")} ${t.captain.name}` : n === 0 ? " · *vaga de capitão*" : "";
  return `**${t.team.name}** \`${t.team.tag}\` ${bar(n, EVENT_RULES.teamMax, EVENT_RULES.teamMax)} ${n}/${EVENT_RULES.teamMax}${cap}${state}`;
}

/** Mensagem pública do evento: muda sozinha a cada inscrição e quando as inscrições fecham. */
export function announceScreen(repo: Repo, ev: EventRow): Part[] {
  const teams = repo.events.teams(ev.id);
  const total = teams.reduce((n, t) => n + t.members.length, 0);
  const open = ev.status === "inscricoes";
  const head = open
    ? `-# Inscrições abertas · fecham ${ts(ev.closesAt, "R")} (${ts(ev.closesAt, "f")})`
    : ev.status === "cancelado"
      ? `-# Evento cancelado pela staff`
      : `-# Inscrições encerradas ${ts(ev.closesAt, "R")} · grupos sorteados abaixo`;
  const parts: Part[] = [
    gallery(`attachment://${BANNER.regionais}`),
    text(
      `${head}\nOito escolas, uma taça. Escolha sua equipe e entre em campo no **5 na linha + goleiro** oficial.\n**${total}** inscritos · **${teams.filter((t) => t.members.length).length}**/8 escolas com gente`,
    ),
    sep(),
    text(`**${e("trofeu-regional")} Escolas**\n${teams.map(teamRow).join("\n")}`),
    sep(),
    text(
      `**${e("calendario-evento")} Como funciona**\n` +
        `${e("check-in")} Ficha aprovada · uma inscrição por evento · até **${EVENT_RULES.teamMax}** por escola\n` +
        `${e("chefe")} O primeiro a entrar vira **capitão** e monta a escalação\n` +
        `${e("bola")} Vaga sobrando? Um bot completa o time — ninguém fica sem jogo\n` +
        `${e("apito")} Partidas de **20 min** (2 × 10, intervalo de 2) pela Activity, aba **Eventos**\n` +
        `-# Grupos de 4 → semifinais → final. Todo inscrito avança para a próxima etapa; a colocação muda as recompensas.`,
    ),
  ];
  if (open) {
    parts.push(
      row(
        select(
          "ev|-|pick",
          "Escolher minha escola",
          teams.map((t) => ({
            label: `${t.team.name} · ${t.members.length}/${EVENT_RULES.teamMax}${t.full ? " · cheia" : t.locked ? " · travada" : ""}`,
            value: t.team.id,
            description: t.captain ? `Capitão: ${t.captain.name} · ${t.team.motto}` : `Vazia: quem entrar vira capitão · ${t.team.motto}`,
            icon: t.full || t.locked ? "area-trancada" : "trofeu-regional",
          })),
        ),
      ),
      row(btn("ev|-|minha", "Minha inscrição", { style: ButtonStyle.Primary, icon: "check-in" }), btn("ev|-|regras", "Regras e prêmios", { icon: "missao" })),
    );
  } else if (ev.status !== "cancelado") {
    parts.push(row(btn("ev|-|minha", "Minha partida", { style: ButtonStyle.Primary, icon: "apito" }), btn("ev|-|tabela", "Tabela", { icon: "ranking" }), btn("ev|-|agenda", "Agenda", { icon: "calendario-evento" })));
  }
  return parts;
}

export function rulesScreen(): Part[] {
  const place = (Object.keys(PLACEMENT_REWARD) as (keyof typeof PLACEMENT_REWARD)[]).map((p) => `**${PLACEMENT_LABEL[p]}** · ${rewardText(PLACEMENT_REWARD[p])}`).join("\n");
  const awards = (Object.keys(AWARDS) as (keyof typeof AWARDS)[])
    .filter((a) => a !== "campeao")
    .map((a) => `${e(AWARDS[a].icon)} **${AWARDS[a].name}** · ${AWARDS[a].desc} · ${rewardText(AWARDS[a].reward)}`)
    .join("\n");
  return [
    text(`## ${e("missao")} Regras dos Jogos Regionais\n-# Tudo que vale do sorteio dos grupos até a taça`),
    sep(),
    text(
      `**${e("calendario-evento")} Formato**\nDois grupos de 4 sorteados pelo bot · todos contra todos (3 rodadas) · os 2 melhores de cada grupo vão às semifinais (1º A × 2º B, 1º B × 2º A) · final entre os vencedores.\n-# Empate no mata-mata vai para os pênaltis.`,
    ),
    text(`**${e("ranking")} Desempate nos grupos**\n${TIEBREAKERS.map((t, i) => `\`${i + 1}\` ${t}`).join(" · ")}`),
    sep(),
    text(
      `**${e("apito")} Na partida**\nA sala abre **${EVENT_RULES.roomOpensMs / 60_000} min** antes do apito na Activity → **Eventos**. Faltou alguém? A IA joga com a ficha dele.\nPerdeu **${EVENT_RULES.afkTurns}** vezes seguidas o tempo do turno? A IA assume até você voltar (um clique).\nNinguém apareceu até **${EVENT_RULES.noShowGraceMs / 60_000} min** depois do horário: a partida é simulada com as fichas.`,
    ),
    sep(),
    text(`**${e("trofeu-regional")} Recompensas por colocação**\n${place}\n-# Cada partida oficial jogada ainda rende ${e("moeda-jogo")} ${OFFICIAL_MATCH_COINS.win}/${OFFICIAL_MATCH_COINS.draw}/${OFFICIAL_MATCH_COINS.loss} (vitória/empate/derrota) e maestria.`),
    text(`**${e("despertar")} Prêmios individuais**\n${awards}`),
  ];
}

/** Pedido de confirmação antes de entrar (ou trocar de escola). */
export function joinConfirm(uid: string, t: TeamView, current: EntryRow | null, wasCaptain: boolean): Part[] {
  const members = t.members.length ? t.members.map((m, i) => `${i === 0 ? e("chefe") : "·"} ${m.name}${m.position === "goleiro" ? " · goleiro" : ""}`).join("\n") : "-# Ninguém ainda.";
  const role = t.members.length === 0 ? `Você vai ser o **capitão** da ${t.team.name}: monta a escalação antes das partidas.` : `O capitão é **${t.captain!.name}**.`;
  const swap = current ? `\n${e("area-trancada")} Você sai da **${teamName(current.team)}**${wasCaptain ? " e perde a capitania" : ""}.` : "";
  return [
    section(`## ${e("trofeu-regional")} Entrar na ${t.team.name}?\n-# ${t.team.motto}\n${role}${swap}`, emojiUrl("trofeu-regional")),
    sep(),
    text(`**${e("check-in")} Elenco atual** · ${t.members.length}/${EVENT_RULES.teamMax}\n${members}`),
    row(btn(`ev|${uid}|ok|${t.team.id}`, current ? "Confirmar troca" : "Confirmar inscrição", { style: ButtonStyle.Success, icon: "check-in" }), btn(`ev|${uid}|x`, "Cancelar")),
  ];
}
export function noticeCard(title: string, body: string, icon = "check-in"): Part[] {
  return [text(`## ${e(icon)} ${title}\n${body}`)];
}

// ---------- minha inscrição / minha partida ----------

function lineupText(lineup: Lineup, members: EntryRow[]): string {
  const name = (id: string | null) => (id ? members.find((m) => m.discordId === id)?.name ?? "?" : "*bot*");
  const bench = members.filter((m) => !Object.values(lineup).includes(m.discordId));
  return (
    LINEUP_ORDER.map((s) => `\`${LINEUP_TAG[s].padEnd(3)}\` ${name(lineup[s] ?? null)}`).join("\n") +
    (bench.length ? `\n-# Reserva: ${bench.map((b) => b.name).join(", ")}` : "")
  );
}

export function myEntryScreen(repo: Repo, ev: EventRow, uid: string, msg = ""): { parts: Part[]; color: number } {
  const entry = repo.events.entryOf(ev.id, uid);
  if (!entry) {
    const body =
      ev.status === "inscricoes"
        ? `Você ainda não está inscrito. Escolha uma escola no anúncio do evento.\n-# Inscrições fecham ${ts(ev.closesAt, "R")}.`
        : `Você não se inscreveu nestes Regionais. Dá para assistir às partidas ao vivo na Activity → **Eventos**.\n-# Todo mundo participa da próxima etapa.`;
    return { parts: [text(`## ${e("check-in")} Jogos Regionais\n${body}`)], color: EVENT_COLOR };
  }
  const t = repo.events.teams(ev.id).find((x) => x.team.id === entry.team)!;
  const captain = t.captain?.discordId === uid;
  const parts: Part[] = [text(`## ${e("trofeu-regional")} ${t.team.name} \`${t.team.tag}\`\n-# ${t.team.motto} · ${captain ? `${e("chefe")} você é o capitão` : `capitão ${t.captain?.name ?? "—"}`}${msg ? `\n${msg}` : ""}`)];
  if (ev.status === "inscricoes") {
    parts.push(
      sep(),
      text(`**${e("check-in")} Elenco** · ${t.members.length}/${EVENT_RULES.teamMax}\n${t.members.map((m, i) => `${i === 0 ? e("chefe") : "·"} ${m.name}${m.position === "goleiro" ? " · goleiro" : ""}`).join("\n")}\n-# Vagas restantes viram bots. Inscrições fecham ${ts(ev.closesAt, "R")}.`),
      row(btn(`ev|${uid}|sair`, "Cancelar inscrição", { style: ButtonStyle.Danger })),
    );
    return { parts, color: t.team.color };
  }
  const group = ev.data.groups ? (ev.data.groups.A.includes(entry.team) ? "A" : "B") : null;
  const next = repo.events.nextMatchOf(ev.id, entry.team);
  const mine = repo.events.matches(ev.id).filter((m) => m.home === entry.team || m.away === entry.team);
  const nextTxt = next
    ? `${STAGE_LABEL[next.stage]}${next.stage === "A" || next.stage === "B" ? ` · rodada ${next.round}` : ""}\n**${teamName(next.home)}** × **${teamName(next.away)}**\n${next.status === "jogando" ? `${e("apito")} **Rolando agora** — entre pela Activity → Eventos` : `${e("calendario-evento")} Apito ${ts(next.scheduledAt, "f")} · ${ts(next.scheduledAt, "R")}\n-# A sala abre ${ts(next.scheduledAt - EVENT_RULES.roomOpensMs, "R")}`}`
    : ev.status === "encerrado"
      ? `Campanha encerrada · **${PLACEMENT_LABEL[repo.events.placementsOf(ev.id)[entry.team] ?? "grupos"]}**`
      : "Sem partida marcada agora. Aguarde a próxima fase.";
  parts.push(
    sep(),
    text(`**${e("apito")} Próxima partida**${!next && group ? ` · Grupo ${group}` : ""}\n${nextTxt}`),
    sep(),
    text(`**${e("chefe")} Escalação**\n${lineupText(repo.events.lineupOf(ev.id, entry.team), t.members)}`),
  );
  const done = mine.filter((m) => m.status === "encerrada");
  if (done.length) parts.push(text(`**${e("ranking")} Campanha**\n${done.map((m) => matchLine(m, entry.team)).join("\n")}`));
  const buttons = [btn(`ev|-|jogar`, "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" })];
  if (captain && ev.status !== "encerrado") buttons.push(btn(`ev|${uid}|esc`, "Escalação", { icon: "chefe" }));
  buttons.push(btn(`ev|-|tabela`, "Tabela", { icon: "ranking" }), btn(`ev|-|agenda`, "Agenda", { icon: "calendario-evento" }));
  parts.push(row(...buttons));
  return { parts, color: t.team.color };
}

/** Escalação: um menu por posição (o capitão escolhe; o gol só aceita goleiro). */
export function lineupScreen(repo: Repo, ev: EventRow, uid: string, msg = ""): { parts: Part[]; color: number } | null {
  const entry = repo.events.entryOf(ev.id, uid);
  if (!entry) return null;
  const t = repo.events.teams(ev.id).find((x) => x.team.id === entry.team)!;
  const l = repo.events.lineupOf(ev.id, entry.team);
  const parts: Part[] = [
    text(`## ${e("chefe")} Escalação · ${t.team.name}\n-# Vale para a próxima partida. Quem faltar é jogado pela IA com a própria ficha; vaga vazia vira bot.${msg ? `\n${msg}` : ""}`),
    sep(),
  ];
  for (const s of LINEUP_ORDER) {
    const pool = t.members.filter((m) => (s === "G") === (m.position === "goleiro"));
    const opts = [
      { label: "Bot", value: "-", description: "Um bot ocupa a posição", default: !l[s] },
      ...pool.map((m) => ({ label: m.name, value: m.discordId, description: `Nível ${m.level}${Object.entries(l).find(([k, v]) => v === m.discordId && k !== s) ? ` · hoje em ${LINEUP_LABEL[Object.entries(l).find(([, v]) => v === m.discordId)![0]]}` : ""}`, default: l[s] === m.discordId })),
    ];
    parts.push(row(select(`ev|${uid}|pos|${s}`, `${LINEUP_TAG[s]} · ${LINEUP_LABEL[s]}`, opts)));
  }
  parts.push(row(btn(`ev|${uid}|minha`, "Voltar", { icon: "check-in" })));
  return { parts, color: t.team.color };
}

// ---------- grupos, agenda, tabela ----------

function groupBlock(repo: Repo, ev: EventRow, g: "A" | "B"): string {
  const teams = repo.events.teams(ev.id);
  const ids = ev.data.groups?.[g] ?? [];
  return ids
    .map((id) => {
      const t = teams.find((x) => x.team.id === id)!;
      const people = t.members.length ? t.members.map((m) => m.name).join(", ") : "só bots";
      const bots = EVENT_RULES.teamMax + 1 - t.members.length;
      return `**${t.team.name}** \`${t.team.tag}\` · ${people}${t.members.length ? ` · *+${bots} bot${bots > 1 ? "s" : ""}*` : ""}`;
    })
    .join("\n");
}

function roundsBlock(ms: EventMatch[]): string {
  const times = [...new Set(ms.map((m) => m.scheduledAt))].sort((a, b) => a - b);
  return times
    .map((at, i) => {
      const list = ms.filter((m) => m.scheduledAt === at);
      const label = list[0].stage === "semi" ? "Semifinais" : list[0].stage === "final" ? "Final" : `Rodada ${i + 1}`;
      return `**${label}** · ${ts(at, "f")} · ${ts(at, "R")}\n${list.map((m) => `${m.stage === "A" || m.stage === "B" ? `\`${m.stage}\` ` : ""}${matchLine(m)}`).join("\n")}`;
    })
    .join("\n");
}

/** Publicado quando as inscrições fecham: grupos sorteados e a agenda. */
export function groupsScreen(repo: Repo, ev: EventRow): Part[] {
  const ms = repo.events.matches(ev.id);
  return [
    gallery(`attachment://${BANNER.tabela}`),
    text(`-# Inscrições encerradas · sorteio feito pelo bot · ${repo.events.entries(ev.id).length} inscritos`),
    sep(),
    text(`**${e("trofeu-regional")} Grupo A**\n${groupBlock(repo, ev, "A")}`),
    text(`**${e("trofeu-regional")} Grupo B**\n${groupBlock(repo, ev, "B")}`),
    sep(),
    text(`**${e("calendario-evento")} Agenda da fase de grupos**\n${roundsBlock(ms)}\n-# A sala de cada partida abre ${EVENT_RULES.roomOpensMs / 60_000} min antes, na Activity → Eventos. Capitães: confiram a escalação.`),
    row(btn("ev|-|minha", "Minha partida", { style: ButtonStyle.Primary, icon: "apito" }), btn("ev|-|jogar", "Abrir Activity", { icon: "bola" }), btn("ev|-|tabela", "Tabela", { icon: "ranking" })),
  ];
}

export function scheduleScreen(repo: Repo, ev: EventRow): Part[] {
  const ms = repo.events.matches(ev.id);
  if (!ms.length) return [text(`## ${e("calendario-evento")} Agenda\nA agenda sai quando as inscrições fecharem (${ts(ev.closesAt, "R")}).`)];
  return [text(`## ${e("calendario-evento")} Agenda · Jogos Regionais\n-# Horários no seu fuso`), sep(), text(roundsBlock(ms).slice(0, 3800))];
}

function tableBlock(repo: Repo, ev: EventRow, g: "A" | "B"): string {
  const rows = repo.events.standings(ev.id, g);
  const head = "`#  Escola     J  V  E  D  SG  P`";
  const body = rows
    .map((r, i) => {
      const n = teamName(r.team).slice(0, 10).padEnd(10);
      const gd = (r.gd > 0 ? `+${r.gd}` : String(r.gd)).padStart(3);
      return `\`${i + 1}  ${n} ${r.played}  ${r.won}  ${r.drawn}  ${r.lost} ${gd} ${String(r.pts).padStart(2)}\`${i < 2 ? ` ${e("escada")}` : ""}`;
    })
    .join("\n");
  return `${head}\n${body}`;
}

export function tableScreen(repo: Repo, ev: EventRow): Part[] {
  if (!ev.data.groups) return [text(`## ${e("ranking")} Tabela\nOs grupos são sorteados quando as inscrições fecharem (${ts(ev.closesAt, "R")}).`)];
  const ko = repo.events.matches(ev.id).filter((m) => m.stage === "semi" || m.stage === "final");
  const parts: Part[] = [
    text(`## ${e("ranking")} Tabela · Jogos Regionais\n-# Os 2 primeiros de cada grupo ${e("escada")} vão às semifinais`),
    sep(),
    text(`**Grupo A**\n${tableBlock(repo, ev, "A")}`),
    text(`**Grupo B**\n${tableBlock(repo, ev, "B")}`),
  ];
  if (ko.length) parts.push(sep(), text(`**${e("trofeu-regional")} Mata-mata**\n${ko.map((m) => `\`${m.stage === "final" ? "FINAL" : "SEMI "}\` ${matchLine(m)}`).join("\n")}`));
  parts.push(text(`-# Desempate: ${TIEBREAKERS.join(" › ")}`));
  return parts;
}

// ---------- partida ----------

/** Resultado publicado no canal do evento. */
export function resultScreen(m: EventMatch): Part[] {
  const stage = `${STAGE_LABEL[m.stage]}${m.stage === "A" || m.stage === "B" ? ` · rodada ${m.round}` : ""}`;
  const scorers = (team: string) =>
    m.lines
      .filter((l) => l.team === team && l.stats.goals > 0)
      .map((l) => `${l.name}${l.stats.goals > 1 ? ` ×${l.stats.goals}` : ""}`)
      .join(", ") || "—";
  const best = [...m.lines].sort((a, b) => performanceScore(b.stats) - performanceScore(a.stats))[0];
  const winner = m.winner ? teamName(m.winner) : null;
  const pens = m.pensHome != null ? `\n-# Pênaltis: ${teamName(m.home)} ${m.pensHome} × ${m.pensAway} ${teamName(m.away)}` : "";
  return [
    text(`## ${e("apito")} ${tag(m.home)} ${m.scoreHome} × ${m.scoreAway} ${tag(m.away)}\n-# ${stage} · ${m.simulated ? "simulada com as fichas (ninguém em campo)" : "jogada ao vivo"}`),
    text(`**${teamName(m.home)}** ${score(m)} **${teamName(m.away)}**${pens}\n${winner ? `${e("trofeu-regional")} Vitória da **${winner}**` : "Empate"}`),
    sep(),
    text(`**${e("bola")} Gols**\n${teamName(m.home)}: ${scorers(m.home)}\n${teamName(m.away)}: ${scorers(m.away)}${best && performanceScore(best.stats) > 0 ? `\n${e("despertar")} Melhor em campo: **${best.name}** (${teamName(best.team)})` : ""}`),
  ];
}

/** Chamada da rodada: sala aberta, quem joga e o botão da Activity. */
export function roundCallScreen(repo: Repo, ev: EventRow, ms: EventMatch[]): { parts: Part[]; mentions: string[] } {
  const ids = new Set<string>();
  const lines = ms.map((m) => {
    for (const t of [m.home, m.away]) for (const p of repo.events.entries(ev.id).filter((x) => x.team === t)) ids.add(p.discordId);
    return `${m.stage === "A" || m.stage === "B" ? `\`${m.stage}\` ` : ""}**${teamName(m.home)}** × **${teamName(m.away)}**`;
  });
  const label = ms[0].stage === "semi" ? "Semifinais" : ms[0].stage === "final" ? "FINAL" : `Rodada ${ms[0].round}`;
  const who = [...ids].map(mention).join(" ");
  return {
    parts: [
      section(`## ${e("apito")} ${label}: sala aberta!\n-# Apito ${ts(ms[0].scheduledAt, "R")} · ${ts(ms[0].scheduledAt, "t")}\n${lines.join("\n")}`, emojiUrl("apito")),
      text(`${who || "-# Só bots nesta rodada: o bot simula no horário."}\n-# Entre pela Activity → aba **Eventos** → *Entrar na partida*. Ausentes são jogados pela IA com a própria ficha.`),
      row(btn("ev|-|jogar", "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" }), btn("ev|-|minha", "Minha partida", { icon: "apito" })),
    ],
    mentions: [...ids].filter((x) => /^\d+$/.test(x)),
  };
}

/** Semifinais ou final definidas. */
export function phaseScreen(repo: Repo, ev: EventRow, step: "semis" | "final"): Part[] {
  const ms = repo.events.matches(ev.id).filter((m) => m.stage === (step === "semis" ? "semi" : "final"));
  const title = step === "semis" ? "Semifinais definidas" : "Temos uma FINAL";
  const sub = step === "semis" ? "1º do A × 2º do B · 1º do B × 2º do A · empate vai aos pênaltis" : "Quem vencer leva a taça dos Regionais";
  return [
    section(`## ${e("trofeu-regional")} ${title}\n-# ${sub}`, emojiUrl("trofeu-regional")),
    sep(),
    text(ms.map((m) => `**${teamName(m.home)}** × **${teamName(m.away)}**\n${e("calendario-evento")} ${ts(m.scheduledAt, "f")} · ${ts(m.scheduledAt, "R")}`).join("\n")),
    row(btn("ev|-|tabela", "Tabela", { icon: "ranking" }), btn("ev|-|jogar", "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" })),
  ];
}

/** Encerramento: campeão, prêmios individuais e o que cada colocação recebeu. */
export function championScreen(repo: Repo, ev: EventRow, payout: PayoutLine[]): Part[] {
  const champ = ev.data.champion ? getRegionalTeam(ev.data.champion) : null;
  const final = repo.events.matches(ev.id).find((m) => m.stage === "final");
  const teams = repo.events.teams(ev.id);
  const roster = (id: string) => teams.find((t) => t.team.id === id)?.members.map((m) => m.name).join(", ") || "time de bots";
  const awards = repo.events.computeAwards(ev.id);
  const nameOf = (id: string) => repo.getCharacter(id)?.name ?? "Jogador";
  const place = (["campeao", "vice", "semi", "grupos"] as const).map((p) => `**${PLACEMENT_LABEL[p]}** · ${rewardText(PLACEMENT_REWARD[p])} · ${payout.filter((l) => l.placement === p).length} jogador(es)`).join("\n");
  return [
    gallery(`attachment://${BANNER.campeao}`),
    text(
      `## ${e("trofeu-regional")} ${champ?.name ?? "—"} é campeã dos Regionais!\n-# ${champ?.motto ?? ""}\n${final ? `Final: ${matchLine(final)}` : ""}\n${e("chefe")} ${roster(ev.data.champion ?? "")}\n-# Vice: **${teamName(ev.data.vice ?? "")}**`,
    ),
    sep(),
    text(
      `**${e("despertar")} Prêmios individuais**\n${
        awards.map((a) => `${e(AWARDS[a.award].icon)} **${AWARDS[a.award].name}** · ${nameOf(a.discordId)} (${teamName(a.team)}) · ${awardValue(a.award, a.value)}`).join("\n") || "-# Sem estatísticas suficientes."
      }`,
    ),
    sep(),
    text(`**${e("bau")} Recompensas entregues**\n${place}\n-# Títulos ficam no /perfil para sempre. Ninguém foi eliminado da progressão: o convite da próxima etapa sai em breve.`),
  ];
}

const awardValue = (a: string, v: number) =>
  a === "artilheiro" ? `${v} gol${v === 1 ? "" : "s"}` : a === "garcom" ? `${v} assistência${v === 1 ? "" : "s"}` : a === "muralha" ? `nota defensiva ${v}` : `nota ${v}`;

/** Convite da próxima etapa (Blue Lock: mecânica em desenvolvimento, por enquanto pré-inscrição). */
export function inviteScreen(repo: Repo): Part[] {
  const n = repo.events.interestCount("bluelock");
  return [
    gallery(`attachment://${BANNER.bluelock}`),
    text(
      `## ${e("trofeu-bluelock")} Convite: Blue Lock\n-# Etapa 2 da progressão · Jogos Regionais → **Blue Lock** → Sub-20 → Neo Egoist League\n` +
        `Os olheiros viram os Regionais. Agora vem o projeto que vai fabricar o maior atacante do país: seleção, desafios, eliminações e minigames além das partidas.\n` +
        `${e("check-in")} Vale para **todo mundo** — campeão, eliminado ou quem chegou agora.`,
    ),
    sep(),
    text(`**${e("calendario-evento")} Pré-inscrição**\n**${n}** jogador(es) já confirmaram interesse.\n-# As regras e as datas saem num anúncio próprio. Enquanto isso: treinos, missões e maestria continuam valendo.`),
    row(btn("ev|-|interesse", "Quero participar", { style: ButtonStyle.Success, icon: "trofeu-bluelock" })),
  ];
}

// ---------- staff ----------

export function adminStatusScreen(repo: Repo, ev: EventRow | null): Part[] {
  if (!ev) return [text(`## ${e("calendario-evento")} Eventos\nNenhum evento em andamento.\n-# Crie com **/eventoadm criar**.`)];
  const ms = repo.events.matches(ev.id);
  const by = (s: string) => ms.filter((m) => m.status === s).length;
  const pending = ms.filter((m) => m.status === "agendada").sort((a, b) => a.scheduledAt - b.scheduledAt)[0];
  const next =
    ev.status === "inscricoes"
      ? `Fechar inscrições ${ts(ev.closesAt, "R")}`
      : pending
        ? `Rodada ${ts(pending.scheduledAt, "R")} (${STAGE_LABEL[pending.stage]})`
        : ev.status === "encerrado"
          ? ev.data.posted?.convite
            ? "Convite publicado"
            : `Convite ${ts(ev.data.nextAt ?? Date.now(), "R")}`
          : "Fase seguinte assim que as partidas acabarem";
  return [
    text(`## ${e("calendario-evento")} Jogos Regionais #${ev.id} · staff\n-# Status **${ev.status}** · canal ${ev.channelId ? `<#${ev.channelId}>` : "—"}`),
    sep(),
    text(
      `**Inscritos:** ${repo.events.entries(ev.id).length} · **Partidas:** ${by("encerrada")}/${ms.length} encerradas · ${by("jogando")} ao vivo · ${by("agendada")} agendadas\n**Próximo passo:** ${next}\n**Config:** 1ª rodada +${ev.cfg.firstMatchMin} min · intervalo ${ev.cfg.roundGapMin} min · trava ${ev.cfg.maxDiff || "desligada"}`,
    ),
    text(`-# **/eventoadm avancar** força o próximo passo agora · **simular** joga as partidas pendentes com as fichas · **cancelar** encerra sem prêmios.`),
  ];
}

export const allTeamsForCheck = REGIONAL_TEAMS;
