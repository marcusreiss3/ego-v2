// Telas dos Regionais com a imagem: junta o desenho (event-art.ts) com os textos e botões (event-screens.ts).
// Sem o desenho, cada uma devolve a versão em texto.

import { EVENT_RULES, PLACEMENT_LABEL, STAGE_LABEL, getRegionalTeam } from "@ego/content";
import type { EntryRow, EventMatch, EventRow, PlayerLine, Repo, TeamView } from "@ego/db";
import { AttachmentBuilder } from "discord.js";
import { fileURLToPath } from "node:url";
import { hex } from "./art/kit";
import { faixaArt, faixaFixa } from "./art/telas";
import { escalacaoArt, escolasArt, gruposArt, posicoesArt, posterFinalArt, posterRegionalArt, resultadoArt, scheduleArt, tabelaArt } from "./event-art";
import { BANNER, announceScreen, eventArtMatches, groupsScreen, phaseScreen, joinConfirm, lineupScreen, myEntryScreen, noEntryText, resultScreen, rulesScreen, scheduleScreen, spotsScreen, tableScreen, teamName } from "./event-screens";
import { chamadaEventos } from "./cargos";
import { comArte, text, type Cena } from "./ui";

const asset = (f: string) => new AttachmentBuilder(fileURLToPath(new URL(`../assets/${f}`, import.meta.url)), { name: f });
const corDoTime = (id: string) => (id === "hakuho" ? "#B9C4D6" : hex(getRegionalTeam(id)?.color ?? 0x3b6cff));

const dia = (ms: number) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: process.env.EGO_TZ || "America/Sao_Paulo" }).format(ms).replace(/^./, (x) => x.toUpperCase());

/** Pôster do torneio (só muda quando o evento muda de fase). */
function posterRegional(repo: Repo, ev: EventRow): Promise<Cena> {
  const inicio = repo.events.firstRoundAt(ev);
  const faixa = ev.status === "inscricoes" ? "Inscrições abertas" : ev.status === "cancelado" ? "Cancelado" : ev.status === "encerrado" ? "Encerrado" : "Em andamento";
  return comArte("poster", `Pôster dos Jogos Regionais: ${faixa.toLowerCase()}`, () => posterRegionalArt({ faixa, quando: dia(inicio) }), (art) => (art ? [art] : []));
}

/** Anúncio: as oito escolas com vagas e capitães (redesenhado a cada inscrição). */
export async function announceCena(repo: Repo, ev: EventRow): Promise<Cena> {
  const times = repo.events.teams(ev.id);
  const rotulo = ev.status === "inscricoes" ? "Inscrições abertas" : ev.status === "cancelado" ? "Evento cancelado" : ev.status === "encerrado" ? "Evento encerrado" : "Inscrições encerradas";
  const c = await comArte("regionais", `Jogos Regionais, ${rotulo.toLowerCase()}: ${times.map((t) => `${t.team.name} ${t.members.length}/${EVENT_RULES.teamMax}`).join(", ")}`, () => escolasArt(times, rotulo), (art) => announceScreen(repo, ev, art));
  // marca o Sem Clube e as academias: a linha fica nas edições do anúncio, mas só o envio notifica
  const marca = text(chamadaEventos());
  if (!c.files.length) return { ...c, parts: [...c.parts, marca], files: [asset(BANNER.regionais)] };
  const p = await posterRegional(repo, ev);
  return { parts: [...p.parts, ...c.parts, marca], files: [...p.files, ...c.files] };
}

export const tableCena = (repo: Repo, ev: EventRow): Promise<Cena> | Cena =>
  ev.data.groups ? comArte("tabela", `Classificação: ${(["A", "B"] as const).map((g) => `grupo ${g}: ${repo.events.standings(ev.id, g).map((r, i) => `${i + 1}º ${teamName(r.team)} ${r.pts} pts`).join(", ")}`).join("; ")}`, () => tabelaArt(repo, ev), (art) => tableScreen(repo, ev, art)) : { parts: tableScreen(repo, ev), files: [] };

export const resultCena = (m: EventMatch, best: PlayerLine | null): Promise<Cena> => comArte("resultado", `${teamName(m.home)} ${m.scoreHome} × ${m.scoreAway} ${teamName(m.away)}`, () => resultadoArt(m, best), (art) => resultScreen(m, best, art));

/** Grupos sorteados: a imagem dos grupos, a 1ª rodada e as datas. */
export const groupsCena = (repo: Repo, ev: EventRow): Promise<Cena> =>
  comArte("grupos", `Grupos: A com ${ev.data.groups?.A.map(teamName).join(", ")}; B com ${ev.data.groups?.B.map(teamName).join(", ")}`, () => gruposArt(repo, ev), (art) => groupsScreen(repo, ev, art));

export async function scheduleCena(repo: Repo, ev: EventRow): Promise<Cena> {
  if (!repo.events.matches(ev.id).length) return { parts: scheduleScreen(repo, ev), files: [] };
  // só a próxima rodada (ou a última, se acabou): os 15 jogos juntos ficam ilegíveis no celular
  const jogos = eventArtMatches(repo, ev);
  const at = jogos.find((m) => !m.score)?.at ?? jogos.at(-1)!.at;
  const rodada = jogos.filter((m) => m.at === at);
  return comArte("agenda", "Próxima rodada dos Jogos Regionais", () => scheduleArt({ title: rodada.every((m) => m.score) ? "Último jogo" : "Próxima rodada", subtitle: "Jogos Regionais · agenda completa abaixo", matches: rodada, janelaMs: repo.events.windowMs(ev) }), (art) => scheduleScreen(repo, ev, art));
}

export async function myEntryCena(repo: Repo, ev: EventRow, uid: string, msg = ""): Promise<{ cena: Cena; color: number }> {
  const s = myEntryScreen(repo, ev, uid, msg);
  const entry = repo.events.entryOf(ev.id, uid);
  if (!entry) {
    const faixa = () => faixaFixa(`ev:sem:${ev.status}`, { icone: "trofeu-regional", rotulo: "Jogos Regionais", titulo: ev.status === "inscricoes" ? "Escolha sua escola" : "Você ficou de fora", resumo: ev.status === "inscricoes" ? "Ainda dá tempo de se inscrever no anúncio do evento." : "Assista às partidas ao vivo na Activity.", cor: "#F5C542", cenario: "bg-estadio" });
    return { color: s.color, cena: await comArte("regionais", "Você não está inscrito nos Jogos Regionais", faixa, (art) => (art ? [art, text(noEntryText(ev))] : s.parts)) };
  }
  const t = getRegionalTeam(entry.team)!;
  const next = ev.status === "inscricoes" ? null : repo.events.nextMatchOf(ev.id, entry.team);
  const draw = () => {
    if (next) return scheduleArt({ title: next.status === "jogando" ? "Rolando agora" : "Próxima partida", subtitle: `Jogos Regionais · ${STAGE_LABEL[next.stage]}`, accent: corDoTime(entry.team), janelaMs: repo.events.windowMs(ev), matches: [{ home: next.home, away: next.away, at: next.scheduledAt, live: next.status === "jogando" }] });
    const fim = ev.status === "encerrado";
    return faixaArt({ icone: `escola-${entry.team}`, rotulo: fim ? "Campanha encerrada" : "Sua escola", titulo: t.name, resumo: fim ? PLACEMENT_LABEL[repo.events.placementsOf(ev.id)[entry.team] ?? "grupos"] : t.motto, cor: corDoTime(entry.team), cenario: "bg-estadio", numero: ev.status === "inscricoes" ? `${repo.events.teams(ev.id).find((x) => x.team.id === entry.team)!.members.length}/${EVENT_RULES.teamMax}` : undefined });
  };
  return { color: s.color, cena: await comArte("minha", `Sua escola: ${t.name}`, draw, (art) => (art ? [art, ...s.parts] : s.parts)) };
}

export async function lineupCena(repo: Repo, ev: EventRow, uid: string, msg = ""): Promise<{ cena: Cena; color: number } | null> {
  const s = lineupScreen(repo, ev, uid, msg);
  if (!s) return null;
  const time = repo.events.entryOf(ev.id, uid)!.team;
  return { color: s.color, cena: await comArte("escalacao", `Escalação da ${teamName(time)} no campo`, () => escalacaoArt(repo, ev, time), (art) => lineupScreen(repo, ev, uid, msg, art)!.parts) };
}

export async function spotsCena(repo: Repo, ev: EventRow, uid: string, slot: string, msg = ""): Promise<{ cena: Cena; color: number } | null> {
  const s = spotsScreen(repo, ev, uid, slot, msg);
  if (!s) return null;
  const time = repo.events.entryOf(ev.id, uid)!.team;
  return { color: s.color, cena: await comArte("posicoes", `Posições iniciais da ${teamName(time)} no campo`, () => posicoesArt(repo, ev, time, slot), (art) => spotsScreen(repo, ev, uid, slot, msg, art)!.parts) };
}

export const joinCena = (uid: string, t: TeamView, cur: EntryRow | null, cap: boolean): Promise<Cena> =>
  comArte("escola", `Entrar na ${t.team.name}?`, () => faixaArt({ icone: `escola-${t.team.id}`, rotulo: cur ? "Trocar de escola" : "Confirmar inscrição", titulo: t.team.name, resumo: t.team.motto, cor: corDoTime(t.team.id), cenario: "bg-estadio", numero: `${t.members.length}/${EVENT_RULES.teamMax}` }), (art) => joinConfirm(uid, t, cur, cap, art));

export const rulesCena = (): Promise<Cena> => comArte("regras", "Regras dos Jogos Regionais", () => faixaFixa("ev:regras", { icone: "apito", rotulo: "Jogos Regionais", titulo: "Regras e prêmios", resumo: "Tudo que vale do sorteio dos grupos até a taça.", cor: "#F5C542", cenario: "bg-estadio" }), (art) => (art ? [art, ...rulesScreen().slice(2)] : rulesScreen()));

/** Final definida: pôster com as duas escolas (as semifinais ficam só com o cronograma). */
export async function phaseCena(repo: Repo, ev: EventRow, step: "semis" | "final") {
  const s = phaseScreen(repo, ev, step);
  const f = step === "final" ? repo.events.plannedKnockout(ev.id).find((k) => k.stage === "final") : undefined;
  if (!f?.home.team || !f.away.team) return { ...s, files: [] as AttachmentBuilder[] };
  const c = await comArte("final", `A grande final: ${teamName(f.home.team)} contra ${teamName(f.away.team)}`, () => posterFinalArt(f.home.team!, f.away.team!, f.at, repo.events.windowMs(ev)), (art) => [...(art ? [art] : []), ...s.parts]);
  // com o pôster, a arte do cronograma (um jogo só) seria repetida
  return c.files.length ? { parts: c.parts.filter((p) => !JSON.stringify(p).includes("attachment://cronograma")), files: c.files, art: null } : { ...s, files: [] as AttachmentBuilder[] };
}
