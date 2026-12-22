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
  SPOT_PRESETS,
  STAGE_LABEL,
  TIEBREAKERS,
  getRegionalTeam,
  inSpotArea,
  sameSpots,
  type EventReward,
} from "@ego/content";
import { botRefId, getLineage, getSchoolBot, isBotRef, schoolBots, SLOT_TAG } from "@ego/content";
import { atHourOn, dayKey } from "@ego/db";
import type { EntryRow, EventMatch, EventRow, Lineup, PayoutLine, PlannedMatch, PlayerLine, Repo, TeamView } from "@ego/db";
import type { ArtMatch } from "./event-art";
import { CARGO_ESCOLA } from "./cargos";
import { ButtonStyle, bar, btn, e, gallery, num, row, section, select, sep, emojiUrl, text, type Part } from "./ui";

/** Arte gerada na hora (o bot desenha e anexa com este nome). */
export interface ArtSpec {
  file: string;
  title: string;
  subtitle: string;
  matches: ArtMatch[];
  accent?: string;
  /** Rodada com janela: duração (a arte mostra "15h–20h"). */
  janelaMs?: number;
}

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
/** Horário da rodada: "23 de dezembro 15:00 até 20:00" com janela, só o horário sem ela. */
const quando = (repo: Repo, ev: EventRow, at: number) => {
  const w = repo.events.windowMs(ev);
  return `${ts(at, "f")}${w ? ` até ${ts(at + w, "t")}` : ""}`;
};
export const teamName = (id: string) => getRegionalTeam(id)?.name ?? id;
const tag = (id: string) => getRegionalTeam(id)?.tag ?? id.slice(0, 3).toUpperCase();
const mention = (id: string) => (/^\d+$/.test(id) ? `<@${id}>` : id);
/** Brasão da escola (emoji do app). */
export const crestE = (id: string | null | undefined) => (id ? e(`escola-${id}`) : "") || e("trofeu-regional");
const vsE = () => e("confronto-vs") || "**×**";
/** "🛡 **Akudo**". */
const teamMd = (id: string) => `${crestE(id)} **${teamName(id)}**`;
const ordinal = (n: number) => `${n}ª`;
const stageTag = (m: { stage: string }) => (m.stage === "A" || m.stage === "B" ? `Grupo ${m.stage}` : m.stage === "semi" ? "Semifinal" : "Final");

/** Uma linha do cronograma: ⚽ 20:00 — 🛡 Akudo VS 🛡 Aomori · Grupo A. */
function cronoLine(o: { home: string | null; away: string | null; homeLabel?: string; awayLabel?: string; at: number; tag?: string; m?: EventMatch | null }): string {
  const side = (id: string | null, label?: string) => (id ? teamMd(id) : `${e("calendario-evento")} *${label ?? "a definir"}*`);
  const m = o.m;
  const mid = m?.status === "encerrada" ? `**${m.scoreHome} × ${m.scoreAway}**${m.pensHome != null ? ` *(${m.pensHome}×${m.pensAway} pên.)*` : ""}` : vsE();
  const live = m?.status === "jogando" ? ` · ${e("apito")} **ao vivo**` : "";
  return `${e("bola")} **${ts(o.at, "t")}** — ${side(o.home, o.homeLabel)} ${mid} ${side(o.away, o.awayLabel)}${o.tag ? ` · \`${o.tag}\`` : ""}${live}`;
}

const artOf = (m: EventMatch, withTag = true): ArtMatch => ({ home: m.home, away: m.away, at: m.scheduledAt, tag: withTag ? stageTag(m) : undefined, score: m.status === "encerrada" ? [m.scoreHome ?? 0, m.scoreAway ?? 0] : null, live: m.status === "jogando" });
const artOfPlanned = (k: PlannedMatch, i: number): ArtMatch => ({
  home: k.home.team,
  away: k.away.team,
  homeLabel: k.home.label,
  awayLabel: k.away.label,
  at: k.at,
  tag: k.stage === "final" ? "Final" : `Semifinal ${i + 1}`,
  score: k.real?.status === "encerrada" ? [k.real.scoreHome ?? 0, k.real.scoreAway ?? 0] : null,
});

/** Nome de quem ocupa o lugar: inscrito ou "Hiroki (BOT)". */
function ownerText(repo: Repo, v: string | null): string {
  if (!v) return "*bot*";
  if (isBotRef(v)) {
    const b = getSchoolBot(botRefId(v));
    return b ? `${b.name} *· bot ${SLOT_TAG[b.slot]}*` : "*bot*";
  }
  return repo.getCharacter(v)?.name ?? "?";
}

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
  const when = m.status === "agendada" ? ` · ${ts(m.scheduledAt, "f")} (${ts(m.scheduledAt, "R")})` : "";
  const name = (id: string) => (id === highlight ? `__${teamName(id)}__` : teamName(id));
  const sim = m.status === "encerrada" && m.simulated ? " · *simulada*" : "";
  return `${name(m.home)} ${score(m)} ${name(m.away)}${live}${when}${sim}`;
}

// ---------- anúncio (inscrições) ----------

/** "linha 3/5 · gol livre": as duas cotas da escola. */
export const vagasText = (t: TeamView) => `linha ${Math.min(t.line, EVENT_RULES.lineMax)}/${EVENT_RULES.lineMax} · ${t.keeperFull ? "com goleiro" : "gol livre"}`;

function teamRow(t: TeamView): string {
  const n = t.members.length;
  const state = t.full ? ` · ${e("area-trancada")} cheia` : t.locked ? ` · ${e("area-trancada")} travada` : "";
  const cap = t.captain ? ` · ${e("chefe")} ${t.captain.name}` : n === 0 ? " · *vaga de capitão*" : "";
  return `${crestE(t.team.id)} **${t.team.name}** \`${t.team.tag}\` ${bar(n, EVENT_RULES.teamMax, EVENT_RULES.teamMax)} ${n}/${EVENT_RULES.teamMax} · ${vagasText(t)}${cap}${state}`;
}

/** Mensagem pública do evento: muda sozinha a cada inscrição e quando as inscrições fecham. */
export function announceScreen(repo: Repo, ev: EventRow, art?: Part): Part[] {
  const teams = repo.events.teams(ev.id);
  const total = teams.reduce((n, t) => n + t.members.length, 0);
  const open = ev.status === "inscricoes";
  const head = open
    ? `-# Inscrições abertas · fecham ${ts(ev.closesAt, "R")} (${ts(ev.closesAt, "f")})`
    : ev.status === "cancelado"
      ? `-# Evento cancelado pela staff`
      : `-# Inscrições encerradas ${ts(ev.closesAt, "R")} · grupos sorteados abaixo`;
  const parts: Part[] = [
    art ?? gallery(`attachment://${BANNER.regionais}`),
    text(
      `${head}\nOito escolas, uma taça. Escolha sua equipe e entre em campo no **5 na linha + goleiro** oficial.\n**${total}** inscritos · **${teams.filter((t) => t.members.length).length}**/8 escolas com gente`,
    ),
    ...(art ? [] : [sep(), text(`**${e("trofeu-regional")} Escolas**\n${teams.map(teamRow).join("\n")}`)]),
    sep(),
    text(
      `**${e("calendario-evento")} Como funciona**\n` +
        `${e("check-in")} Ficha aprovada · uma inscrição por evento · **${EVENT_RULES.teamMax}** vagas por escola: **${EVENT_RULES.lineMax} de linha + ${EVENT_RULES.keeperMax} só de goleiro**\n` +
        `${e("chefe")} O primeiro a entrar vira **capitão** e monta a escalação\n` +
        `${e("bola")} Vaga sobrando? Um dos **6 bots da escola** (nome, posição e linhagem próprios) completa o time — o capitão escolhe onde cada um joga\n` +
        `${e("apito")} Partidas de **20 min** (2 × 10, intervalo de 2) pela Activity, aba **Eventos**\n` +
        (repo.events.windowMs(ev) ? `${e("calendario-evento")} Uma rodada por dia, das **${ev.cfg.startHour}h** às **${ev.cfg.startHour! + ev.cfg.windowMin! / 60}h**: joguem quando a maioria aceitar\n` : "") +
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
            label: `${t.team.name} · ${t.members.length}/${EVENT_RULES.teamMax}${t.full ? " · cheia" : t.locked ? " · travada" : ` · ${vagasText(t)}`}`,
            value: t.team.id,
            description: t.captain ? `Capitão: ${t.captain.name} · ${t.team.motto}` : `Vazia: quem entrar vira capitão · ${t.team.motto}`,
            icon: t.full || t.locked ? "area-trancada" : `escola-${t.team.id}`,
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
      `**${e("apito")} Na partida**\nNo calendário padrão, cada rodada tem uma janela (das **${EVENT_RULES.defaults.startHour}h** às **${EVENT_RULES.defaults.endHour}h**, horário do servidor): entre pela Activity → **Eventos** e aceite. Começa quando a **maioria dos escalados de cada escola** aceitar, ou sozinha no limite. Faltou alguém? A IA joga com a ficha dele.\nPerdeu **${EVENT_RULES.afkTurns}** vezes seguidas o tempo do turno? A IA assume até você voltar (um clique).\nNinguém na sala até **${EVENT_RULES.noShowGraceMs / 60_000} min** depois do limite: a partida é simulada com as fichas.`,
    ),
    sep(),
    text(`**${e("trofeu-regional")} Recompensas por colocação**\n${place}\n-# Cada partida oficial jogada ainda rende ${e("moeda-jogo")} ${OFFICIAL_MATCH_COINS.win}/${OFFICIAL_MATCH_COINS.draw}/${OFFICIAL_MATCH_COINS.loss} (vitória/empate/derrota) e maestria.`),
    text(`**${e("despertar")} Prêmios individuais**\n${awards}`),
  ];
}

/** Pedido de confirmação antes de entrar (ou trocar de escola). */
export function joinConfirm(uid: string, t: TeamView, current: EntryRow | null, wasCaptain: boolean, art?: Part): Part[] {
  const members = t.members.length ? t.members.map((m, i) => `${i === 0 ? e("chefe") : "·"} ${m.name}${m.position === "goleiro" ? " · goleiro" : ""}`).join("\n") : "-# Ninguém ainda.";
  const role = t.members.length === 0 ? `Você vai ser o **capitão** da ${t.team.name}: monta a escalação antes das partidas.` : `O capitão é **${t.captain!.name}**.`;
  const swap = current ? `\n${e("area-trancada")} Você sai da **${teamName(current.team)}**${wasCaptain ? " e perde a capitania" : ""}.` : "";
  return [
    ...(art ? [art] : []),
    art ? text(`### Entrar na ${t.team.name}?\n${role}${swap}`) : section(`## ${crestE(t.team.id)} Entrar na ${t.team.name}?\n-# ${t.team.motto}\n${role}${swap}`, emojiUrl(`escola-${t.team.id}`) ?? emojiUrl("trofeu-regional")),
    sep(),
    text(`**${e("check-in")} Elenco atual** · ${t.members.length}/${EVENT_RULES.teamMax} · ${vagasText(t)}\n${members}`),
    row(btn(`ev|${uid}|ok|${t.team.id}`, current ? "Confirmar troca" : "Confirmar inscrição", { style: ButtonStyle.Success, icon: "check-in" }), btn(`ev|${uid}|x`, "Cancelar")),
  ];
}
export function noticeCard(title: string, body: string, icon = "check-in"): Part[] {
  return [text(`## ${e(icon)} ${title}\n${body}`)];
}

// ---------- minha inscrição / minha partida ----------

function lineupText(repo: Repo, lineup: Lineup, members: EntryRow[]): string {
  const bench = members.filter((m) => !Object.values(lineup).includes(m.discordId));
  return (
    LINEUP_ORDER.map((s) => `\`${LINEUP_TAG[s].padEnd(3)}\` ${ownerText(repo, lineup[s] ?? null)}`).join("\n") +
    (bench.length ? `\n-# Reserva: ${bench.map((b) => b.name).join(", ")}` : "")
  );
}

/** Texto de quem não se inscreveu. */
export const noEntryText = (ev: EventRow) =>
  ev.status === "inscricoes" ? `Escolha uma escola no anúncio do evento.\n-# Inscrições fecham ${ts(ev.closesAt, "R")}.` : `Dá para assistir às partidas ao vivo na Activity → **Eventos**.\n-# Todo mundo participa da próxima etapa.`;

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
  const parts: Part[] = [section(`## ${crestE(t.team.id)} ${t.team.name} \`${t.team.tag}\`\n-# ${t.team.motto} · ${captain ? `${e("chefe")} você é o capitão${ev.status === "encerrado" ? "" : " · **/marcar** chama o time"}` : `capitão ${t.captain?.name ?? "—"}`}${msg ? `\n${msg}` : ""}`, emojiUrl(`escola-${t.team.id}`))];
  if (ev.status === "inscricoes") {
    parts.push(
      sep(),
      text(`**${e("check-in")} Elenco** · ${t.members.length}/${EVENT_RULES.teamMax} · ${vagasText(t)}\n${t.members.map((m, i) => `${i === 0 ? e("chefe") : "·"} ${m.name}${m.position === "goleiro" ? " · goleiro" : ""}`).join("\n")}\n-# Vagas restantes ficam com os bots da escola. Inscrições fecham ${ts(ev.closesAt, "R")}.`),
      text(`**${e("bola")} Bots da ${t.team.name}**\n${botRoster(t.team.id)}`),
      row(btn(`ev|${uid}|sair`, "Cancelar inscrição", { style: ButtonStyle.Danger })),
    );
    return { parts, color: t.team.color };
  }
  const group = ev.data.groups ? (ev.data.groups.A.includes(entry.team) ? "A" : "B") : null;
  const next = repo.events.nextMatchOf(ev.id, entry.team);
  const mine = repo.events.matches(ev.id).filter((m) => m.home === entry.team || m.away === entry.team);
  const nextTxt = next
    ? `${STAGE_LABEL[next.stage]}${next.stage === "A" || next.stage === "B" ? ` · rodada ${next.round}` : ""}\n${teamMd(next.home)} ${vsE()} ${teamMd(next.away)}\n${next.status === "jogando" ? `${e("apito")} **Rolando agora** — entre pela Activity → Eventos` : repo.events.windowMs(ev) ? `${e("calendario-evento")} Jogue ${quando(repo, ev, next.scheduledAt)}\n-# A sala abre ${ts(next.scheduledAt, "R")} · começa quando a maioria de cada escola aceitar, ou sozinha no limite` : `${e("calendario-evento")} Apito ${ts(next.scheduledAt, "f")} · ${ts(next.scheduledAt, "R")}\n-# A sala abre ${ts(next.scheduledAt - EVENT_RULES.roomOpensMs, "R")}`}`
    : ev.status === "encerrado"
      ? `Campanha encerrada · **${PLACEMENT_LABEL[repo.events.placementsOf(ev.id)[entry.team] ?? "grupos"]}**`
      : "Sem partida marcada agora. Aguarde a próxima fase.";
  parts.push(
    sep(),
    text(`**${e("apito")} Próxima partida**${!next && group ? ` · Grupo ${group}` : ""}\n${nextTxt}`),
    sep(),
    text(`**${e("chefe")} Escalação**\n${lineupText(repo, repo.events.lineupOf(ev.id, entry.team), t.members)}`),
  );
  const done = mine.filter((m) => m.status === "encerrada");
  if (done.length) parts.push(text(`**${e("ranking")} Campanha**\n${done.map((m) => matchLine(m, entry.team)).join("\n")}`));
  const buttons = [btn(`ev|-|jogar`, "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" })];
  if (captain && ev.status !== "encerrado") buttons.push(btn(`ev|${uid}|esc`, "Escalação", { icon: "chefe" }), btn(`ev|${uid}|campo|1`, "Posições", { icon: "trocar" }));
  buttons.push(btn(`ev|-|tabela`, "Tabela", { icon: "ranking" }), btn(`ev|-|agenda`, "Agenda", { icon: "calendario-evento" }));
  parts.push(row(...buttons));
  return { parts, color: t.team.color };
}

/** Elenco de bots da escola: nome, posição preferida, linhagem. */
function botRoster(team: string): string {
  return schoolBots(team)
    .map((b) => `\`${SLOT_TAG[b.slot].padEnd(3)}\` **${b.name}** · ${getLineage(b.lineage)?.name ?? b.lineage} · *${b.bio}*`)
    .join("\n");
}

/** Escalação: um menu por posição com inscritos e bots da escola (o gol só aceita goleiro). */
export function lineupScreen(repo: Repo, ev: EventRow, uid: string, msg = "", art?: Part): { parts: Part[]; color: number } | null {
  const entry = repo.events.entryOf(ev.id, uid);
  if (!entry) return null;
  const t = repo.events.teams(ev.id).find((x) => x.team.id === entry.team)!;
  const l = repo.events.lineupOf(ev.id, entry.team);
  const where = (v: string, s: string) => {
    const at = Object.entries(l).find(([k, x]) => x === v && k !== s)?.[0];
    return at ? ` · hoje em ${LINEUP_TAG[at]}` : "";
  };
  const parts: Part[] = art ? [art, text(`${msg ? `> ${msg}\n` : ""}-# Marcador cheio = inscrito · vazio = bot da escola. Quem faltar é jogado pela IA com a própria ficha; bot fora da posição dele rende menos.`)] : [
    section(
      `## ${e("chefe")} Escalação · ${t.team.name}\n-# Vale para a próxima partida. Escolha inscritos ou bots da escola para cada posição; quem faltar é jogado pela IA com a própria ficha. Bot fora da posição dele rende menos.${msg ? `\n${msg}` : ""}`,
      emojiUrl(`escola-${t.team.id}`),
    ),
    sep(),
  ];
  for (const s of LINEUP_ORDER) {
    const keeper = s === "G";
    const pool = t.members.filter((m) => keeper === (m.position === "goleiro"));
    const bots = schoolBots(entry.team).filter((b) => keeper === (b.slot === "G"));
    const opts = [
      { label: "Automático", value: "-", description: "O bot da escola desta posição entra", default: !l[s] },
      ...pool.map((m) => ({ label: m.name, value: m.discordId, description: `Inscrito · nível ${m.level}${where(m.discordId, s)}`, icon: "chefe", default: l[s] === m.discordId })),
      ...bots.map((b) => ({
        label: `${b.name} (BOT)`,
        value: `bot:${b.id}`,
        description: `${SLOT_TAG[b.slot]}${b.slot === s ? "" : " fora da posição"} · ${getLineage(b.lineage)?.name ?? b.lineage}${where(`bot:${b.id}`, s)}`.slice(0, 100),
        icon: "bola",
        default: l[s] === `bot:${b.id}`,
      })),
    ];
    parts.push(row(select(`ev|${uid}|pos|${s}`, `${LINEUP_TAG[s]} · ${LINEUP_LABEL[s]}`, opts)));
  }
  parts.push(row(btn(`ev|${uid}|campo|1`, "Posições em campo", { style: ButtonStyle.Primary, icon: "trocar" }), btn(`ev|${uid}|minha`, "Voltar", { icon: "check-in" })));
  return { parts, color: t.team.color };
}

/** Passo de cada seta (o desenho ataca para a direita). */
export const SPOT_STEP: Record<string, [number, number]> = { tras: [-1, 0], cima: [0, -1], baixo: [0, 1], frente: [1, 0] };

/** Posições iniciais: escolhe o jogador, anda com as setas ou aplica uma formação pronta. */
export function spotsScreen(repo: Repo, ev: EventRow, uid: string, sel: string, msg = "", art?: Part): { parts: Part[]; color: number } | null {
  const entry = repo.events.entryOf(ev.id, uid);
  if (!entry) return null;
  const team = getRegionalTeam(entry.team)!;
  const spots = repo.events.spotsOf(ev.id, entry.team);
  const line = LINEUP_ORDER.filter((s) => s !== "G");
  const slot = spots[sel] ? sel : "1";
  const help = "Toque no jogador e ande com as setas; cada toque já fica salvo. Vale na próxima partida, a cada saída de bola. Quem dá a saída é sempre o ATA, no meio-campo.";
  const parts: Part[] = art
    ? [art, text(`${msg ? `> ${msg}\n` : ""}-# ${help}`)]
    : [
        text(`## ${e("trocar")} Posições · ${team.name}\n-# ${help}${msg ? `\n${msg}` : ""}`),
        sep(),
        // sem a imagem: distância do próprio gol e linha (de cima para baixo)
        text(line.map((s) => `\`${LINEUP_TAG[s].padEnd(3)}\` coluna **${spots[s].x}** · linha **${spots[s].y + 1}**`).join("\n")),
      ];
  const step = (dir: string, label: string) => {
    const [dx, dy] = SPOT_STEP[dir];
    return btn(`ev|${uid}|mv|${slot}|${dir}`, label, { disabled: !inSpotArea({ x: spots[slot].x + dx, y: spots[slot].y + dy }, EVENT_RULES.mode) });
  };
  parts.push(
    row(...line.map((s) => btn(`ev|${uid}|campo|${s}`, LINEUP_TAG[s], { style: s === slot ? ButtonStyle.Primary : ButtonStyle.Secondary }))),
    row(step("tras", "◀ Recuar"), step("cima", "▲ Subir"), step("baixo", "▼ Descer"), step("frente", "Avançar ▶")),
    row(select(`ev|${uid}|forma|${slot}`, "Formações prontas", SPOT_PRESETS.map((p) => ({ label: p.name, value: p.id, description: p.desc, default: sameSpots(p.spots, spots) })))),
    row(btn(`ev|${uid}|esc`, "Escalação", { icon: "chefe" }), btn(`ev|${uid}|minha`, "Voltar", { icon: "check-in" })),
  );
  return { parts, color: team.color };
}

// ---------- grupos, agenda, tabela ----------

function groupBlock(repo: Repo, ev: EventRow, g: "A" | "B"): string {
  const teams = repo.events.teams(ev.id);
  const ids = ev.data.groups?.[g] ?? [];
  return ids
    .map((id) => {
      const t = teams.find((x) => x.team.id === id)!;
      const people = t.members.length ? t.members.map((m) => m.name).join(", ") : "elenco de bots da escola";
      const bots = EVENT_RULES.lineMax - Math.min(t.line, EVENT_RULES.lineMax) + EVENT_RULES.keeperMax - Math.min(t.keepers, EVENT_RULES.keeperMax);
      return `${crestE(id)} **${t.team.name}**\n-# ${people}${t.members.length && bots ? ` · +${bots} bot${bots > 1 ? "s" : ""}` : ""}`;
    })
    .join("\n");
}

/** Linha curta (quando a arte já mostra os brasões): "20:00 · Akudo × Aomori · Grupo A". */
function shortLine(o: { home: string | null; away: string | null; homeLabel?: string; awayLabel?: string; at: number; tag?: string; m?: EventMatch | null }): string {
  const side = (id: string | null, label?: string) => (id ? `**${teamName(id)}**` : `*${label ?? "a definir"}*`);
  const mid = o.m?.status === "encerrada" ? `**${o.m.scoreHome}×${o.m.scoreAway}**` : "×";
  return `\`${o.tag ?? ""}\` ${side(o.home, o.homeLabel)} ${mid} ${side(o.away, o.awayLabel)}`;
}

/**
 * Agenda completa: rodadas dos grupos e o mata-mata (previsto desde o sorteio, com "1º do A" até definir).
 * `compact`: sem emojis por linha (a mensagem com a arte do cronograma já mostra os brasões).
 */
function roundsBlock(repo: Repo, ev: EventRow, compact = false): string {
  const line = compact ? shortLine : cronoLine;
  const ms = repo.events.matches(ev.id).filter((m) => m.stage === "A" || m.stage === "B");
  const times = [...new Set(ms.map((m) => m.scheduledAt))].sort((a, b) => a - b);
  const groups = times.map((at, i) => {
    const list = ms.filter((m) => m.scheduledAt === at);
    return `**${ordinal(i + 1)} rodada** · ${quando(repo, ev, at)}\n${list.map((m) => line({ home: m.home, away: m.away, at: m.scheduledAt, tag: compact ? m.stage : stageTag(m), m })).join("\n")}`;
  });
  const ko = repo.events.plannedKnockout(ev.id);
  const semis = ko.filter((k) => k.stage === "semi");
  const final = ko.find((k) => k.stage === "final");
  const out = [...groups];
  if (semis.length)
    out.push(`**${e("trofeu-regional")} Semifinais** · ${quando(repo, ev, semis[0].at)}\n${semis.map((k, i) => line({ home: k.home.team, away: k.away.team, homeLabel: k.home.label, awayLabel: k.away.label, at: k.at, tag: `SF${i + 1}`, m: k.real })).join("\n")}`);
  if (final) out.push(`**${e("trofeu-copa")} Final** · ${quando(repo, ev, final.at)}\n${line({ home: final.home.team, away: final.away.team, homeLabel: final.home.label, awayLabel: final.away.label, at: final.at, tag: "FINAL", m: final.real })}`);
  return out.join(compact ? "\n" : "\n\n");
}

/** Os jogos do evento (grupos e mata-mata previsto) no formato da arte. */
export function eventArtMatches(repo: Repo, ev: EventRow): ArtMatch[] {
  const ms = repo.events.matches(ev.id).filter((m) => m.stage === "A" || m.stage === "B");
  return [...ms.map((m) => ({ ...artOf(m), tag: `R${m.round} · ${stageTag(m)}` })), ...repo.events.plannedKnockout(ev.id).map(artOfPlanned)];
}

const fuso = () => process.env.EGO_TZ || "America/Sao_Paulo";
const diaMes = (ms: number) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: fuso() }).format(ms);
/** "22, 23 e 24/12" (ou "30/12, 31/12 e 01/01" quando vira o mês). */
export function diasText(times: number[]): string {
  const dias = [...new Set(times.map(diaMes))];
  const mesmoMes = new Set(dias.map((d) => d.slice(3))).size === 1;
  const l = dias.map((d, i) => (mesmoMes && i < dias.length - 1 ? d.slice(0, 2) : d));
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : (l[0] ?? "");
}

/** "Sem jogo em 25/12": as pausas do calendário entre o primeiro e o último jogo; vazio se não houver. */
export function pausaText(times: number[]): string {
  if (!times.length) return "";
  const [de, ate] = [dayKey(Math.min(...times)), dayKey(Math.max(...times))];
  const dias = EVENT_RULES.pauses.filter((d) => d > de && d < ate).map((d) => atHourOn(d, 12));
  return dias.length ? `Sem jogo em ${diasText(dias)}` : "";
}

/** Datas do torneio em poucas linhas: com janela, o horário aparece uma vez só; sem ela, uma linha por rodada. */
function datesBlock(repo: Repo, ev: EventRow, times: number[]): string {
  const ko = repo.events.plannedKnockout(ev.id);
  const semi = ko.find((k) => k.stage === "semi")?.at;
  const final = ko.find((k) => k.stage === "final")?.at;
  const janela = repo.events.windowMs(ev);
  const taca = e("trofeu-copa");
  const todos = [...times, semi, final].filter((t): t is number => t != null);
  const pausa = janela ? pausaText(todos) : "";
  const hora = (t: number) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: fuso() }).format(t);
  if (janela && new Set(todos.map(hora)).size === 1)
    return [`**${e("calendario-evento")} Datas** · sempre das ${ts(times[0], "t")} às ${ts(times[0] + janela, "t")}`, `**${diasText(times)}** · fase de grupos`, semi ? `**${diasText([semi])}** · semifinais` : "", final ? `**${diasText([final])}** · final ${taca}` : "", pausa && `-# ${pausa}`].filter(Boolean).join("\n");
  return [`**${e("calendario-evento")} Datas** · horários no seu fuso`, ...times.map((t, i) => `**${ordinal(i + 1)} rodada** · ${quando(repo, ev, t)}`), semi ? `**Semifinais** · ${quando(repo, ev, semi)}` : "", final ? `**Final** ${taca} · ${quando(repo, ev, final)}` : "", pausa && `-# ${pausa}`].filter(Boolean).join("\n");
}

/**
 * Publicado quando as inscrições fecham: a arte dos grupos, os jogos da 1ª rodada e as datas. O resto fica nos
 * botões (Cronograma, Elencos, Tabela), para a mensagem caber numa olhada no celular.
 */
export function groupsScreen(repo: Repo, ev: EventRow, art?: Part): Part[] {
  const ms = repo.events.matches(ev.id).filter((m) => m.stage === "A" || m.stage === "B");
  const times = [...new Set(ms.map((m) => m.scheduledAt))].sort((a, b) => a - b);
  const grupo = (g: "A" | "B") => `**Grupo ${g}** · ${(ev.data.groups?.[g] ?? []).map((id) => `${crestE(id)} ${teamName(id)}`).join(" · ")}`;
  return [
    ...(art ? [art] : [text(`## ${e("trofeu-regional")} Grupos sorteados · Jogos Regionais\n-# Os 2 melhores de cada grupo vão às semifinais\n${grupo("A")}\n${grupo("B")}`), sep()]),
    text(`**${e("apito")} 1ª rodada** · ${ts(times[0], "R")}\n${ms.filter((m) => m.scheduledAt === times[0]).map((m) => `${teamMd(m.home)} × **${teamName(m.away)}** ${crestE(m.away)}`).join("\n")}`),
    sep(),
    text(datesBlock(repo, ev, times)),
    text(`-# ${repo.events.windowMs(ev) ? "A partida começa quando a maioria de cada escola aceitar, ou sozinha no fim do horário" : `A sala de cada partida abre ${EVENT_RULES.roomOpensMs / 60_000} min antes, na Activity → Eventos`}. Capitães: montem a escalação.`),
    row(
      btn("ev|-|minha", "Minha partida", { style: ButtonStyle.Primary, icon: "apito" }),
      btn("ev|-|agenda", "Cronograma", { icon: "calendario-evento" }),
      btn("ev|-|elencos", "Elencos", { icon: "check-in" }),
      btn("ev|-|tabela", "Tabela", { icon: "ranking" }),
      btn("ev|-|jogar", "Abrir Activity", { icon: "bola" }),
    ),
  ];
}

/** Quem joga por cada escola (botão Elencos, só para quem clicou). */
export function rostersScreen(repo: Repo, ev: EventRow): Part[] {
  if (!ev.data.groups) return [text(`## ${e("check-in")} Elencos\nOs elencos saem quando as inscrições fecharem (${ts(ev.closesAt, "R")}).`)];
  return [
    text(`## ${e("check-in")} Elencos\n-# Jogos Regionais · ${repo.events.entries(ev.id).length} inscritos`),
    ...(["A", "B"] as const).flatMap((g) => [sep(), text(`**${e("trofeu-regional")} Grupo ${g}**\n${groupBlock(repo, ev, g)}`)]),
  ];
}

export function scheduleScreen(repo: Repo, ev: EventRow, art?: Part): Part[] {
  if (art) return [art, text(`-# Horários no seu fuso\n${roundsBlock(repo, ev, true)}`.slice(0, 3800))];
  if (!repo.events.matches(ev.id).length) return [text(`## ${e("calendario-evento")} Agenda\nA agenda sai quando as inscrições fecharem (${ts(ev.closesAt, "R")}).`)];
  return [text(`## ${e("calendario-evento")} Cronograma · Jogos Regionais\n-# Horários no seu fuso · semifinais e final já marcadas`), sep(), text(roundsBlock(repo, ev).slice(0, 3800))];
}

function tableBlock(repo: Repo, ev: EventRow, g: "A" | "B"): string {
  const rows = repo.events.standings(ev.id, g);
  const head = "`#  Escola     J  V  E  D  SG  P`";
  const body = rows
    .map((r, i) => {
      const n = teamName(r.team).slice(0, 10).padEnd(10);
      const gd = (r.gd > 0 ? `+${r.gd}` : String(r.gd)).padStart(3);
      return `${crestE(r.team)} \`${i + 1}  ${n} ${r.played}  ${r.won}  ${r.drawn}  ${r.lost} ${gd} ${String(r.pts).padStart(2)}\`${i < 2 ? ` ${e("escada")}` : ""}`;
    })
    .join("\n");
  return `${e("bola")} ${head}\n${body}`;
}

export function tableScreen(repo: Repo, ev: EventRow, art?: Part): Part[] {
  if (!ev.data.groups) return [text(`## ${e("ranking")} Tabela\nOs grupos são sorteados quando as inscrições fecharem (${ts(ev.closesAt, "R")}).`)];
  if (art) return [art, text(`-# Em verde, quem vai às semifinais · desempate: ${TIEBREAKERS.join(" › ")}`)];
  const ko = repo.events.matches(ev.id).filter((m) => m.stage === "semi" || m.stage === "final");
  const parts: Part[] = [
    text(`## ${e("ranking")} Tabela · Jogos Regionais\n-# Os 2 primeiros de cada grupo ${e("escada")} vão às semifinais`),
    sep(),
    text(`**Grupo A**\n${tableBlock(repo, ev, "A")}`),
    text(`**Grupo B**\n${tableBlock(repo, ev, "B")}`),
  ];
  const planned = repo.events.plannedKnockout(ev.id);
  void ko;
  parts.push(
    sep(),
    text(
      `**${e("trofeu-regional")} Mata-mata**\n${planned
        .map((k, i) => cronoLine({ home: k.home.team, away: k.away.team, homeLabel: k.home.label, awayLabel: k.away.label, at: k.at, tag: k.stage === "final" ? "FINAL" : `SF${i + 1}`, m: k.real }))
        .join("\n")}`,
    ),
  );
  parts.push(text(`-# Desempate: ${TIEBREAKERS.join(" › ")}`));
  return parts;
}

// ---------- partida ----------

/** Resultado publicado no canal do evento. */
export function resultScreen(m: EventMatch, best: PlayerLine | null, art?: Part): Part[] {
  if (art) return [art, text(`${m.winner ? `${crestE(m.winner)} Vitória da **${teamName(m.winner)}**` : "Empate"}\n-# ${m.simulated ? "Simulada com as fichas (ninguém em campo)" : "Jogada ao vivo"}`)];
  const stage = `${STAGE_LABEL[m.stage]}${m.stage === "A" || m.stage === "B" ? ` · rodada ${m.round}` : ""}`;
  const scorers = (team: string) =>
    m.lines
      .filter((l) => l.team === team && l.stats.goals > 0)
      .map((l) => `${l.name}${l.stats.goals > 1 ? ` ×${l.stats.goals}` : ""}`)
      .join(", ") || "—";
  const winner = m.winner ? teamName(m.winner) : null;
  const pens = m.pensHome != null ? `\n-# Pênaltis: ${teamName(m.home)} ${m.pensHome} × ${m.pensAway} ${teamName(m.away)}` : "";
  return [
    section(`## ${e("apito")} ${tag(m.home)} ${m.scoreHome} × ${m.scoreAway} ${tag(m.away)}\n-# ${stage} · ${m.simulated ? "simulada com as fichas (ninguém em campo)" : "jogada ao vivo"}`, m.winner ? emojiUrl(`escola-${m.winner}`) : emojiUrl("apito")),
    text(`${teamMd(m.home)} ${score(m)} ${teamMd(m.away)}${pens}\n${winner ? `${crestE(m.winner)} Vitória da **${winner}**` : "Empate"}`),
    sep(),
    text(`**${e("bola")} Gols**\n${teamName(m.home)}: ${scorers(m.home)}\n${teamName(m.away)}: ${scorers(m.away)}${best ? `\n${e("despertar")} Melhor em campo: **${best.name}** (${teamName(best.team)})` : ""}`),
  ];
}

const FLAVOR: Record<string, { intro: string; outro: string }> = {
  r1: {
    intro: "Começa a fase de grupos. Oito escolas, uma taça — e cada ponto agora vale uma vaga nas semifinais.",
    outro: "Entrem em campo e mostrem que a sua escola não veio só para participar.",
  },
  r2: {
    intro: "Metade do caminho. Quem venceu quer confirmar; quem tropeçou não pode mais errar.",
    outro: "A tabela começa a desenhar quem realmente tem ego para chegar ao topo.",
  },
  r3: {
    intro: "Última rodada dos grupos. Daqui saem os quatro semifinalistas — não existe mais espaço para hesitação.",
    outro: "Joguem para dominar. Só os dois melhores de cada grupo seguem vivos.",
  },
  semi: {
    intro: "Mata-mata. Quem perder está fora; empate vai direto para os pênaltis.",
    outro: "Duas vagas na final. Nenhuma desculpa.",
  },
  final: {
    intro: "A GRANDE FINAL. Vinte minutos separam duas escolas da taça dos Jogos Regionais.",
    outro: "Só existe um protagonista dentro de campo. Hoje ele tem nome e escola.",
  },
};

/**
 * Cronograma de uma rodada (no molde dos cronogramas de liga): título, chamada, lista "⚽ horário — escola VS
 * escola", fechamento, a arte dos confrontos e os botões. É a chamada quando a sala abre (menciona os inscritos).
 */
export function roundCallScreen(repo: Repo, ev: EventRow, ms: EventMatch[]): { parts: Part[]; mentions: string[]; roles: string[]; art: ArtSpec } {
  const ids = new Set<string>();
  // cargo de cada escola que joga a rodada (marca a academia inteira, não só os inscritos)
  const roles = [...new Set(ms.flatMap((m) => [m.home, m.away]).map((t) => CARGO_ESCOLA[t]).filter(Boolean))];
  for (const m of ms) for (const t of [m.home, m.away]) for (const p of repo.events.entries(ev.id).filter((x) => x.team === t)) ids.add(p.discordId);
  const first = ms[0];
  const janela = repo.events.windowMs(ev);
  const key = first.stage === "semi" ? "semi" : first.stage === "final" ? "final" : `r${Math.min(3, first.round)}`;
  const title = first.stage === "semi" ? "SEMIFINAIS" : first.stage === "final" ? "A GRANDE FINAL" : `${ordinal(first.round)} RODADA DE CONFRONTOS`;
  const f = FLAVOR[key] ?? FLAVOR.r1;
  const who = [...roles.map((r) => `<@&${r}>`), ...[...ids].map(mention)].join(" ");
  const lines = ms.map((m, i) => cronoLine({ home: m.home, away: m.away, at: m.scheduledAt, tag: m.stage === "semi" ? `SF${i + 1}` : m.stage === "final" ? undefined : stageTag(m), m }));
  return {
    parts: [
      text(`## ${first.stage === "final" ? e("trofeu-copa") : e("trofeu-regional")} ${title} — JOGOS REGIONAIS`),
      text(`Atenção, escolas dos Jogos Regionais.\n\n${f.intro}`),
      text(`**${e("calendario-evento")} Cronograma dos jogos:**\n${lines.join("\n")}\n-# ${janela ? `Sala aberta: combinem o horário e aceitem até ${ts(first.scheduledAt + janela, "t")}. Começa quando a maioria de cada escola aceitar; no limite, começa sozinha` : `Sala aberta agora · apito ${ts(first.scheduledAt, "R")}`} · horários no seu fuso`),
      text(`${f.outro}\n\n${who || "-# Só bots nesta rodada: o bot simula no horário."}`),
      gallery(`attachment://cronograma.webp`),
      text(`-# Entre pela Activity → aba **Eventos** → *Entrar na partida*. Ausentes são jogados pela IA com a própria ficha.`),
      row(btn("ev|-|jogar", "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" }), btn("ev|-|minha", "Minha partida", { icon: "apito" }), btn("ev|-|agenda", "Cronograma", { icon: "calendario-evento" })),
    ],
    mentions: [...ids].filter((x) => /^\d+$/.test(x)),
    roles,
    art: {
      file: "cronograma.webp",
      title: first.stage === "semi" ? "Semifinais" : first.stage === "final" ? "A Grande Final" : `${ordinal(first.round)} Rodada`,
      subtitle: first.stage === "semi" || first.stage === "final" ? "Jogos Regionais · mata-mata" : "Jogos Regionais · fase de grupos",
      janelaMs: janela,
      accent: first.stage === "final" ? "#F5C542" : first.stage === "semi" ? "#22D3EE" : undefined,
      matches: ms.map((m, i) => ({ ...artOf(m), tag: m.stage === "semi" ? `Semifinal ${i + 1}` : stageTag(m) })),
    },
  };
}

/** Última chamada da rodada com janela: só para quem ainda tem partida por começar. */
export function lastCallScreen(repo: Repo, ev: EventRow, ms: EventMatch[]): { parts: Part[]; mentions: string[] } {
  const times = new Set(ms.flatMap((m) => [m.home, m.away]));
  const ids = repo.events.entries(ev.id).filter((x) => times.has(x.team)).map((x) => x.discordId);
  const limite = ms[0].scheduledAt + repo.events.windowMs(ev);
  return {
    parts: [
      text(`## ${e("apito")} Última chamada\nEstas partidas começam sozinhas às ${ts(limite, "t")} (${ts(limite, "R")}). Quem não estiver na sala será jogado pela IA.`),
      text(ms.map((m) => `${teamMd(m.home)} ${vsE()} ${teamMd(m.away)}`).join("\n")),
      text(ids.map(mention).join(" ")),
      row(btn("ev|-|jogar", "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" })),
    ],
    mentions: ids.filter((x) => /^\d+$/.test(x)),
  };
}

/** Semifinais ou final definidas: confrontos com brasão, horário e a arte do mata-mata. */
export function phaseScreen(repo: Repo, ev: EventRow, step: "semis" | "final"): { parts: Part[]; art: ArtSpec } {
  const ko = repo.events.plannedKnockout(ev.id);
  const list = ko.filter((k) => k.stage === (step === "semis" ? "semi" : "final"));
  const title = step === "semis" ? "SEMIFINAIS DEFINIDAS" : "TEMOS UMA FINAL";
  const sub = step === "semis" ? "1º do A × 2º do B · 1º do B × 2º do A · empate vai aos pênaltis" : "Quem vencer leva a taça dos Jogos Regionais";
  const final = ko.find((k) => k.stage === "final");
  return {
    parts: [
      text(`## ${step === "final" ? e("trofeu-copa") : e("trofeu-regional")} ${title} — JOGOS REGIONAIS\n-# ${sub}`),
      text(`**${e("calendario-evento")} Confrontos** · ${quando(repo, ev, list[0].at)}\n${list.map((k, i) => cronoLine({ home: k.home.team, away: k.away.team, homeLabel: k.home.label, awayLabel: k.away.label, at: k.at, tag: step === "semis" ? `SF${i + 1}` : "FINAL", m: k.real })).join("\n")}${step === "semis" && final ? `\n\n${e("trofeu-copa")} **Final** · ${quando(repo, ev, final.at)} · vencedores das semifinais` : ""}`),
      gallery("attachment://cronograma.webp"),
      row(btn("ev|-|tabela", "Tabela", { icon: "ranking" }), btn("ev|-|agenda", "Cronograma", { icon: "calendario-evento" }), btn("ev|-|jogar", "Abrir Activity", { style: ButtonStyle.Primary, icon: "bola" })),
    ],
    art: {
      file: "cronograma.webp",
      title: step === "semis" ? "Semifinais" : "A Grande Final",
      subtitle: "Jogos Regionais · mata-mata",
      janelaMs: repo.events.windowMs(ev),
      accent: step === "semis" ? "#22D3EE" : "#F5C542",
      matches: list.map((k) => artOfPlanned(k, list.indexOf(k))),
    },
  };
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
    gallery(`attachment://campeao.png`),
    text(
      `## ${crestE(ev.data.champion)} ${champ?.name ?? "—"} é campeã dos Regionais!\n-# ${champ?.motto ?? ""}\n${final ? `Final: ${matchLine(final)}` : ""}\n${e("chefe")} ${roster(ev.data.champion ?? "")}\n-# Vice: ${crestE(ev.data.vice)} **${teamName(ev.data.vice ?? "")}**`,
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
      `**Inscritos:** ${repo.events.entries(ev.id).length} · **Partidas:** ${by("encerrada")}/${ms.length} encerradas · ${by("jogando")} ao vivo · ${by("agendada")} agendadas\n**Próximo passo:** ${next}\n**Config:** ${repo.events.windowMs(ev) ? `uma rodada por dia, das ${ev.cfg.startHour}h às ${ev.cfg.startHour! + ev.cfg.windowMin! / 60}h` : `1ª rodada +${ev.cfg.firstMatchMin} min · intervalo ${ev.cfg.roundGapMin} min`} · trava ${ev.cfg.maxDiff || "desligada"}`,
    ),
    text(`-# **/eventoadm avancar** força o próximo passo agora · **simular** joga as partidas pendentes com as fichas · **cancelar** encerra sem prêmios.`),
  ];
}
