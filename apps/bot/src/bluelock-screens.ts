// Telas do Blue Lock: anúncio com inscrição, painel do jogador, regras e as mensagens de cada dia da semana.

import {
  BL_AWARDS,
  BL_FINAL_REWARD,
  BL_REACH_LABEL,
  BL_REWARD,
  BL_RULES,
  BL_STATUS_LABEL,
  DRILL_DEFS,
  LINEUP_LABEL,
  LINEUP_TAG,
  PEGA,
  PROVA,
  PROVA_DRILLS,
  blTeam,
  blTeamIcon,
  isBotRef,
  type BlAwardId,
  type BlRole,
} from "@ego/content";
import type { BlEdition, BlMatch, BlPayout, BlPlayer, BlStage, BlTeamRoster, BlVote, Repo } from "@ego/db";
import { capaDoDia, convocacaoArt, posterBlueLockArt, rankingBlArt, timesArt } from "./bluelock-art";
import { COR } from "./art/kit";
import { faixaFixa } from "./art/telas";
import { ts } from "./event-screens";
import { ButtonStyle, bar, btn, comArte, e, num, row, select, sep, text, type Cena, type Part } from "./ui";

export const BL_COLOR = 0x22d3ee;
const TZ = process.env.EGO_TZ || "America/Sao_Paulo";
const ROLES: BlRole[] = ["1", "2", "3", "4", "5", "G"];
const ROLE_ICON: Record<BlRole, string> = { "1": "acao-chute", "2": "acao-corrida", "3": "acao-corrida", "4": "acao-passe", "5": "acao-desarme", G: "acao-defesa" };
const STAGE_NAME: Record<BlStage, string> = { entrada: "Teste de Entrada", s1a: "1ª Seleção · rodadas 1 a 3", s1b: "1ª Seleção · rodadas 4 e 5", prova: "Prova dos 100 e trios", rivais: "Batalha de Rivais", s3: "Cinco do Mundo, 3ª Seleção e Wild Card", final: "Blue Lock × Sub-20 do Japão" };
export const stageName = (s: BlStage) => STAGE_NAME[s];

const nomes = (repo: Repo, ed: BlEdition) => {
  const ps = repo.bluelock.players(ed.id);
  return (ref: string) => repo.bluelock.nameOf(ref, ps);
};
const curto = (n: string) => n.replace(/ \(BOT\)$/, "").split(" - ")[0];
const ensaio = (ed: BlEdition) => (ed.data.test ? " · ENSAIO (sem prêmios)" : "");
const jogarBtn = (label = "Jogar agora") => btn("bl|-|jogar", label, { style: ButtonStyle.Success, icon: "bola" });
const painelBtn = () => btn("bl|-|painel", "Meu painel", { icon: "check-in" });
const rankBtn = () => btn("bl|-|ranking", "Ranking", { icon: "ranking" });
const regrasBtn = () => btn("bl|-|regras", "Regras e prêmios", { icon: "guia" });

/** Calendário da semana, com a pausa de fim de ano quando houver. */
export function calendario(ed: BlEdition): string {
  const T = ed.data.times;
  const linhas = (Object.keys(STAGE_NAME) as BlStage[]).map((s) => `${T[s].publish < Date.now() || ed.endedAt ? "~~" : ""}**${ts(T[s].open, "d")}** · ${STAGE_NAME[s]}${T[s].publish < Date.now() || ed.endedAt ? "~~" : ""}`);
  const pausa = T.final.open - T.entrada.open > 6.5 * 24 * 3_600_000;
  return linhas.join("\n") + (pausa ? "\n-# Sem jogo na pausa de fim de ano (30/12 a 1/1)." : "");
}

// ---------- anúncio e inscrição ----------

export async function anuncioCena(repo: Repo, ed: BlEdition): Promise<Cena> {
  const n = repo.bluelock.players(ed.id).length;
  const aberto = ed.status === "inscricoes";
  const faixa = aberto ? "O convite chegou" : ed.status === "cancelado" ? "Cancelado" : ed.status === "encerrado" ? "Encerrado" : "Em andamento";
  const quando = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: TZ }).format(ed.data.times.entrada.open).replace(/^./, (x) => x.toUpperCase()).replace("-feira", "");
  return comArte("bluelock", `Blue Lock: ${faixa.toLowerCase()}`, () => posterBlueLockArt({ faixa, quando, inscritos: n }), (art) => [
    ...(art ? [art] : []),
    text(
      `## ${e("trofeu-bluelock")} Blue Lock #${ed.id}${ensaio(ed)}\n-# Etapa 2 · Jogos Regionais → **Blue Lock** → Neo Egoist League\n` +
        `Uma semana para achar o maior egoísta do país, **em qualquer posição**. Cada um é comparado só com quem joga na mesma função: um zagueiro vale tanto quanto um atacante.\n` +
        `${e("area-trancada")} **Quem entra:** quem terminou um Jogos Regionais (campeão ou eliminado) ou já chegou ao **nível ${BL_RULES.minLevel}**.\n` +
        `${e("trofeu-liga-neo")} **Todos que terminam** ganham vaga na próxima etapa; os 12 convocados escolhem o clube primeiro.`,
    ),
    sep(),
    text(`**${e("calendario-evento")} A semana** · jogos das 15h às 20h (Brasília)\n${calendario(ed)}`),
    sep(),
    ...(aberto
      ? [
          text(`**${e("check-in")} Inscrição** · **${n}** inscrito(s) · fecha ${ts(ed.data.times.entrada.open, "R")}\nEscolha a sua **função** no menu. Dá para trocar até o fechamento.`),
          row(select("bl|-|funcao", "Escolha a sua função", ROLES.map((r) => ({ label: LINEUP_LABEL[r], value: r, icon: ROLE_ICON[r], description: r === "G" ? "Só ficha de goleiro" : `Prova dos 100: ${PROVA_DRILLS[r].map((d) => DRILL_DEFS[d].name).join(" ou ")}` })))),
        ]
      : [text(ed.status === "cancelado" ? "Esta edição foi cancelada pela staff." : `**${n}** participante(s) · fase atual: **${BL_STATUS_LABEL[ed.status]}**`)]),
    row(...(aberto || ed.status === "cancelado" ? [] : [jogarBtn("Abrir a Activity")]), painelBtn(), rankBtn(), regrasBtn()),
  ]);
}

export function regrasCena(): Promise<Cena> {
  const premio = (r: { coins: number; xp: number; shards?: number; item?: string }) => [`${e("moeda-jogo")} ${num(r.coins)}`, `${e("xp")} ${num(r.xp)}`, r.shards ? `${e("fragmento")} ${r.shards}` : "", r.item ? `item ${{ rara: "raro", epica: "épico", lendaria: "lendário" }[r.item] ?? r.item}` : ""].filter(Boolean).join(" · ");
  return comArte("regras", "Regras do Blue Lock", () => faixaFixa("bl:regras", { icone: "trofeu-bluelock", rotulo: "Blue Lock", titulo: "Regras e prêmios", resumo: "O que vale em cada dia e o que se ganha.", cor: COR.neon, cenario: "bg-corredor" }), (art) => [
    ...(art ? [art] : [text(`## ${e("trofeu-bluelock")} Regras do Blue Lock`)]),
    text(
      `**Nota e ranking**\nCada partida e prova vale uma **Nota de 0 a 100**, comparada só com quem joga na mesma função. O ranking é a média. Quem falta é jogado pela IA com a própria ficha, e essa Nota para em **${BL_RULES.absentCap}**.`,
    ),
    sep(),
    text(
      [
        `**Teste de Entrada** · pega-pega com bola em salas de ${PEGA.size}, ${PEGA.turns} turnos. Cada um joga até 2 salas. Ninguém sai: o ranking monta os times V a Z.`,
        `**1ª Seleção** · 5 times por bloco, todos contra todos. Passam os 2 primeiros; as outras vagas vão para as melhores Notas.`,
        `**Prova dos 100** · 100 pontos no treino da sua função em até ${PROVA.attempts} tentativas, uma vez só. Eliminado também faz: ${BL_RULES.lifeAt} pontos valem uma vida no Wild Card.`,
        `**Trios** · marque até ${BL_RULES.prefs} nomes. Escolha dos dois lados vale primeiro.`,
        `**Batalha de Rivais** · trio contra trio, primeiro a 2 gols. Quem vence **rouba um jogador**. Passam o quinteto e o quarteto.`,
        `**Cinco do Mundo** · exibição contra os melhores do planeta. Perder não elimina.`,
        `**3ª Seleção** · os 6 melhores formam duplas e os outros escolhem com quem jogar.`,
        `**Wild Card** · quem caiu disputa uma vaga na final num pega-pega de sobrevivência.`,
        `**Final** · 12 convocados, 2 por função, contra o Sub-20 do Japão: seis em cada tempo.`,
      ].join("\n"),
    ),
    sep(),
    text(
      `**${e("presente")} Prêmios** (a linha da fase mais longe)\n` +
        (["s1", "s2", "s3", "convocado"] as const).map((k) => `${BL_REACH_LABEL[k]}: ${premio(BL_REWARD[k])}`).join("\n") +
        `\nVencer o Sub-20: +${premio(BL_FINAL_REWARD.win)} · ${BL_FINAL_REWARD.win.ascensao} cristais de ascensão. Perder: +${num(BL_FINAL_REWARD.loss.coins)} moedas.\n` +
        `**Títulos no /perfil:** ${(Object.keys(BL_AWARDS) as BlAwardId[]).map((a) => `${e(BL_AWARDS[a].icon)} ${BL_AWARDS[a].name}`).join(" · ")}`,
    ),
  ]);
}

// ---------- painel do jogador ----------

/** Nome do time com o emblema, quando ele tem um. */
const timeNome = (id: string) => `${blTeamIcon(id) ? e(blTeamIcon(id)) : ""} **${blTeam(id).name}**`.trim();
const partida = (m: BlMatch, nome: (r: string) => string) => (m.phase === "wild" ? `Wild Card (${m.rosters.players!.filter((r) => !isBotRef(r)).length} na disputa)` : `${blTeam(m.home).name} × ${blTeam(m.away).name}`) + (m.status === "encerrada" ? (m.phase === "wild" ? ` · venceu **${m.winner ? nome(m.winner) : "ninguém"}**` : ` · **${m.scoreHome}×${m.scoreAway}**${m.pensHome != null ? ` (${m.pensHome}×${m.pensAway} pên.)` : ""}`) : "");
const elenco = (t: BlTeamRoster, nome: (r: string) => string, eu = "") => [...t.line.map((m) => [m.role, m.ref] as const), ["G", t.keeper] as const].map(([r, ref]) => `\`${LINEUP_TAG[r as BlRole]}\` ${ref === eu ? `**${curto(nome(ref))}**` : curto(nome(ref))}`).join(" · ");

export async function painelCena(repo: Repo, ed: BlEdition, uid: string, msg = ""): Promise<Cena> {
  const B = repo.bluelock;
  const p = B.player(ed.id, uid);
  const T = ed.data.times;
  const nome = nomes(repo, ed);
  const id = (a: string) => `bl|${uid}|${a}`;
  const parts: Part[] = [];
  if (msg) parts.push(text(msg), sep());
  if (!p) {
    const problem = B.entryProblem(ed, uid);
    parts.push(text(`## ${e("trofeu-bluelock")} Blue Lock\n${problem ? `${e("area-trancada")} ${problem}` : `As inscrições estão abertas até ${ts(T.entrada.open, "R")}. Escolha a sua função:`}`));
    if (!problem) parts.push(funcoes(repo, uid, id("funcao")));
    parts.push(row(rankBtn(), regrasBtn()));
    return { parts, files: [] };
  }
  const rank = B.ranking(ed.id);
  const me = rank.find((r) => r.player.discordId === uid)!;
  const team = p.data.team ? ed.data.teams?.[p.data.team] : null;
  parts.push(
    text(
      `## ${e("trofeu-bluelock")} ${p.name}${ensaio(ed)}\n-# ${BL_STATUS_LABEL[ed.status]} · ${LINEUP_LABEL[p.role]}\n` +
        (me.games ? `${e("ranking")} **${me.rank}º** de ${rank.length} · Nota **${Math.round(me.nota)}** \`${bar(me.nota, 100)}\`` : `${e("check-in")} Inscrito. Seu número no ranking sai depois do Teste de Entrada.`) +
        (ed.data.squad?.ids.includes(uid) ? `\n${e("trofeu-bluelock")} **Convocado para a final!**` : p.data.out && ed.status !== "encerrado" ? `\n${e("wild-card")} Fora da disputa por enquanto. O **Wild Card** ainda vale uma vaga na final.` : "") +
        (team ? `\n\n${timeNome(p.data.team!)}\n${elenco(team, nome, uid)}` : ""),
    ),
    sep(),
  );
  const acao: string[] = [];
  let jogar = false;
  if (ed.status === "inscricoes") acao.push(`O Teste de Entrada abre ${ts(T.entrada.open, "F")}. Até lá dá para trocar de função ou sair.`);
  if (ed.status === "entrada") {
    const n = p.data.pega?.length ?? 0;
    jogar = n < 2;
    acao.push(`**Teste de Entrada:** ${n}/2 salas${n ? ` (${p.data.pega!.map((x) => `${x.place}º`).join(", ")})` : ""}. ${n < 2 ? `Aberto até ${ts(T.entrada.close, "t")}.` : "Pronto! Os times saem às 21h."}`);
  }
  if (ed.status === "prova") {
    const pr = p.data.prova;
    jogar = !pr?.finished && Date.now() >= T.prova.open;
    acao.push(`**Prova dos 100:** ${pr?.finished ? `**${pr.points}** pontos em ${pr.attempt} tentativas.` : pr ? `${pr.points} pontos até aqui. Dá para continuar até ${ts(T.prova.close, "t")}.` : `${Date.now() < T.prova.open ? `abre ${ts(T.prova.open, "R")}` : `aberta até ${ts(T.prova.close, "t")}`}, no treino ${PROVA_DRILLS[p.role].map((d) => `**${DRILL_DEFS[d].name}**`).join(" ou ")}.`}`);
  }
  const next = B.nextOf(ed.id, uid);
  if (next) {
    jogar ||= Date.now() >= next.opensAt;
    acao.push(`**Próxima:** ${partida(next, nome)}\n${Date.now() < next.opensAt ? `Abre ${ts(next.opensAt, "F")}` : `Sala aberta, começa até ${ts(next.deadline, "t")} (${ts(next.deadline, "R")})`}`);
  }
  if (ed.status === "encerrado") acao.push(`Você terminou em **${me.rank}º** e chegou até: **${BL_REACH_LABEL[p.data.reach ?? "s1"]}**.`);
  if (!acao.length) acao.push("Nada para jogar agora. O próximo passo sai no canal do evento.");
  parts.push(text(acao.join("\n\n")));

  if (ed.status === "inscricoes") parts.push(funcoes(repo, uid, id("funcao"), p.role));
  const vivos = B.players(ed.id).filter((x) => !x.data.out && x.role !== "G" && x.discordId !== uid);
  if (ed.status === "prova" && !p.data.out && p.role !== "G" && vivos.length) {
    const ordem = rank.map((r) => r.player).filter((x) => vivos.some((v) => v.discordId === x.discordId));
    parts.push(sep(), text(`**${e("check-in")} Seu trio** · até ${ts(T.prova.publish, "t")}\nMarque até ${BL_RULES.prefs} nomes${p.data.prefs?.length ? ` · escolhidos: ${p.data.prefs.map((r) => `**${nome(r)}**`).join(", ")}` : ""}.${ordem.length > 25 ? "\n-# Aqui aparecem os 25 primeiros do ranking; a lista inteira está na Activity." : ""}`));
    const opts = ordem.slice(0, 25).map((x) => ({ label: x.name, value: x.discordId, icon: ROLE_ICON[x.role], description: LINEUP_LABEL[x.role], default: p.data.prefs?.includes(x.discordId) }));
    parts.push(row(select(id("trio"), "Com quem você quer jogar?", opts).setMinValues(0).setMaxValues(Math.min(BL_RULES.prefs, opts.length))));
  }
  if (B.canPickPair(ed, uid)) {
    parts.push(sep(), text(`**${e("check-in")} Com qual dupla você quer jogar?** · até ${ts(T.s3.open, "t")}`));
    parts.push(row(select(id("dupla"), "Escolha a dupla", Object.entries(ed.data.teams!).map(([k, t]) => ({ label: t.line.map((m) => curto(nome(m.ref))).join(" + ").slice(0, 100), value: k, default: p.data.s3pick === k })))));
  }
  const v = B.openVote(ed, uid);
  if (v) parts.push(sep(), ...votacao(ed, v, uid, nome));
  parts.push(row(...(jogar ? [jogarBtn()] : []), ...(ed.data.groups ? [btn("bl|-|tabela", "Tabela", { icon: "calendario-evento" })] : []), rankBtn(), regrasBtn(), ...(ed.status === "inscricoes" ? [btn(id("sair"), "Sair", { style: ButtonStyle.Danger })] : [])));
  return comArte("painel", `Blue Lock: ${p.name}`, () => faixaFixa(`bl:painel:${ed.status}`, { icone: "trofeu-bluelock", rotulo: "Blue Lock", titulo: BL_STATUS_LABEL[ed.status], cor: COR.neon, cenario: "bg-corredor" }), (art) => (art ? [art, ...parts] : parts));
}
function funcoes(repo: Repo, uid: string, id: string, cur?: BlRole): Part {
  const gol = repo.getCharacter(uid)?.position === "goleiro";
  return row(select(id, cur ? "Trocar de função" : "Escolha a sua função", ROLES.filter((r) => (r === "G") === gol).map((r) => ({ label: LINEUP_LABEL[r], value: r, icon: ROLE_ICON[r], default: r === cur }))));
}
function votacao(ed: BlEdition, v: BlVote, uid: string, nome: (r: string) => string): Part[] {
  const mine = v.votes[uid];
  const [w, l] = [ed.data.teams![v.winner], ed.data.teams![v.loser]];
  return [
    text(`**${e("trocar")} Vocês venceram: quem vem para o time?** · fecha ${ts(v.until, "R")}${mine ? `\nSeu voto: **${curto(nome(mine.ref))}**${mine.keeper ? " e trocar de goleiro" : ""}.` : ""}`),
    row(...l.line.slice(0, 5).map((m) => btn(`bl|${uid}|voto|${v.matchId}|${m.ref}|${mine?.keeper ? 1 : 0}`, curto(nome(m.ref)), { style: mine?.ref === m.ref ? ButtonStyle.Success : ButtonStyle.Secondary }))),
    row(btn(`bl|${uid}|voto|${v.matchId}|${mine?.ref ?? "-"}|${mine?.keeper ? 0 : 1}`, mine?.keeper ? "Manter o nosso goleiro" : `Trocar ${curto(nome(w.keeper))} por ${curto(nome(l.keeper))}`, { icon: "acao-defesa", disabled: !mine })),
  ];
}

// ---------- ranking, tabela e times ----------

export async function rankingCena(repo: Repo, ed: BlEdition, quem = "", rotulo = `Blue Lock #${ed.id}`): Promise<Cena> {
  const lista = repo.bluelock.ranking(ed.id);
  const fora = (p: BlPlayer) => !!p.data.out && ed.status !== "encerrado";
  const linha = (r: (typeof lista)[number]) => `${r.rank}º **${r.player.name}** · ${LINEUP_TAG[r.player.role]} · ${r.games ? Math.round(r.nota) : "—"}`;
  const eu = lista.find((r) => r.player.discordId === quem);
  return comArte("ranking", `Ranking do Ego: ${lista.slice(0, 20).map((r) => `${r.rank}º ${r.player.name}`).join(", ")}`, () => rankingBlArt(lista, { rotulo, quem, fora }), (art) => [
    ...(art ? [art] : [text(`## ${e("ranking")} Ranking do Ego\n${lista.slice(0, 20).map(linha).join("\n") || "Ninguém inscrito ainda."}`)]),
    ...(lista.length > 20 ? [text(lista.slice(20, 80).map(linha).join("\n").slice(0, 2500))] : []),
    text(`${eu ? `Você: **${eu.rank}º** · Nota **${eu.games ? Math.round(eu.nota) : "—"}**\n` : ""}-# Nota média, comparada só com quem joga na mesma função.${lista.some((r) => fora(r.player)) ? " Nome apagado: eliminado, ainda no Wild Card." : ""}`),
  ]);
}

export function tabelaScreen(repo: Repo, ed: BlEdition): Part[] {
  const B = repo.bluelock;
  if (!ed.data.groups) return [text(`## ${e("calendario-evento")} Tabela\nOs times saem depois do Teste de Entrada.`)];
  const nome = nomes(repo, ed);
  const ms = B.matches(ed.id);
  const out: Part[] = [text(`## ${e("calendario-evento")} Tabela do Blue Lock${ensaio(ed)}`)];
  if (ed.status === "s1" || ed.status === "prova")
    ed.data.groups.forEach((_, b) => {
      const rows = B.standings(ed.id, b + 1, ed, ms);
      out.push(text(`**1ª Seleção${ed.data.groups!.length > 1 ? ` · bloco ${b + 1}` : ""}**\n\`\`\`\nTime     J  V  E  D  SG  P\n${rows.map((r, i) => `${i < 2 ? "▸" : " "} ${blTeam(r.team).name.padEnd(8)}${[r.played, r.won, r.drawn, r.lost].map((n) => String(n).padEnd(3)).join("")}${String(r.gf - r.ga).padEnd(4)}${r.pts}`).join("\n")}\n\`\`\``));
    });
  const fase = ms.filter((m) => (ed.status === "s1" || ed.status === "prova" ? m.phase === "s1" : ed.status === "rivais" ? m.phase === "rivais" : ["cinco", "s3", "wild", "final"].includes(m.phase)));
  const linhas = fase.map((m) => `${m.status === "encerrada" ? "" : m.status === "jogando" ? "🔴 " : `${ts(m.deadline, "t")} · `}${partida(m, nome)}`);
  if (linhas.length) out.push(sep(), text(`**Partidas**\n${linhas.join("\n")}`.slice(0, 3200)));
  return out;
}

// ---------- mensagens do canal ----------

const EGO: Record<BlStage, string> = {
  entrada: "Talento não me interessa. Vocês têm 136 segundos para me mostrar quem quer ficar aqui.",
  s1a: "Time é só o lugar em que o seu ego aparece. Vença, ou seja lembrado por alguém que venceu.",
  s1b: "Dois times passam. Os outros vão descobrir se fizeram o bastante sozinhos.",
  prova: "Hoje não há ninguém para culpar. Cem pontos, a sua arma e você.",
  rivais: "Ganhou, leva alguém. Perdeu, reza para ser escolhido.",
  s3: "Os que sobraram, provem. Os que caíram: uma porta ainda está aberta, e só passa um.",
  final: "Do outro lado está o Japão que não precisava de vocês. Acabem com ele.",
};
const ICONE: Record<BlStage, string> = { entrada: "bola", s1a: "confronto-vs", s1b: "confronto-vs", prova: "treino", rivais: "trocar", s3: "wild-card", final: "trofeu-bluelock" };
const DIA: BlStage[] = ["entrada", "s1a", "s1b", "prova", "rivais", "s3", "final"];
const hora = (ms: number) => `${new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", hourCycle: "h23", timeZone: TZ }).format(ms)}h`;

/** 10h: a fala do Ego e o que acontece no dia. */
export function manhaCena(ed: BlEdition, s: BlStage): Promise<Cena> {
  const t = ed.data.times[s];
  const oque: Record<BlStage, string> = {
    entrada: `Pega-pega com bola na Activity, **2 salas** para cada um, das ${hora(t.open)} às ${hora(t.close)}. Ninguém é eliminado: o ranking das 21h monta os times.`,
    s1a: `Rodadas **1, 2 e 3** a partir das ${hora(t.open)}. Limites: 18h, 19h e 20h. A partida começa antes se a maioria dos dois times aceitar.`,
    s1b: `Rodadas **4 e 5** a partir das ${hora(t.open)}. Limites: 19h e 20h. Às 21h sai quem passou.`,
    prova: `**Prova dos 100** aberta agora, até ${hora(t.close)}: uma tentativa por pessoa, eliminado também faz. Quem passou marca o **trio** no /bluelock até ${hora(t.publish)}.`,
    rivais: `Trio contra trio a partir das ${hora(t.open)}. Depois de cada vitória, o time tem 10 minutos para votar em **quem roubar**.`,
    s3: `Classificados: **Cinco do Mundo** e **3ª Seleção**. Eliminados: **Wild Card**, um pega-pega que vale uma vaga na final. Tudo a partir das ${hora(t.open)}; convocação às 21h.`,
    final: `**Blue Lock × Sub-20 do Japão** a partir das ${hora(t.open)}. Seis convocados jogam o 1º tempo e seis o 2º. Todo mundo pode assistir pela Activity.`,
  };
  return comArte("dia", `Blue Lock, dia ${DIA.indexOf(s) + 1}: ${STAGE_NAME[s]}`, () => capaDoDia(`bl-${s.replace(/^s1[ab]$/, "s1")}`, { icone: ICONE[s], rotulo: `Dia ${DIA.indexOf(s) + 1} de 7`, titulo: STAGE_NAME[s].split(" · ")[0].replace("Cinco do Mundo, 3ª Seleção e Wild Card", "3ª Seleção e Wild Card"), cor: COR.neon, cenario: s === "final" ? "bg-estadio" : "bg-corredor", resumo: s === "s1a" ? "Rodadas 1 a 3" : s === "s1b" ? "Rodadas 4 e 5" : undefined }), (art) => [
    ...(art ? [art] : [text(`## ${e(ICONE[s])} Dia ${DIA.indexOf(s) + 1}: ${STAGE_NAME[s]}`)]),
    text(`> *“${EGO[s]}”*\n> — **Jinpachi Ego**${ensaio(ed)}`),
    text(oque[s]),
    row(...(s === "prova" ? [jogarBtn("Fazer a prova")] : []), painelBtn(), regrasBtn()),
  ]);
}

const marcar = (ids: string[]) => ids.map((x) => `<@${x}>`).join(" ");
/** A sala abriu: chama só quem joga. */
export function abriuScreen(repo: Repo, ed: BlEdition, s: BlStage): { parts: Part[]; mentions: string[] } {
  const B = repo.bluelock;
  const nome = nomes(repo, ed);
  const ps = B.players(ed.id);
  const ms = B.matches(ed.id).filter((m) => m.status === "agendada" && m.opensAt <= Date.now());
  const ids = s === "entrada" || s === "prova" ? ps.map((p) => p.discordId) : [...new Set(ms.flatMap((m) => B.humansIn(m)))];
  const mentions = ids.slice(0, 90);
  const lista = ms.filter((m) => m.phase === "wild" || B.humansIn(m).length).map((m) => `${partida(m, nome)} · até ${ts(m.deadline, "t")}`);
  return {
    parts: [
      text(`## ${e("apito")} ${STAGE_NAME[s].split(" · ")[0]}: ${s === "entrada" ? "o pega-pega abriu" : s === "prova" ? "está aberta" : "salas abertas"}\n${s === "entrada" ? `Aberto até ${ts(ed.data.times.entrada.close, "t")} (${ts(ed.data.times.entrada.close, "R")}). A sala começa em 30 segundos; bots completam.` : s === "prova" ? `Aberta até ${ts(ed.data.times.prova.close, "t")} (${ts(ed.data.times.prova.close, "R")}). Quem segue na disputa marca o trio até ${ts(ed.data.times.prova.publish, "t")}.` : lista.join("\n").slice(0, 2200)}`),
      ...(mentions.length ? [text(marcar(mentions))] : []),
      row(jogarBtn(), painelBtn()),
    ],
    mentions,
  };
}
/** Perto do limite: chama quem ainda não jogou. */
export function ultimaChamadaScreen(ids: string[], limite: number, oque: string): { parts: Part[]; mentions: string[] } {
  const mentions = ids.slice(0, 90);
  return { parts: [text(`## ${e("relogio")} Última chamada: ${oque}\nFecha ${ts(limite, "R")}. Quem não aparecer é jogado pela IA, e a Nota para em ${BL_RULES.absentCap}.`), text(marcar(mentions)), row(jogarBtn(), painelBtn())], mentions };
}

/** Resultados que saíram desde a última olhada, numa mensagem só. */
export function resultadosScreen(repo: Repo, ed: BlEdition, ms: BlMatch[]): Part[] {
  const nome = nomes(repo, ed);
  const lista = (m: BlMatch, k: "goals" | "assists") => m.lines.filter((l) => l.stats[k]).sort((a, b) => b.stats[k] - a.stats[k]).slice(0, 5).map((l) => `${curto(l.name)}${l.stats[k] > 1 ? ` ×${l.stats[k]}` : ""}`).join(", ");
  const corpo = (comAssist: boolean) =>
    ms
      .map((m) => {
        const g = lista(m, "goals"), a = comAssist ? lista(m, "assists") : "";
        return `${partida(m, nome)}${g ? `\n-# ${e("bola")} ${g}` : ""}${a ? `\n-# ${e("acao-passe")} Assistências: ${a}` : ""}`;
      })
      .join("\n");
  // muitos jogos de uma vez: as assistências saem antes de cortar algum resultado
  const cheio = corpo(true);
  return [text(`## ${e("placar") || e("apito")} Resultados · Blue Lock\n${cheio.length > 3700 ? corpo(false) : cheio}`.slice(0, 3800)), row(btn("bl|-|tabela", "Tabela", { icon: "calendario-evento" }), painelBtn())];
}

export function timesCenas(repo: Repo, ed: BlEdition): Promise<Cena[]> {
  const nome = nomes(repo, ed);
  return Promise.all(
    ed.data.groups!.map((g, b) =>
      comArte(`times-${b + 1}`, `Times do bloco ${b + 1}`, () => timesArt(ed, b + 1, nome), (art) => [
        ...(art ? [art] : [text(`## ${e("trofeu-bluelock")} Times V a Z${ed.data.groups!.length > 1 ? ` · bloco ${b + 1}` : ""}\n${g.map((t) => `${timeNome(t)} · ${elenco(ed.data.teams![t], nome)}`).join("\n")}`)]),
        text(`-# Nome apagado é bot. Passam os 2 primeiros times e as melhores Notas${ed.data.groups!.length > 1 ? " de cada bloco" : ""}: ${BL_RULES.s1Line} na linha e ${BL_RULES.s1Keepers} goleiros.\n${marcar(g.flatMap((t) => repo.bluelock.humansOf(ed.data.teams![t])))}`),
        row(btn("bl|-|tabela", "Tabela e horários", { icon: "calendario-evento" }), painelBtn()),
      ]),
    ),
  );
}

/** Cortes: quem segue e quem vai para o Wild Card. */
export function cortesScreen(repo: Repo, ed: BlEdition, fase: "s1" | "rivais"): Part[] {
  const ps = repo.bluelock.ranking(ed.id).map((r) => r.player);
  const vivos = ps.filter((p) => !p.data.out);
  const fora = ps.filter((p) => p.data.out === fase);
  const lista = (xs: BlPlayer[]) => xs.map((p) => `<@${p.discordId}> \`${LINEUP_TAG[p.role]}\``).join(" · ") || "ninguém";
  return [
    text(`## ${e("escada")} ${fase === "s1" ? "Fim da 1ª Seleção" : "Fim da Batalha de Rivais"}\n**Seguem na disputa (${vivos.length}):**\n${lista(vivos)}\n\n**${e("wild-card")} Vão para o Wild Card (${fora.length}):**\n${lista(fora)}`.slice(0, 3900)),
    ...(fase === "s1" ? [text(`${e("treino")} Eliminado também faz a **Prova dos 100**: ${BL_RULES.lifeAt} pontos valem uma vida a mais no Wild Card.`)] : []),
    row(painelBtn(), rankBtn()),
  ];
}
export function triosScreen(repo: Repo, ed: BlEdition, titulo = "Trios formados"): Part[] {
  const nome = nomes(repo, ed);
  const T = Object.entries(ed.data.teams!);
  const sala = (id: string) => id.match(/^R(\d+)/)?.[1];
  let ant = "";
  const linhas = T.sort(([a], [b]) => a.localeCompare(b)).map(([id, t]) => {
    const s = sala(id) ?? "";
    const cab = s && s !== ant && ed.data.rooms!.length > 1 ? `\n**Sala ${s}**\n` : "";
    ant = s;
    return `${cab}${timeNome(id)} · ${elenco(t, nome)}`;
  });
  return [text(`## ${e("trocar")} ${titulo}\n${linhas.join("\n")}`.slice(0, 3900)), row(painelBtn(), btn("bl|-|tabela", "Partidas", { icon: "calendario-evento" }))];
}
export function roubosScreen(repo: Repo, ed: BlEdition, vs: BlVote[]): Part[] {
  const nome = nomes(repo, ed);
  return [text(`## ${e("trocar")} Jogador roubado\n${vs.map((v) => `${timeNome(v.winner)} levou **${curto(nome(v.taken!))}** do ${blTeam(v.loser).name}${v.swapped ? " e trocou de goleiro" : ""}.`).join("\n")}`), row(painelBtn())];
}
export async function convocacaoCena(repo: Repo, ed: BlEdition): Promise<Cena> {
  const nome = nomes(repo, ed);
  const s = ed.data.squad!;
  const wild = repo.bluelock.players(ed.id).find((p) => p.data.wild);
  return comArte("convocacao", `Convocados: ${s.ids.map(nome).join(", ")}`, () => convocacaoArt(ed, nome), (art) => [
    ...(art ? [art] : [text(`## ${e("trofeu-bluelock")} Os 12 convocados\n${[s.first, s.second].map((h, i) => `**${i + 1}º tempo:** ${Object.entries(h).map(([k, r]) => `\`${LINEUP_TAG[k as BlRole]}\` ${curto(nome(r))}`).join(" · ")}`).join("\n")}`)]),
    text(`${marcar(s.ids)}\n${wild ? `${e("wild-card")} **${wild.name}** voltou pelo Wild Card.\n` : ""}Final contra o **Sub-20 do Japão** ${ts(ed.data.times.final.open, "F")}.`),
    row(painelBtn(), rankBtn()),
  ]);
}
export async function fimCena(repo: Repo, ed: BlEdition, payout: BlPayout[]): Promise<Cena> {
  const f = repo.bluelock.matches(ed.id).find((m) => m.phase === "final")!;
  const nome = nomes(repo, ed);
  const award = (a: BlAwardId) => payout.filter((p) => p.awards.includes(a)).map((p) => nome(p.discordId));
  const titulos = (Object.keys(BL_AWARDS) as BlAwardId[]).filter((a) => a !== "bl_sub20").flatMap((a) => (award(a).length ? [`${e(BL_AWARDS[a].icon)} **${BL_AWARDS[a].name}** · ${award(a).join(", ")}`] : []));
  const placar = `${f.scoreHome} x ${f.scoreAway}`;
  return comArte("fim", `Final: Blue Lock ${placar} Sub-20`, () => capaDoDia(ed.data.win ? "bl-vitoria" : "bl-derrota", { icone: "trofeu-bluelock", rotulo: `Blue Lock ${placar} Sub-20${f.pensHome != null ? ` · pênaltis ${f.pensHome} x ${f.pensAway}` : ""}`, titulo: ed.data.win ? "O Japão mudou" : "Faltou ego", cor: ed.data.win ? COR.ouro : COR.prata, cenario: "bg-estadio", numero: placar.replace(/ x /, "x") }, ed.data.win ? "ouro" : "prata"), (art) => [
    ...(art ? [art] : []),
    text(`## ${e("trofeu-bluelock")} Fim do Blue Lock #${ed.id}${ensaio(ed)}\nBlue Lock **${f.scoreHome} × ${f.scoreAway}** Sub-20 do Japão${f.pensHome != null ? ` (${f.pensHome}×${f.pensAway} nos pênaltis)` : ""}.\n\n> *“${ed.data.win ? "Escutem esse estádio. Ele gritava o nome de outros e agora grita o de vocês. Hoje o futebol do Japão nasceu de novo." : "Guardem esse silêncio. É o som de quem chegou perto e não teve fome para terminar. Quem não suportar, vá embora. Quem não conseguir dormir hoje, volte."}”*\n> — **Jinpachi Ego**`),
    ...(titulos.length ? [sep(), text(`**Títulos**\n${titulos.join("\n")}`)] : []),
    sep(),
    text(ed.data.test ? "-# Ensaio da staff: ninguém recebeu prêmio nem título." : `${e("presente")} Prêmios pagos a **${payout.length}** participante(s).\n${e("trofeu-liga-neo")} Todos chegaram à área **Liga Neo**. Na próxima etapa, os convocados escolhem o clube primeiro, na ordem do ranking.`),
    row(rankBtn(), painelBtn()),
  ]);
}

// ---------- staff ----------

export function admScreen(repo: Repo, ed: BlEdition | null): Part[] {
  if (!ed) return [text(`## ${e("trofeu-bluelock")} Blue Lock · staff\nNenhuma edição. Ela é criada sozinha quando um Regionais termina, ou com **/bluelockadm criar**.`)];
  const ms = repo.bluelock.matches(ed.id);
  const by = (s: string) => ms.filter((m) => m.status === s).length;
  const n = repo.bluelock.players(ed.id).length;
  return [
    text(`## ${e("trofeu-bluelock")} Blue Lock #${ed.id} · staff${ensaio(ed)}\n-# **${BL_STATUS_LABEL[ed.status]}** · canal ${ed.channelId ? `<#${ed.channelId}>` : "nenhum"}`),
    text(`**Inscritos:** ${n}${n < 12 && ed.status === "inscricoes" ? ` ${e("aviso")} com menos de 12, os bots são maioria: considere adiar com **/bluelockadm data**` : ""}\n**Partidas:** ${by("encerrada")}/${ms.length} encerradas · ${by("jogando")} ao vivo · ${by("agendada")} pendentes`),
    text(calendario(ed)),
    text(`-# **abrir** adianta o relógio da fase para agora (as pessoas jogam) · **avancar** simula o que falta e passa de fase · **simular** joga as partidas pendentes · **data** muda o início · **cancelar** encerra sem prêmios.`),
  ];
}
