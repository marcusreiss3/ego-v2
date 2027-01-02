// Blue Lock no bot: /bluelock (jogador), /bluelockadm (staff), botões e o relógio que conduz a semana sozinho.
// Quando um Regionais termina, abre a edição da segunda seguinte e publica o convite com a inscrição. As partidas, o
// pega-pega e a Prova dos 100 rodam na Activity; quem falta é jogado pela IA.

import { BL_RULES, BL_STATUS_LABEL, LINEUP_LABEL, areaReached, type BlRole } from "@ego/content";
import { BL_STAGES, dayKey, localClock, nextMonday, type BlEdition, type BlPayout, type BlStage, type BlStep, type Repo } from "@ego/db";
import { ApplicationCommandOptionType, ChannelType, type ButtonInteraction, type ChatInputCommandInteraction, type Client, type RESTPostAPIChatInputApplicationCommandsJSONBody, type StringSelectMenuInteraction } from "discord.js";
import { BL_COLOR, abriuScreen, admScreen, anuncioCena, convocacaoCena, cortesScreen, fimCena, manhaCena, painelCena, rankingCena, regrasCena, resultadosScreen, roubosScreen, tabelaScreen, timesCenas, triosScreen, ultimaChamadaScreen } from "./bluelock-screens";
import { pausa } from "./pausa";
import { CHAMADA_EVENTOS, chamadaEventos, type Cargos } from "./cargos";
import { noticeCard, ts } from "./event-screens";
import { canalDeEventos } from "./events";
import { isStaff } from "./staff";
import { BAD, ButtonStyle, OK, adiar, btn, card, cenaEdit, e, edit, mostrar, notice, row, text, type Cena, type Part } from "./ui";

export const BLUELOCK_COMMANDS: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  { name: "bluelock", description: "Blue Lock: inscrição, próxima partida, ranking e as suas escolhas" },
  {
    name: "bluelockadm",
    description: "[Staff] Conduz o Blue Lock e o ensaio",
    options: [
      {
        name: "criar",
        description: "Abre uma edição e publica o anúncio com as inscrições",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "ensaio", description: "Ensaio: sem prêmios, qualquer ficha entra, não conta para a rotação", type: ApplicationCommandOptionType.Boolean },
          { name: "canal", description: "Canal do anúncio (padrão: este)", type: ApplicationCommandOptionType.Channel, channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
          { name: "dia", description: "Dia do Teste de Entrada (ex.: 04/01; padrão: próxima segunda)", type: ApplicationCommandOptionType.String, min_length: 3, max_length: 10 },
        ],
      },
      { name: "abrir", description: "Traz a fase atual para agora: as salas abrem e as pessoas jogam", type: ApplicationCommandOptionType.Subcommand },
      { name: "avancar", description: "Simula o que falta da fase e passa para a próxima", type: ApplicationCommandOptionType.Subcommand },
      { name: "simular", description: "Joga com a IA as partidas pendentes, sem mudar de fase", type: ApplicationCommandOptionType.Subcommand },
      { name: "data", description: "Muda o dia de início (só com as inscrições abertas)", type: ApplicationCommandOptionType.Subcommand, options: [{ name: "dia", description: "Novo dia do Teste de Entrada (ex.: 04/01)", type: ApplicationCommandOptionType.String, required: true, min_length: 3, max_length: 10 }] },
      { name: "status", description: "Situação da edição", type: ApplicationCommandOptionType.Subcommand },
      { name: "cancelar", description: "Cancela a edição (sem prêmios), com confirmação", type: ApplicationCommandOptionType.Subcommand },
    ],
  },
];

const BASE = "bluelock_base";
/** Hora da fala do Ego que abre o dia. */
const MANHA = 10;
/** Última chamada: quanto antes do limite. */
const AVISO_MS = 45 * 60_000;
type Comp = ButtonInteraction | StringSelectMenuInteraction;

/** "04/01" → AAAA-MM-DD do próximo dia com essa data; null se inválido. */
export function lerDia(s: string, hoje = dayKey()): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (!m) return null;
  let ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : Number(hoje.slice(0, 4));
  const dia = () => `${ano}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (!m[3] && dia() < hoje) ano++;
  const t = Date.parse(`${dia()}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== dia() ? null : dia();
}

/** Início da edição: segunda que vem. A primeira de todas só sai na próxima se a staff já fez um ensaio até o fim. */
export function inicioPadrao(t: number, ensaiado: boolean): string {
  const seg = nextMonday(t);
  return ensaiado ? seg : nextMonday(Date.parse(`${seg}T12:00:00Z`));
}

/** Edição cujos cargos (etapa, bloco, time) ainda estão nas pessoas: sai daqui quando a limpeza do fim termina. */
const COM_CARGOS = "bluelock_cargos";

export function setupBlueLock(repo: Repo, client: Client, cargos?: Pick<Cargos, "blueLock">) {
  const B = repo.bluelock;
  const current = () => B.active() ?? B.latest();

  async function post(ed: BlEdition, parts: Part[] | Cena, o: { mentions?: string[]; roles?: string[]; color?: number } = {}) {
    if (!ed.channelId) return null;
    const ch = await client.channels.fetch(ed.channelId).catch(() => null);
    if (!ch?.isSendable()) return null;
    const c = Array.isArray(parts) ? { parts, files: [] } : parts;
    // só marca quem foi pedido: os outros nomes ficam na mensagem sem notificar
    return ch.send({ ...cenaEdit(o.color ?? BL_COLOR, c), allowedMentions: { users: (o.mentions ?? []).slice(0, 100), roles: o.roles ?? [] } }).catch((err) => (console.error("blue lock:", err), null));
  }

  async function publicar(ed: BlEdition) {
    const c = await anuncioCena(repo, ed);
    // ensaio não chama ninguém
    const msg = await post(ed, ed.data.test ? c : { ...c, parts: [...c.parts, text(chamadaEventos())] }, { roles: ed.data.test ? [] : CHAMADA_EVENTOS });
    if (msg && ed.channelId) B.setMessage(ed.id, ed.channelId, msg.id);
    return msg;
  }
  const refreshing = new Set<number>();
  /** Reescreve o anúncio (contagem, fase), no máximo a cada 3 s. */
  function atualizar(id: number) {
    if (refreshing.has(id)) return;
    refreshing.add(id);
    setTimeout(async () => {
      refreshing.delete(id);
      const ed = B.get(id);
      if (!ed?.channelId || !ed.messageId) return;
      const ch = await client.channels.fetch(ed.channelId).catch(() => null);
      const msg = ch?.isTextBased() ? await ch.messages.fetch(ed.messageId).catch(() => null) : null;
      const c = await anuncioCena(repo, ed);
      await msg?.edit({ ...cenaEdit(BL_COLOR, ed.data.test ? c : { ...c, parts: [...c.parts, text(chamadaEventos())] }), allowedMentions: { parse: [] } }).catch((err) => console.error("anúncio do blue lock:", err));
    }, 3000);
  }

  /** Regionais terminou: abre a próxima edição (ou espera a atual acabar). */
  async function convite() {
    if (pausa.eventosNovos) return;
    // só vale para Regionais que terminarem depois da estreia do Blue Lock (testes antigos não abrem edição)
    if (!repo.getSetting(BASE)) repo.setSetting(BASE, String(Math.max(0, ...repo.events.awaitingInvite().map((ev) => ev.id))));
    const evs = repo.events.awaitingInvite().filter((ev) => ev.id > Number(repo.getSetting(BASE)));
    if (!evs.length) return;
    const cur = B.active();
    // edição de verdade no meio da semana: o convite espera ela acabar
    if (cur && !cur.data.test && cur.status !== "inscricoes") return;
    const last = evs[0];
    // marca antes de publicar: se o bot cair no meio, não repete
    for (const ev of evs) repo.events.patchData(ev.id, (d) => (d.posted = { ...d.posted, convite: true }));
    if (cur && !cur.data.test) return;
    if (cur) {
      B.cancel(cur.id);
      await post(cur, noticeCard("Ensaio encerrado", "As inscrições da edição de verdade abriram.", "trofeu-bluelock"));
      atualizar(cur.id);
    }
    const r = B.create({ channelId: last.channelId && canalDeEventos(last.channelId), startDay: inicioPadrao(Date.now(), B.rehearsed()) });
    if (!r.ok) return console.error("blue lock:", r.error);
    const msg = await publicar(r.edition);
    console.log(`blue lock: edição #${r.edition.id} aberta depois do Regionais #${last.id}${msg ? "" : " (não consegui publicar)"}`);
  }

  /** Marca no banco que algo já foi postado; false = já tinha sido. */
  function umaVez(id: number, key: string): boolean {
    if (B.get(id)?.data.posted?.[key]) return false;
    B.patchData(id, (d) => (d.posted = { ...d.posted, [key]: true }));
    return true;
  }
  const FASE: Partial<Record<BlEdition["status"], BlStage[]>> = { entrada: ["entrada"], s1: ["s1a", "s1b"], prova: ["prova"], rivais: ["rivais"], s3: ["s3"], final: ["final"] };

  async function avisosDoDia(ed: BlEdition) {
    const now = Date.now();
    const T = ed.data.times;
    // 10h: a fala do Ego (o dia da entrada ainda está com as inscrições abertas)
    for (const s of ed.status === "inscricoes" ? (["entrada"] as BlStage[]) : FASE[ed.status] ?? []) {
      const t = T[s];
      // ensaio: os dois dias da 1ª Seleção abrem juntos, um aviso só
      if (s === "s1b" && dayKey(T.s1a.open) === dayKey(t.open)) continue;
      if (dayKey(t.open) === dayKey(now) && now < t.close && (localClock(now).hour >= MANHA || now >= t.open) && umaVez(ed.id, `manha:${s}`)) await post(ed, await manhaCena(ed, s));
      if (ed.status === "inscricoes" || now < t.open || now >= t.publish) continue;
      // a 3ª Seleção só tem os times depois do passo que abre o dia
      if (s === "s3" && !ed.data.s3?.formed) continue;
      if (umaVez(ed.id, `abriu:${s}`)) {
        const a = abriuScreen(repo, ed, s);
        if (s !== "prova" || a.mentions.length) await post(ed, a.parts, { mentions: a.mentions });
      }
      const ps = B.players(ed.id);
      if (s === "entrada" || s === "prova") {
        const faltam = ps.filter((p) => (s === "entrada" ? !p.data.pega?.length : !p.data.prova?.finished)).map((p) => p.discordId);
        if (now >= t.close - AVISO_MS && now < t.close && faltam.length && umaVez(ed.id, `aviso:${s}`)) {
          const a = ultimaChamadaScreen(faltam, t.close, s === "entrada" ? "Teste de Entrada" : "Prova dos 100");
          await post(ed, a.parts, { mentions: a.mentions });
        }
      } else {
        const ms = B.matches(ed.id).filter((m) => m.status === "agendada" && m.opensAt <= now && now >= m.deadline - AVISO_MS && now < m.deadline && B.humansIn(m).length);
        for (const limite of [...new Set(ms.map((m) => m.deadline))]) {
          const ids = [...new Set(ms.filter((m) => m.deadline === limite).flatMap((m) => B.humansIn(m)))];
          if (!umaVez(ed.id, `aviso:${ed.status}:${limite}`)) continue;
          const a = ultimaChamadaScreen(ids, limite, "sua partida ainda não começou");
          await post(ed, a.parts, { mentions: a.mentions });
        }
      }
    }
    // terça às 21h não muda de fase: só o ranking do dia
    if (ed.status === "s1" && now >= T.s1a.publish && now < T.s1b.open && umaVez(ed.id, "rank:s1a")) await post(ed, await rankingCena(repo, ed, "", "Depois de 3 rodadas"));
  }

  async function anunciar(ed0: BlEdition, step: BlStep, payout?: BlPayout[]) {
    const ed = B.get(ed0.id)!;
    atualizar(ed.id);
    const todos = B.players(ed.id).map((p) => p.discordId);
    if (step === "times") {
      await post(ed, await rankingCena(repo, ed, "", "Depois do Teste de Entrada"));
      for (const [b, c] of (await timesCenas(repo, ed)).entries()) await post(ed, c, { mentions: ed.data.groups![b].flatMap((t) => B.humansOf(ed.data.teams![t])) });
    } else if (step === "cortes" || step === "rivais_fim") {
      await post(ed, await rankingCena(repo, ed, "", step === "cortes" ? "Fim da 1ª Seleção" : "Fim da Batalha de Rivais"));
      await post(ed, cortesScreen(repo, ed, step === "cortes" ? "s1" : "rivais"), { mentions: todos });
      if (step === "rivais_fim") await post(ed, triosScreen(repo, ed, "3ª Seleção: as três duplas"));
    } else if (step === "trios") {
      await post(ed, await rankingCena(repo, ed, "", "Depois da Prova dos 100"));
      await post(ed, triosScreen(repo, ed), { mentions: Object.values(ed.data.teams!).flatMap((t) => B.humansOf(t)) });
    } else if (step === "s3_times") await post(ed, triosScreen(repo, ed, "3ª Seleção: times fechados"));
    else if (step === "wild_final") {
      const m = B.matches(ed.id).find((x) => x.phase === "wild" && x.round === 2)!;
      const ids = B.humansIn(m);
      await post(ed, [text(`## ${e("wild-card")} Final do Wild Card\n${ids.map((x) => `<@${x}>`).join(" ")}\nSó um volta. Começa até ${ts(m.deadline, "t")} (${ts(m.deadline, "R")}).`), row(btn("bl|-|jogar", "Jogar agora", { style: ButtonStyle.Success, icon: "bola" }))], { mentions: ids });
    } else if (step === "convocacao") {
      await post(ed, await rankingCena(repo, ed, "", "Antes da final"));
      await post(ed, await convocacaoCena(repo, ed), { mentions: ed.data.squad!.ids });
    } else if (step === "encerrado") {
      await post(ed, await fimCena(repo, ed, payout ?? []), { color: ed.data.win ? 0xf5c542 : BL_COLOR });
      await post(ed, await rankingCena(repo, ed, "", "Ranking final"));
    }
  }

  /** Resultados novos numa mensagem só (uma partida por mensagem viraria uma enxurrada). */
  async function resultados(ed: BlEdition) {
    const ms = B.unannounced(ed.id);
    if (!ms.length) return;
    for (const m of ms) B.markAnnounced(m.id);
    // a final sai no encerramento
    const list = ms.filter((m) => m.phase !== "final" && (m.phase === "wild" || B.humansIn(m).length));
    for (let i = 0; i < list.length; i += 15) await post(ed, resultadosScreen(repo, B.get(ed.id)!, list.slice(i, i + 15)));
  }
  async function roubos(ed: BlEdition) {
    const vs = (B.get(ed.id)?.data.votes ?? []).filter((v) => v.taken && !B.get(ed.id)?.data.posted?.[`roubo:${v.matchId}`]);
    // depois do corte os times já são outros: nome do roubado continua valendo
    if (vs.length && ed.status === "rivais") {
      B.patchData(ed.id, (d) => (d.posted = { ...d.posted, ...Object.fromEntries(vs.map((v) => [`roubo:${v.matchId}`, true])) }));
      await post(ed, roubosScreen(repo, ed, vs));
    }
  }
  /** Votação nova: chama só o time que venceu. */
  async function votacoes(ed: BlEdition) {
    for (const v of (ed.data.votes ?? []).filter((v) => !v.taken)) {
      const ids = B.humansOf(ed.data.teams![v.winner]);
      if (!ids.length || !umaVez(ed.id, `voto:${v.matchId}`)) continue;
      await post(ed, [text(`## ${e("trocar")} Vocês venceram: roubem alguém\n${ids.map((x) => `<@${x}>`).join(" ")}\nVotem até ${ts(v.until, "t")} (${ts(v.until, "R")}), aqui ou na Activity. Sem voto, vem a maior Nota.`), row(btn("bl|-|painel", "Votar", { style: ButtonStyle.Success, icon: "trocar" }))], { mentions: ids });
    }
  }

  /** O que cada pessoa já recebeu: só mexe em quem mudou. Ao ligar, confere todo mundo de novo. */
  const recebeu = new Map<string, string>();
  let entregando = false;
  let tentarEm = 0;
  /** Cargos da semana: segue o banco, então bot desligado, queda do Discord ou volta ao servidor se acertam sozinhos. */
  async function entregarCargos() {
    if (!cargos || entregando || Date.now() < tentarEm) return;
    entregando = true;
    try {
      const antiga = B.get(Number(repo.getSetting(COM_CARGOS) || 0));
      const ativa = B.active();
      const nova = ativa && ativa.status !== "inscricoes" ? ativa : null;
      // primeiro limpa a edição que acabou, depois entrega a seguinte
      const ed = antiga && antiga.id !== nova?.id ? antiga : nova;
      if (!ed) return;
      if (ed === nova && antiga?.id !== nova.id) repo.setSetting(COM_CARGOS, String(nova.id));
      const acabou = !!ed.endedAt;
      let faltou = false;
      for (const p of B.players(ed.id)) {
        const time = acabou || ed.status !== "s1" ? undefined : p.data.team;
        // ensaio só mexe em bloco e time; edição cancelada tira o cargo Blue Lock de quem ainda não terminou nenhuma
        const veterano = areaReached(repo.getCharacter(p.discordId)?.area ?? "regional", "liganeo");
        const etapa = ed.data.test ? "manter" : ed.status === "cancelado" && !veterano ? "tirar" : "dar";
        const alvo = `${ed.id}:${etapa}:${time ?? ""}`;
        if (recebeu.get(p.discordId) === alvo) continue;
        if ((await cargos.blueLock(p.discordId, time, etapa)) === "falhou") faltou = true;
        else recebeu.set(p.discordId, alvo);
      }
      if (faltou) tentarEm = Date.now() + 5 * 60_000;
      else if (acabou) repo.setSetting(COM_CARGOS, "");
    } finally {
      entregando = false;
    }
  }

  const tentouPublicar = new Set<number>();
  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await convite();
      void entregarCargos().catch((err) => console.error("cargos do blue lock:", err)); // uma pessoa por vez no Discord: não segura a semana
      const ed = B.active();
      if (!ed) return;
      // criada, mas sem anúncio (o clique da staff expirou, o bot caiu no meio): publica; uma tentativa por vez que o bot liga
      if (ed.status === "inscricoes" && ed.channelId && !ed.messageId && !tentouPublicar.has(ed.id)) {
        tentouPublicar.add(ed.id);
        await publicar(ed);
      }
      await avisosDoDia(ed);
      // no máximo três por vez: a simulação ocupa o processo do bot
      const due = B.dueForSim(ed.id);
      for (const m of due.slice(0, 3)) B.simulate(m);
      // ainda falta simular desta leva: os resultados saem juntos, na próxima volta
      if (due.length > 3) return;
      await resultados(ed);
      const r = B.advance(ed.id);
      if (r.step) {
        await roubos(ed);
        await anunciar(ed, r.step, r.payout);
      }
      const now = B.active();
      if (now?.status === "rivais") await votacoes(now);
    } finally {
      busy = false;
    }
  }
  /** Ação da staff: espera o relógio terminar o que estiver fazendo, para não anunciar duas vezes. */
  async function sozinho<T>(fn: () => Promise<T>): Promise<T> {
    for (let i = 0; busy && i < 100; i++) await new Promise((r) => setTimeout(r, 100));
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  }
  function start() {
    const run = () => void tick().catch((err) => console.error("blue lock:", err));
    setInterval(run, 10_000);
    run();
  }

  // ---------- comandos ----------

  const aviso = (md: string, color = BAD) => edit(card(color, [text(md)]));
  async function onCommand(i: ChatInputCommandInteraction) {
    if (i.commandName !== "bluelock" && !isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
    await adiar(i);
    if (i.commandName === "bluelock") {
      const ed = current();
      if (!ed) return i.editReply(aviso(`${e("trofeu-bluelock")} O Blue Lock abre quando os Jogos Regionais desta semana terminarem. Entra quem terminou um Regionais ou chegou ao nível ${BL_RULES.minLevel}.`, BL_COLOR));
      return mostrar(i, BL_COLOR, () => painelCena(repo, ed, i.user.id));
    }
    const sub = i.options.getSubcommand();
    const audit = (what: string, data: unknown) => repo.progress.audit(i.user.id, `bluelock-${what}`, null, data);
    if (sub === "status") return i.editReply(edit(card(BL_COLOR, admScreen(repo, current()))));
    if (sub === "criar") {
      const cur = B.active();
      if (cur) return i.editReply(aviso(`Já existe um Blue Lock em andamento (#${cur.id}, ${BL_STATUS_LABEL[cur.status]}). Use **/bluelockadm cancelar** antes.`));
      const test = !!i.options.getBoolean("ensaio");
      const raw = i.options.getString("dia");
      const dia = raw ? lerDia(raw) : test ? nextMonday(Date.now()) : inicioPadrao(Date.now(), B.rehearsed());
      if (!dia || dia <= dayKey()) return i.editReply(aviso("Use um dia no futuro, no formato **DD/MM** (ex.: 04/01)."));
      const ch = i.options.getChannel("canal")?.id ?? i.channelId;
      return i.editReply(
        edit(
          card(BL_COLOR, [
            text(`## ${e("trofeu-bluelock")} ${test ? "Abrir o ensaio do Blue Lock?" : "Publicar o Blue Lock?"}\nO anúncio sai em <#${ch}>${test ? ", sem marcar ninguém" : " e marca o Sem Clube e as academias"}.\n${e("calendario-evento")} Teste de Entrada em **${dia.slice(8)}/${dia.slice(5, 7)}**.${test ? "\n-# Ensaio: depois das inscrições, use **/bluelockadm abrir** para jogar a fase na hora e **avancar** para passar à próxima." : ""}`),
            row(btn(`bla|${i.user.id}|criar|${ch}|${dia}|${test ? 1 : 0}`, test ? "Abrir ensaio" : "Publicar", { style: ButtonStyle.Success, icon: "trofeu-bluelock" }), btn(`bla|${i.user.id}|x`, "Voltar")),
          ]),
        ),
      );
    }
    const ed = B.active();
    if (!ed) return i.editReply(aviso("Não há Blue Lock em andamento. Abra com **/bluelockadm criar**."));
    if (sub === "cancelar")
      return i.editReply(edit(card(BAD, [text(`## ${e("area-trancada")} Cancelar o Blue Lock #${ed.id}?\nAs partidas param e **ninguém recebe prêmio**.\n-# Não dá para desfazer.`), row(btn(`bla|${i.user.id}|cancelar|${ed.id}`, "Cancelar edição", { style: ButtonStyle.Danger }), btn(`bla|${i.user.id}|x`, "Voltar"))])));
    if (sub === "data") {
      const dia = lerDia(i.options.getString("dia", true));
      if (!dia) return i.editReply(aviso("Use o dia no formato **DD/MM** (ex.: 04/01)."));
      const r = B.reschedule(ed.id, dia);
      audit("data", { edition: ed.id, dia, ok: r.ok });
      if (!r.ok) return i.editReply(aviso(r.error));
      atualizar(ed.id);
      await i.editReply(aviso(`${e("calendario-evento")} Começa agora em ${ts(r.edition.data.times.entrada.open, "F")}. Anúncio atualizado.`, OK));
      const ids = B.players(ed.id).map((p) => p.discordId);
      await post(r.edition, [text(`## ${e("calendario-evento")} Nova data do Blue Lock\nO Teste de Entrada agora é ${ts(r.edition.data.times.entrada.open, "F")}. As inscrições continuam valendo.${ids.length ? `\n${ids.slice(0, 90).map((x) => `<@${x}>`).join(" ")}` : ""}`)], { mentions: ids });
      return;
    }
    const feito = await sozinho(async () => {
      if (sub === "abrir") {
        B.openNow(ed.id);
        audit("abrir", { edition: ed.id, status: ed.status });
        return `Fase **${BL_STATUS_LABEL[ed.status === "inscricoes" ? "entrada" : ed.status]}** aberta agora.`;
      }
      if (sub === "simular") {
        // sem gente nova na fila: uma rodada de rivais por vez, porque os times mudam depois do roubo
        const ms = B.dueForSim(ed.id, true).flatMap((m) => B.simulate(m) ?? []);
        audit("simular", { edition: ed.id, partidas: ms.map((m) => m.id) });
        await resultados(ed);
        return ms.length ? `**${ms.length}** partida(s) simulada(s). Resultados no canal.` : "Nada pendente para simular.";
      }
      const r = B.forceNext(ed.id);
      audit("avancar", { edition: ed.id, steps: r.steps, partidas: r.simulated.length });
      await resultados(ed);
      for (const s of r.steps) {
        await roubos(ed);
        await anunciar(ed, s, r.payout);
      }
      const depois = B.get(ed.id)!;
      return r.steps.length ? `${r.simulated.length ? `**${r.simulated.length}** partida(s) simulada(s). ` : ""}Agora: **${BL_STATUS_LABEL[depois.status]}**.` : "Há partida ao vivo rolando. Espere o apito final e tente de novo.";
    });
    await i.editReply(edit(card(OK, [text(`${e("escada")} ${feito}`)])));
    void tick().catch((err) => console.error("blue lock:", err));
  }

  async function onComponent(i: Comp) {
    const [cmd, owner, action, ...args] = i.customId.split("|");
    if (owner !== "-" && owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/bluelock** você mesmo."));
    const uid = i.user.id;
    if (cmd === "bla") {
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse painel."));
      await adiar(i);
      if (action === "criar") {
        const [ch, dia, test] = args;
        // junto com o relógio parado: senão ele também publicaria a edição recém-criada
        const { r, msg } = await sozinho(async () => {
          const r = B.create({ channelId: ch, startDay: dia, test: test === "1" });
          if (r.ok) tentouPublicar.add(r.edition.id);
          return { r, msg: r.ok ? await publicar(r.edition) : null };
        });
        if (!r.ok) return i.editReply(edit(card(BAD, noticeCard("Não deu", r.error, "area-trancada"))));
        repo.progress.audit(uid, "bluelock-criar", null, { edition: r.edition.id, ch, dia, test: test === "1" });
        return i.editReply(edit(card(msg ? OK : BAD, [text(`## ${e("trofeu-bluelock")} Blue Lock #${r.edition.id} ${msg ? "publicado" : "criado, mas não consegui postar"}\n${msg ? `Anúncio em <#${ch}>.` : `Confira a permissão do bot em <#${ch}>, cancele e tente outro canal.`}`)])));
      }
      if (action === "cancelar") {
        const id = Number(args[0]);
        const ok = B.cancel(id);
        repo.progress.audit(uid, "bluelock-cancelar", null, { edition: id, ok });
        await i.editReply(edit(card(ok ? OK : BAD, noticeCard(ok ? "Edição cancelada" : "Não deu", ok ? "Partidas paradas e anúncio atualizado." : "A edição já tinha acabado."))));
        if (ok) {
          atualizar(id);
          await post(B.get(id)!, noticeCard("Blue Lock cancelado", "A staff cancelou esta edição.", "area-trancada"), { color: BAD });
        }
        return;
      }
      return i.editReply(edit(card(BL_COLOR, noticeCard("Tudo bem", "Nada mudou.", "trofeu-bluelock"))));
    }
    if (action === "jogar") return i.launchActivity().catch(() => i.reply(notice(`${e("bola")} Não deu para abrir a Activity aqui. Use **/jogar** num canal de texto do servidor.`, BL_COLOR)));
    if (action === "regras") return mostrar(i, BL_COLOR, () => regrasCena());
    await adiar(i);
    const ed = current();
    if (!ed) return i.editReply(aviso("Não há Blue Lock agora.", BL_COLOR));
    const painel = (msg = "") => mostrar(i, BL_COLOR, () => painelCena(repo, B.get(ed.id)!, uid, msg));
    const feito = (r: { ok: true } | { ok: false; error: string }, msg: string) => painel(r.ok ? `${e("concluido")} ${msg}` : `${e("area-trancada")} ${r.error}`);
    const menu = i.isStringSelectMenu() ? i.values : [];
    switch (action) {
      case "painel":
        return painel();
      case "ranking":
        return mostrar(i, BL_COLOR, () => rankingCena(repo, ed, uid));
      case "tabela":
        return mostrar(i, BL_COLOR, () => ({ parts: tabelaScreen(repo, ed), files: [] }));
      case "funcao": {
        const role = menu[0] as BlRole;
        const r = B.join(ed.id, uid, role);
        if (r.ok) atualizar(ed.id);
        return feito(r, r.ok && r.changed ? `Agora você é **${LINEUP_LABEL[role]}**.` : `**Inscrição confirmada** como **${LINEUP_LABEL[role]}**.`);
      }
      case "sair": {
        const r = B.leave(ed.id, uid);
        if (r.ok) atualizar(ed.id);
        return feito(r, "Você saiu do Blue Lock. Dá para voltar enquanto as inscrições estiverem abertas.");
      }
      case "trio":
        return feito(B.setPrefs(ed.id, uid, menu), menu.length ? "Preferências salvas." : "Preferências apagadas.");
      case "dupla":
        return feito(B.setPair(ed.id, uid, menu[0]), "Escolha salva.");
      case "voto":
        return feito(B.vote(ed.id, uid, Number(args[0]), args[1], args[2] === "1"), "Voto registrado.");
    }
  }

  /** Voltou ao servidor sem cargo nenhum: a próxima passada entrega de novo. */
  const voltou = (uid: string) => void recebeu.delete(uid);
  return { commands: BLUELOCK_COMMANDS, voltou, onCommand, onComponent, start, tick, abrirPainel: (i: Comp) => mostrar(i, BL_COLOR, () => { const ed = current(); return ed ? painelCena(repo, ed, i.user.id) : { parts: [text("O Blue Lock ainda não abriu.")], files: [] }; }) };
}
export type BlueLock = ReturnType<typeof setupBlueLock>;
