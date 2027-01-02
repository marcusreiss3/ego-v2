// Eventos competitivos no bot: /evento (jogador), /marcar (capitão), /eventoadm (staff), botões do anúncio e o relógio que conduz o
// evento sozinho (fecha inscrições, chama as rodadas, simula ausências, publica resultados, cria semis e final,
// paga os prêmios). O convite do Blue Lock, no fim, sai por bluelock.ts. As partidas ao vivo rodam na Activity.

import { EVENT_RULES, LINEUP_TAG, getRegionalTeam } from "@ego/content";
import { atHourOn, dayKey, defaultSchedule, localClock, opensWeekly, slotProblem, type EventMatch, type EventRow, type Repo } from "@ego/db";
import { rosterSetup, shootout, simulateMatch } from "@ego/rules";
import {
  ApplicationCommandOptionType,
  AttachmentBuilder,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type StringSelectMenuInteraction,
} from "discord.js";
import {
  EVENT_COLOR,
  SPOT_STEP,
  LIVE_COLOR,
  adminStatusScreen,
  championScreen,
  lastCallScreen,
  noticeCard,
  rostersScreen,
  roundCallScreen,
  teamName,
  ts,
  pausaText,
} from "./event-screens";
import { championArt, scheduleArt } from "./event-art";
import { announceCena, groupsCena, joinCena, lineupCena, myEntryCena, phaseCena, resultCena, rulesCena, scheduleCena, spotsCena, tableCena } from "./event-cenas";
import { pausa } from "./pausa";
import type { ArtSpec } from "./event-screens";
import type { BlueLock } from "./bluelock";
import { CARGO_ESCOLA, CHAMADA_EVENTOS, SEM_CLUBE, type Cargos } from "./cargos";
import { isStaff } from "./staff";
import { BAD, ButtonStyle, OK, btn, card, cenaEdit, responder, e, edit, mostrar, notice, row, text, view, type Cena, type Part } from "./ui";


export const EVENT_COMMANDS: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  { name: "evento", description: "Jogos Regionais: sua inscrição, partida, escalação, tabela e agenda" },
  {
    name: "marcar",
    description: "[Capitão] Marca o seu time dos Jogos Regionais neste canal",
    options: [{ name: "mensagem", description: "Recado para o time (opcional)", type: ApplicationCommandOptionType.String, max_length: 500 }],
  },
  {
    name: "eventoadm",
    description: "[Staff] Eventos competitivos (Jogos Regionais)",
    options: [
      {
        name: "criar",
        description: "Força a criação dos Jogos Regionais e publica o anúncio com as inscrições",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "canal", description: "Canal do anúncio (padrão: este)", type: ApplicationCommandOptionType.Channel, channel_types: [ChannelType.GuildText, ChannelType.GuildAnnouncement] },
          { name: "inscricoes_min", description: "Minutos de inscrição (padrão: até 3h antes da 1ª rodada, no dia seguinte)", type: ApplicationCommandOptionType.Integer, min_value: 1, max_value: 20160 },
          { name: "primeira_partida_min", description: `Minutos até a 1ª rodada, em horário exato (sem janela)`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 10080 },
          { name: "intervalo_min", description: `Minutos entre rodadas, em horário exato (padrão: uma por dia)`, type: ApplicationCommandOptionType.Integer, min_value: 5, max_value: 1440 },
          { name: "hora_inicio", description: `Hora em que a sala abre a cada dia (padrão ${EVENT_RULES.defaults.startHour})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 22 },
          { name: "hora_limite", description: `Hora limite para a partida começar (padrão ${EVENT_RULES.defaults.endHour})`, type: ApplicationCommandOptionType.Integer, min_value: 1, max_value: 23 },
          { name: "diferenca_max", description: "Trava de balanceamento: diferença máxima entre escolas (0 = desligada, bots completam)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 5 },
        ],
      },
      { name: "avancar", description: "Força a continuação já: fecha inscrições, traz a próxima rodada para agora ou abre a próxima fase", type: ApplicationCommandOptionType.Subcommand },
      {
        name: "simular",
        description: "Simula partidas pendentes com as fichas (a IA joga por todos)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: "escopo",
            description: "O que simular",
            type: ApplicationCommandOptionType.String,
            choices: [
              { name: "Próxima rodada", value: "rodada" },
              { name: "Todas as agendadas da fase", value: "todas" },
              { name: "O evento inteiro até o campeão", value: "tudo" },
            ],
          },
        ],
      },
      {
        name: "data",
        description: "Muda o dia e a hora da 1ª rodada e avisa os jogadores no canal do evento",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "dia", description: "Dia da 1ª rodada (ex.: 22/12)", type: ApplicationCommandOptionType.String, required: true, min_length: 3, max_length: 10 },
          { name: "hora", description: `Hora da 1ª rodada (padrão: a hora de abertura atual, ${EVENT_RULES.defaults.startHour}h)`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 23 },
        ],
      },
      {
        name: "jogador",
        description: "Tira um inscrito ausente do evento em andamento ou põe outra pessoa no lugar, com confirmação",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "sai", description: "Quem sai da escola", type: ApplicationCommandOptionType.User, required: true },
          { name: "entra", description: "Quem fica com a vaga (vazio: um bot da escola)", type: ApplicationCommandOptionType.User },
        ],
      },
      { name: "status", description: "Situação do evento, partidas e próximo passo", type: ApplicationCommandOptionType.Subcommand },
      { name: "cancelar", description: "Cancela o evento em andamento (sem prêmios), com confirmação", type: ApplicationCommandOptionType.Subcommand },
    ],
  },
];

/** 🗞️・jornal: só notícia. Evento anunciado lá antes da mudança continua, mas as mensagens novas saem no canal de eventos. */
const JORNAL = "1511387438105235607";
/** Criação automática dos Regionais: toda segunda (EGO_TZ) a partir das 10h, no canal de eventos. */
const AUTO = {
  off: process.env.REGIONAIS_AUTO === "0",
  channel: process.env.REGIONAIS_CHANNEL || "1511156955094192261",
  hour: Number(process.env.REGIONAIS_AUTO_HORA ?? 10),
};

/** Canal das mensagens novas: o que foi anunciado no jornal continua no canal de eventos. */
export const canalDeEventos = (id: string) => (id === JORNAL ? AUTO.channel : id);

/** Espera entre duas marcações do mesmo time pelo capitão. */
const MARCAR_ESPERA_MS = 2 * 60_000;

/** Minutos em texto curto: "30 min", "24h", "1h30". */
const duracao = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`);

type Comp = ButtonInteraction | StringSelectMenuInteraction;

export function setupEvents(repo: Repo, client: Client, cargos: Cargos, blueLock?: Pick<BlueLock, "abrirPainel">) {
  const current = (): EventRow | null => repo.events.active() ?? repo.events.latest();

  // ---------- canal ----------

  /** Desenha a arte (cronograma, campeão) para anexar; se falhar, a mensagem sai sem a imagem. */
  async function render(art: ArtSpec | { file: string; png: () => Promise<Buffer> }): Promise<AttachmentBuilder | null> {
    try {
      const png = "png" in art ? await art.png() : await scheduleArt(art);
      return new AttachmentBuilder(png, { name: art.file });
    } catch (err) {
      console.error("arte do evento:", err);
      return null;
    }
  }

  /** Mensagem nova do evento. Só marca cargos (escolas, Sem Clube), nunca pessoas. O anúncio já publicado é editado onde está (`refreshAnnouncement`). */
  async function post(ev: EventRow, parts: Part[], color: number, opts: { roles?: string[]; art?: AttachmentBuilder | null; anexos?: AttachmentBuilder[] } = {}) {
    if (!ev.channelId) return null;
    const ch = await client.channels.fetch(canalDeEventos(ev.channelId)).catch(() => null);
    if (!ch || !ch.isSendable()) return null;
    // sem a arte, tira a galeria que apontava para ela (o Discord recusa anexo inexistente)
    const shown = opts.art === null ? parts.filter((p) => !JSON.stringify(p).includes("attachment://cronograma.webp") && !JSON.stringify(p).includes("attachment://campeao.png")) : parts;
    const files = [...(opts.art ? [opts.art] : []), ...(opts.anexos ?? [])];
    return ch
      .send({ ...edit(card(color, shown)), files, allowedMentions: { roles: opts.roles ?? [] } })
      .catch((err) => (console.error("evento:", err), null));
  }

  /** Reescreve o anúncio (contagem por escola, estado das inscrições). No máximo a cada 3 s. */
  const refreshTimers = new Map<number, NodeJS.Timeout>();
  function refreshAnnouncement(eventId: number) {
    if (refreshTimers.has(eventId)) return;
    refreshTimers.set(
      eventId,
      setTimeout(async () => {
        refreshTimers.delete(eventId);
        const ev = repo.events.get(eventId);
        if (!ev?.channelId || !ev.messageId) return;
        const ch = await client.channels.fetch(ev.channelId).catch(() => null);
        if (!ch?.isTextBased()) return;
        const msg = await ch.messages.fetch(ev.messageId).catch(() => null);
        await msg?.edit(cenaEdit(EVENT_COLOR, await announceCena(repo, ev))).catch((err) => console.error("anúncio do evento:", err));
      }, 3000),
    );
  }

  // ---------- simulação ----------

  /** Joga a partida inteira com a IA (cada escalado com a sua ficha) e grava o resultado. */
  function simulate(m: EventMatch): EventMatch | null {
    const stale = m.status === "jogando" && (m.startedAt ?? 0) + EVENT_RULES.staleMatchMs <= Date.now();
    if (m.status === "agendada" && !repo.events.claim(m.id)) return null;
    if (m.status === "jogando" && !stale) return null;
    if (m.status === "encerrada") return null;
    const sides = repo.events.sides(m);
    const s = simulateMatch(rosterSetup(EVENT_RULES.mode, { seed: `evento-${m.id}`, home: sides.home, away: sides.away }));
    const ko = m.stage === "semi" || m.stage === "final";
    const pens = ko && s.score.A === s.score.B ? shootout(s, `penaltis-${m.id}`) : null;
    const r = repo.events.finish(m.id, {
      scoreHome: s.score.A,
      scoreAway: s.score.B,
      pens: pens ? { home: pens.A, away: pens.B } : null,
      lines: repo.events.linesFrom(
        m,
        s.players.map((p) => ({ id: p.id, team: p.team, name: p.name, human: null, stats: p.stats })),
      ),
      simulated: true,
    });
    return r.ok ? r.match : null;
  }

  // ---------- relógio do evento ----------

  /** Publica o anúncio do evento recém-criado (marcando o Sem Clube e as academias) e guarda a mensagem para as edições. */
  async function publish(ev: EventRow) {
    const anuncio = await announceCena(repo, ev);
    const msg = await post(ev, anuncio.parts, EVENT_COLOR, { roles: CHAMADA_EVENTOS, anexos: anuncio.files });
    if (msg) repo.events.setMessage(ev.id, msg.channelId, msg.id);
    return msg;
  }

  /** Avisa no canal do evento que a 1ª rodada mudou: marca só cargos (antes do sorteio o Sem Clube e as escolas; depois, só as escolas). */
  async function announceReschedule(ev: EventRow, times: number[]) {
    refreshAnnouncement(ev.id);
    const escolas = Object.values(CARGO_ESCOLA);
    const roles = ev.status === "inscricoes" ? [SEM_CLUBE, ...escolas] : escolas;
    const janela = repo.events.windowMs(ev);
    const pausa = janela ? pausaText([...times, ...repo.events.plannedKnockout(ev.id).map((k) => k.at)]) : "";
    const linhas =
      ev.status === "inscricoes"
        ? `${e("bola")} 1ª rodada: **${ts(times[0], "F")}** (${ts(times[0], "R")})\n${e("calendario-evento")} Inscrições agora fecham ${ts(ev.closesAt, "f")} (${ts(ev.closesAt, "R")})`
        : times.map((t, k) => `${e("bola")} ${k + 1}ª rodada: **${ts(t, "F")}**`).join("\n") + `\n-# Depois, semifinais e final, uma fase por dia.${pausa ? ` ${pausa}.` : ""}`;
    const parts = [
      text(`## ${e("calendario-evento")} Mudança no cronograma — Jogos Regionais\nA 1ª rodada mudou de horário.\n\n${linhas}${janela ? `\n-# A sala abre nesse horário e a partida pode começar até ${duracao(janela / 60_000)} depois.` : ""} · horários no seu fuso`),
      text(roles.map((r) => `<@&${r}>`).join(" ")),
    ];
    return post(ev, parts, EVENT_COLOR, { roles });
  }

  /**
   * Jogos Regionais toda semana: na segunda a partir das 10h (fuso do servidor) o bot cria o evento com o calendário
   * padrão (1ª rodada na terça às 15h) e publica o anúncio. Uma vez por dia de abertura; pula se já houver evento
   * rolando. Segunda adiada (`EVENT_RULES.delayedOpenings`) abre no dia marcado.
   */
  async function autoWeekly() {
    if (AUTO.off || pausa.eventosNovos) return;
    const t = Date.now();
    const c = localClock(t);
    if (!opensWeekly(t) || c.hour < AUTO.hour) return;
    const key = `regionais_auto:${dayKey(t)}`;
    if (repo.getSetting(key)) return;
    const last = repo.events.latest();
    if (repo.events.active() || (last && dayKey(last.createdAt) === dayKey(t))) return void repo.setSetting(key, "pulado");
    // grava antes de publicar: se o bot cair no meio, não cria dois eventos
    repo.setSetting(key, "criando");
    const r = repo.events.create({ channelId: AUTO.channel });
    if (!r.ok) return void repo.setSetting(key, `erro: ${r.error}`);
    const msg = await publish(r.event);
    repo.setSetting(key, String(r.event.id));
    console.log(`regionais: evento #${r.event.id} criado sozinho${msg ? "" : ` (não consegui postar em #${AUTO.channel})`}`);
  }

  async function onClosed(ev: EventRow) {
    refreshAnnouncement(ev.id);
    const s = await groupsCena(repo, ev);
    await post(ev, s.parts, LIVE_COLOR, { anexos: s.files });
  }

  async function onAdvance(ev: EventRow, step: "semis" | "final" | "encerrado", payout?: Parameters<typeof championScreen>[2]) {
    const fresh = repo.events.get(ev.id)!;
    if (step === "encerrado") {
      const champ = fresh.data.champion ?? "";
      const final = repo.events.matches(fresh.id).find((m) => m.stage === "final");
      const finalTxt = final ? `Final: ${teamName(final.home)} ${final.scoreHome} × ${final.scoreAway} ${teamName(final.away)}${final.pensHome != null ? ` (${final.pensHome}×${final.pensAway} nos pênaltis)` : ""}` : undefined;
      const art = await render({ file: "campeao.png", png: () => championArt({ team: champ, final: finalTxt }) });
      await post(fresh, championScreen(repo, fresh, payout ?? []), getRegionalTeam(champ)?.color ?? EVENT_COLOR, { art });
      refreshAnnouncement(ev.id);
    } else {
      const s = await phaseCena(repo, fresh, step);
      await post(fresh, s.parts, EVENT_COLOR, { art: s.art ? await render(s.art) : undefined, anexos: s.files });
    }
  }

  let busy = false;
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await autoWeekly();
      let ev = repo.events.active();
      if (ev) {
        if (ev.status === "inscricoes" && Date.now() >= ev.closesAt) {
          if (repo.events.close(ev.id).ok) await onClosed(repo.events.get(ev.id)!);
          ev = repo.events.get(ev.id)!;
        }
        if (ev.status === "grupos" || ev.status === "mata") {
          // chamada da rodada: quando a sala abre
          const janela = repo.events.windowMs(ev);
          const pending = repo.events.matches(ev.id).filter((m) => m.status === "agendada");
          const times = [...new Set(pending.map((m) => m.scheduledAt))].filter((t) => t - (janela ? 0 : EVENT_RULES.roomOpensMs) <= Date.now() && !(ev!.data.pinged ?? []).includes(t));
          for (const t of times) {
            repo.events.patchData(ev.id, (d) => (d.pinged = [...(d.pinged ?? []), t]));
            const call = roundCallScreen(repo, ev, pending.filter((m) => m.scheduledAt === t));
            await post(ev, call.parts, LIVE_COLOR, { roles: call.roles, art: await render(call.art) });
          }
          for (const m of repo.events.dueForSim(ev.id)) simulate(m);
          // janela perto do fim: chama de novo quem ainda não jogou (só partidas com gente)
          if (janela > EVENT_RULES.lastCallMs) {
            const faltam = repo.events.matches(ev.id).filter((m) => {
              const falta = m.scheduledAt + janela - Date.now();
              return m.status === "agendada" && falta > 0 && falta <= EVENT_RULES.lastCallMs && !(ev!.data.reminded ?? []).includes(m.scheduledAt) && repo.events.humansIn(ev!.id, m.home) + repo.events.humansIn(ev!.id, m.away) > 0;
            });
            if (faltam.length) {
              const at = faltam[0].scheduledAt;
              repo.events.patchData(ev.id, (d) => (d.reminded = [...(d.reminded ?? []), at]));
              const s = lastCallScreen(repo, ev, faltam.filter((m) => m.scheduledAt === at));
              await post(ev, s.parts, LIVE_COLOR, { roles: s.roles });
            }
          }
          await announceResults(ev);
          const adv = repo.events.advance(ev.id);
          if (adv.step) await onAdvance(ev, adv.step, adv.payout);
        }
      }
    } finally {
      busy = false;
    }
  }

  async function announceResults(ev: EventRow) {
    for (const m of repo.events.unannounced(ev.id)) {
      repo.events.markAnnounced(m.id);
      const c = await resultCena(m, repo.events.bestOf(m));
      await post(ev, c.parts, getRegionalTeam(m.winner ?? "")?.color ?? LIVE_COLOR, { anexos: c.files });
    }
    // tabela depois de cada rodada de grupos completa
    const fresh = repo.events.get(ev.id)!;
    const groups = repo.events.matches(ev.id).filter((m) => m.stage === "A" || m.stage === "B");
    for (const round of [1, 2, 3]) {
      const list = groups.filter((m) => m.round === round);
      if (!list.length || list.some((m) => m.status !== "encerrada") || (fresh.data.tables ?? []).includes(round)) continue;
      repo.events.patchData(ev.id, (d) => (d.tables = [...(d.tables ?? []), round]));
      const c = await tableCena(repo, fresh);
      await post(fresh, c.parts, LIVE_COLOR, { anexos: c.files });
    }
  }

  /**
   * Troca única do anúncio quando a regra de vagas mudou (5 de linha + 1 só de goleiro): apaga o anúncio antigo e
   * os avisos de mudança de horário do bot, publica o anúncio novo (já com o horário atual, sem notificar de novo) e,
   * logo abaixo, o aviso da vaga de goleiro marcando o Sem Clube e as escolas. As inscrições ficam como estão.
   * Roda uma vez por evento (marca no banco antes de postar, para não repetir se o bot cair no meio).
   */
  async function republishForKeeperSlot() {
    const ev = repo.events.active();
    if (!ev || ev.status !== "inscricoes" || !ev.channelId) return;
    const key = `regionais_vaga_goleiro:${ev.id}`;
    if (repo.getSetting(key)) return;
    repo.setSetting(key, "publicando");
    const ch = await client.channels.fetch(ev.channelId).catch(() => null);
    if (!ch?.isTextBased() || !ch.isSendable()) return void repo.setSetting(key, "sem canal");
    const recent = await ch.messages.fetch({ limit: 50 }).catch(() => null);
    const velhas = [...(recent?.values() ?? [])].filter((m) => m.author.id === client.user?.id && (m.id === ev.messageId || JSON.stringify(m.components).includes("Mudança no cronograma")));
    for (const m of velhas) await m.delete().catch((err) => console.error("apagar aviso antigo dos Regionais:", err));
    if (ev.messageId && !velhas.some((m) => m.id === ev.messageId)) await ch.messages.delete(ev.messageId).catch(() => {});
    const anuncio = await announceCena(repo, ev);
    const msg = await post(ev, anuncio.parts, EVENT_COLOR, { anexos: anuncio.files });
    if (msg) repo.events.setMessage(ev.id, msg.channelId, msg.id);
    const roles = [SEM_CLUBE, ...Object.values(CARGO_ESCOLA)];
    const aviso = [
      text(
        `## ${e("trofeu-regional")} Vaga exclusiva de goleiro — Jogos Regionais
` +
          `Cada escola agora tem **${EVENT_RULES.teamMax} vagas**: **${EVENT_RULES.lineMax} de linha** e **${EVENT_RULES.keeperMax} só de goleiro**.

` +
          `${e("check-in")} O goleiro não ocupa mais uma vaga de linha: as escolas podem ter 5 na linha **e** um goleiro de verdade.
` +
          `${e("area-trancada")} A 6ª vaga é **exclusiva de goleiro**: jogador de linha não entra nela, e cada escola tem **um** goleiro.
` +
          `${e("chefe")} Quem já estava inscrito continua na escola, e o capitão segue o mesmo.
` +
          `${e("bola")} Vaga que sobrar, inclusive o gol, continua com os bots da escola.

` +
          `${e("calendario-evento")} 1ª rodada: **${ts(repo.events.firstRoundAt(ev), "F")}** · inscrições fecham ${ts(ev.closesAt, "f")} (${ts(ev.closesAt, "R")})
` +
          `-# Escolha ou troque de escola no anúncio acima · horários no seu fuso`,
      ),
      text(roles.map((r) => `<@&${r}>`).join(" ")),
    ];
    await post(ev, aviso, EVENT_COLOR, { roles });
    repo.setSetting(key, msg ? msg.id : "sem anúncio");
    console.log(`regionais: anúncio do evento #${ev.id} republicado com a vaga de goleiro (${velhas.length} mensagem(ns) antiga(s) apagada(s))`);
  }

  /**
   * Hiato de Natal: a mensagem dos grupos já publicada mostra as datas de antes da pausa de 24/12. Edita com as datas
   * novas, sem notificar ninguém. Roda uma vez por evento; se a edição falhar, tenta de novo quando o bot subir.
   */
  async function atualizarDatasDeNatal() {
    const ev = repo.events.active();
    if (!ev?.channelId || !ev.data.groups || dayKey(ev.createdAt) > "2026-12-25") return;
    const key = `regionais_vespera:${ev.id}`;
    if (repo.getSetting(key)) return;
    const ch = await client.channels.fetch(canalDeEventos(ev.channelId));
    if (!ch?.isTextBased()) return;
    const recentes = await ch.messages.fetch({ limit: 100 });
    const msg = recentes.find((m) => m.author.id === client.user?.id && m.createdTimestamp >= ev.createdAt && JSON.stringify(m.components).includes("ev|-|elencos"));
    if (!msg) return console.warn("regionais: mensagem dos grupos não encontrada para atualizar as datas de Natal");
    await msg.edit(cenaEdit(LIVE_COLOR, await groupsCena(repo, ev)));
    repo.setSetting(key, msg.id);
    console.log(`regionais: datas do evento #${ev.id} atualizadas com o hiato de Natal`);
  }

  function start() {
    void atualizarDatasDeNatal().catch((err) => console.error("datas de Natal dos Regionais:", err));
    void republishForKeeperSlot().catch((err) => console.error("republicar Regionais:", err));
    setInterval(() => void tick().catch((err) => console.error("evento:", err)), 10_000);
    void tick().catch((err) => console.error("evento:", err));
  }

  // ---------- /evento ----------

  async function onCommand(i: ChatInputCommandInteraction) {
    if (i.commandName === "evento") {
      const ev = current();
      if (!ev) return i.reply(notice(`${e("calendario-evento")} Nenhum evento agora. Fique de olho no canal de anúncios: os Jogos Regionais abrem a progressão.`, EVENT_COLOR));
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const s = await myEntryCena(repo, ev, i.user.id);
      return responder(i, s.color, s.cena);
    }
    if (i.commandName === "marcar") return onMarcar(i);
    if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
    return onAdmin(i);
  }

  /** Última marcação de cada time (`evento:escola`). */
  const marcados = new Map<string, number>();

  /** /marcar: o capitão da edição em andamento chama o cargo da própria escola no canal onde está. */
  async function onMarcar(i: ChatInputCommandInteraction) {
    const ev = repo.events.active();
    if (!ev) return i.reply(notice("Não há Jogos Regionais em andamento."));
    const t = repo.events.teams(ev.id).find((x) => x.captain?.discordId === i.user.id);
    if (!t) return i.reply(notice(`${e("area-trancada")} Só o **capitão** de uma escola nos Jogos Regionais pode marcar o time.`));
    // o bot escreve pelo capitão: vale a permissão dele no canal
    const escrever = i.channel?.isThread() ? PermissionFlagsBits.SendMessagesInThreads : PermissionFlagsBits.SendMessages;
    if (!i.memberPermissions?.has(escrever)) return i.reply(notice("Você não pode enviar mensagens neste canal."));
    const key = `${ev.id}:${t.team.id}`;
    const antes = marcados.get(key);
    if (antes && Date.now() - antes < MARCAR_ESPERA_MS) return i.reply(notice(`O time acabou de ser marcado. Dá para marcar de novo ${ts(antes + MARCAR_ESPERA_MS, "R")}.`));
    marcados.set(key, Date.now());
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const cargo = CARGO_ESCOLA[t.team.id];
    const recado = i.options.getString("mensagem")?.trim();
    const parts = [text(`## ${e(`escola-${t.team.id}`)} Chamada da ${t.team.name}\n${recado || "O capitão está chamando o time."}\n-# ${e("chefe")} Capitão <@${i.user.id}>`), text(`<@&${cargo}>`)];
    const ch = i.channel ?? (await client.channels.fetch(i.channelId).catch(() => null));
    // só o cargo da escola notifica: @everyone e outras menções no recado ficam mudas
    const msg = ch?.isSendable() ? await ch.send({ ...edit(card(t.team.color, parts)), allowedMentions: { roles: [cargo] } }).catch((err) => (console.error("marcar time:", err), null)) : null;
    if (!msg) {
      if (antes) marcados.set(key, antes);
      else marcados.delete(key);
      return i.editReply(edit(card(BAD, [text(`${e("area-trancada")} Não consegui enviar mensagem neste canal. Tente em outro.`)])));
    }
    return i.editReply(mostrarAviso(`${e("check-in")} **${t.team.name}** marcada.`));
  }

  /** Por que não dá para mexer agora no elenco de quem sai (null = dá). */
  function travaElenco(ev: EventRow | null, sai: string): string | null {
    if (!ev || (ev.status !== "grupos" && ev.status !== "mata")) return "A troca vale com o evento em andamento. Nas inscrições, a própria pessoa sai pelo **/evento**.";
    const entry = repo.events.entryOf(ev.id, sai);
    if (!entry) return `<@${sai}> não está em nenhuma escola deste evento.`;
    // com a bola rolando a partida já tem as fichas dela: trocar agora bagunçaria estatística e prêmio
    if (repo.events.matches(ev.id).some((m) => m.status === "jogando" && (m.home === entry.team || m.away === entry.team))) return `A **${teamName(entry.team)}** está em campo. Espere o apito final.`;
    return null;
  }

  const mostrarAviso = (md: string) => edit(card(OK, [text(md)]));

  async function onAdmin(i: ChatInputCommandInteraction) {
    const sub = i.options.getSubcommand();
    const staff = i.user.id;
    const audit = (action: string, data: unknown) => repo.progress.audit(staff, `evento-${action}`, null, data);
    if (sub === "status") return i.reply(view(card(EVENT_COLOR, adminStatusScreen(repo, repo.events.active() ?? repo.events.latest())), { ephemeral: true }));

    if (sub === "criar") {
      if (repo.events.active()) return i.reply(notice("Já existe um evento em andamento. Use **/eventoadm status**, **avancar** ou **cancelar**."));
      const ch = i.options.getChannel("canal")?.id ?? i.channelId;
      const D = EVENT_RULES.defaults;
      const regOpt = i.options.getInteger("inscricoes_min");
      const reg = regOpt ?? D.registrationMin;
      const firstOpt = i.options.getInteger("primeira_partida_min");
      const gapOpt = i.options.getInteger("intervalo_min");
      const h1 = i.options.getInteger("hora_inicio");
      const h2 = i.options.getInteger("hora_limite");
      const first = firstOpt ?? D.firstMatchMin;
      const gap = gapOpt ?? D.roundGapMin;
      // janela diária é o padrão; espera ou intervalo próprios (sem hora) voltam ao horário exato
      const exato = h1 == null && h2 == null && (firstOpt != null || gapOpt != null);
      const [ini, fim] = exato ? [-1, -1] : [h1 ?? D.startHour, h2 ?? D.endHour];
      if (!exato && gap !== 24 * 60) return i.reply(notice("A janela de horário só funciona com uma rodada por dia. Tire **intervalo_min** ou as horas."));
      if (!exato && fim <= ini) return i.reply(notice("A **hora_limite** precisa ser depois da **hora_inicio**."));
      const diff = i.options.getInteger("diferenca_max") ?? D.maxDiff;
      // sem tempos próprios: 1ª rodada no dia seguinte, na hora da janela
      const plano = !exato && regOpt == null && firstOpt == null ? defaultSchedule(Date.now(), ini) : null;
      const closes = plano?.closesAt ?? Date.now() + reg * 60_000;
      const md =
        `## ${e("trofeu-regional")} Publicar os Jogos Regionais?\n-# Confira antes: o anúncio sai em <#${ch}> para todo mundo\n` +
        `${e("calendario-evento")} Inscrições até ${ts(closes, "f")} (${ts(closes, "R")})\n` +
        (plano ? `${e("bola")} 1ª rodada: **${ts(plano.firstAt, "F")}**\n` : "") +
        `${e("apito")} ${exato ? `1ª rodada **${duracao(first)}** depois · rodadas a cada **${duracao(gap)}**` : `Uma rodada por dia, das **${ini}h** às **${fim}h** (começa quando a maioria de cada escola aceitar)`} · 5 rodadas no total (3 de grupos, semifinais, final), todas no cronograma desde o sorteio\n` +
        `${e("area-trancada")} Trava de balanceamento: **${diff ? `diferença máx. ${diff}` : "desligada (bots completam)"}**`;
      return i.reply(
        view(card(EVENT_COLOR, [text(md), row(btn(`eva|${staff}|criar|${ch}|${regOpt ?? -1}|${firstOpt ?? -1}|${gap}|${diff}|${ini}|${fim}`, "Publicar evento", { style: ButtonStyle.Success, icon: "trofeu-regional" }), btn(`eva|${staff}|x`, "Cancelar"))]), { ephemeral: true }),
      );
    }

    const ev = repo.events.active() ?? repo.events.latest();
    if (!ev) return i.reply(notice("Nenhum evento. Crie com **/eventoadm criar**."));

    if (sub === "data") {
      const cur = repo.events.active();
      if (!cur) return i.reply(notice("Não há evento em andamento."));
      const m = i.options.getString("dia", true).trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
      if (!m) return i.reply(notice("Use o dia no formato **DD/MM** (ex.: 22/12)."));
      const hoje = dayKey();
      let ano = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : Number(hoje.slice(0, 4));
      const dia = (a: number) => `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
      if (!m[3] && dia(ano) < hoje) ano++; // dezembro → janeiro
      if (Number.isNaN(Date.parse(`${dia(ano)}T00:00:00Z`)) || Number(m[2]) > 12) return i.reply(notice("Dia inválido."));
      const hora = i.options.getInteger("hora") ?? cur.cfg.startHour ?? EVENT_RULES.defaults.startHour;
      const r = repo.events.reschedule(cur.id, atHourOn(dia(ano), hora));
      audit("data", { event: cur.id, dia: dia(ano), hora, ok: r.ok });
      if (!r.ok) return i.reply(notice(`${e("area-trancada")} ${r.error}`));
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const sent = await announceReschedule(r.event, r.times);
      void tick();
      return i.editReply(
        mostrarAviso(`${e("calendario-evento")} 1ª rodada agora é ${ts(r.times[0], "F")}.${r.event.status === "inscricoes" ? ` Inscrições fecham ${ts(r.event.closesAt, "f")}.` : ""}\n-# ${sent ? "Jogadores avisados no canal do evento e anúncio atualizado." : "Não consegui avisar no canal do evento (permissão?)."}`),
      );
    }

    if (sub === "jogador") {
      const sai = i.options.getUser("sai", true).id, entra = i.options.getUser("entra")?.id ?? null;
      const trava = travaElenco(ev, sai);
      if (trava) return i.reply(notice(`${e("area-trancada")} ${trava}`));
      const escola = teamName(repo.events.entryOf(ev.id, sai)!.team);
      const efeito = entra ? `<@${entra}> fica com a vaga e a posição na escalação.` : "Um **bot da escola** fica com a vaga até o capitão mexer na escalação.";
      return i.reply(
        view(
          card(BAD, [
            text(`## ${e("area-trancada")} Tirar <@${sai}> da ${escola}?\n${efeito}\nSe quem sai é o capitão, a capitania passa para o próximo inscrito.\n-# Ninguém é avisado no canal.`),
            row(btn(`eva|${staff}|jogador1|${ev.id}|${sai}|${entra ?? "-"}`, entra ? "Trocar jogador" : "Tirar jogador", { style: ButtonStyle.Danger }), btn(`eva|${staff}|x`, "Voltar")),
          ]),
          { ephemeral: true },
        ),
      );
    }

    if (sub === "cancelar") {
      if (!repo.events.active()) return i.reply(notice("Não há evento em andamento para cancelar."));
      return i.reply(
        view(
          card(BAD, [
            text(`## ${e("area-trancada")} Cancelar os Jogos Regionais #${ev.id}?\nAs partidas param, **ninguém recebe prêmio** e o anúncio vira "cancelado".\n-# Não dá para desfazer.`),
            row(btn(`eva|${staff}|cancelar1|${ev.id}`, "Cancelar evento", { style: ButtonStyle.Danger }), btn(`eva|${staff}|x`, "Voltar")),
          ]),
          { ephemeral: true },
        ),
      );
    }

    if (sub === "avancar") {
      const r = repo.events.forceNext(ev.id);
      audit("avancar", { event: ev.id, what: r.what });
      const msg =
        r.what === "fechou"
          ? "Inscrições encerradas agora. Grupos e agenda publicados."
          : r.what === "antecipou"
            ? `Próxima rodada antecipada para ${ts(r.at!, "t")} (${ts(r.at!, "R")}); ${repo.events.windowMs(ev) ? "as seguintes continuam nos horários delas" : "as seguintes andaram junto"}. A sala abre nesse horário.`
            : r.what === "avancou"
              ? r.step === "semis"
                ? "Fase de grupos fechada: semifinais criadas."
                : r.step === "final"
                  ? "Semifinais fechadas: final criada."
                  : "Final concluída: evento encerrado e prêmios pagos."
              : r.what === "convite"
                ? "Convite da próxima etapa liberado agora."
                : r.at
                  ? `A próxima rodada já é ${ts(r.at, "R")}. Para não esperar, use **/eventoadm simular**.`
                  : "Nada para avançar: há partidas rolando ao vivo. Espere o apito final ou simule.";
      if (r.what === "fechou") await onClosed(repo.events.get(ev.id)!);
      if (r.what === "avancou" && r.step) await onAdvance(ev, r.step, r.payout);
      await i.reply(notice(`${e("escada")} ${msg}`, OK));
      void tick();
      return;
    }

    if (sub === "simular") {
      const escopo = (i.options.getString("escopo") ?? "rodada") as "rodada" | "todas" | "tudo";
      if (ev.status === "inscricoes") return i.reply(notice("As inscrições ainda estão abertas. Use **/eventoadm avancar** para fechar e sortear."));
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const done: EventMatch[] = [];
      const run = (scope: "rodada" | "todas") => {
        for (const m of repo.events.dueForSim(ev.id, scope)) {
          const r = simulate(m);
          if (r) done.push(r);
        }
      };
      if (escopo === "tudo") {
        for (let guard = 0; guard < 6; guard++) {
          run("todas");
          await announceResults(ev);
          const adv = repo.events.advance(ev.id);
          if (adv.step) await onAdvance(ev, adv.step, adv.payout);
          if (!adv.step || adv.step === "encerrado") break;
        }
      } else run(escopo);
      audit("simular", { event: ev.id, escopo, partidas: done.map((m) => m.id) });
      await announceResults(ev);
      const adv = repo.events.advance(ev.id);
      if (adv.step) await onAdvance(ev, adv.step, adv.payout);
      const lines = done.map((m) => `${teamName(m.home)} **${m.scoreHome}×${m.scoreAway}** ${teamName(m.away)}${m.pensHome != null ? ` (${m.pensHome}×${m.pensAway} pên.)` : ""}`);
      const live = repo.events.matches(ev.id).filter((m) => m.status === "jogando").length;
      await i.editReply(
        edit(card(OK, [text(`## ${e("apito")} ${done.length} partida(s) simulada(s)\n${lines.join("\n").slice(0, 3000) || "-# Nada pendente para simular."}${live ? `\n-# ${live} partida(s) ao vivo não foram tocadas.` : ""}\n-# Resultados e tabela publicados no canal do evento.`)])),
      );
      void tick();
      return;
    }
  }

  // ---------- botões e menus ----------

  async function onComponent(i: Comp) {
    const [cmd, owner, action, ...args] = i.customId.split("|");
    if (owner !== "-" && owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/evento** você mesmo."));
    const uid = i.user.id;
    if (cmd === "eva") return onAdminComponent(i, action, args);
    const ev = current();
    if (!ev) return i.reply(notice("Esse evento não existe mais."));
    const ephemeral = i.message.flags.has(MessageFlags.Ephemeral);
    /** Adia e mostra a cena: no lugar em painel privado, nova mensagem privada a partir do canal. */
    const show = async (p: () => Promise<{ cena: Cena; color: number }>) => {
      await (ephemeral ? i.deferUpdate() : i.deferReply({ flags: MessageFlags.Ephemeral }));
      const s = await p();
      return responder(i, s.color, s.cena);
    };

    switch (action) {
      case "jogar":
        return i.launchActivity().catch(() => i.reply(notice(`${e("bola")} Não deu para abrir a Activity aqui. Use **/jogar** num canal de texto do servidor.`, EVENT_COLOR)));
      case "regras":
        return mostrar(i, EVENT_COLOR, () => rulesCena());
      case "tabela":
        return mostrar(i, LIVE_COLOR, () => tableCena(repo, ev));
      case "agenda":
        return mostrar(i, LIVE_COLOR, () => scheduleCena(repo, ev));
      case "elencos":
        return mostrar(i, LIVE_COLOR, async () => ({ parts: rostersScreen(repo, ev), files: [] }));
      case "minha":
        return show(() => myEntryCena(repo, ev, uid));
      // convites antigos tinham o botão de pré-inscrição: agora ele abre o painel do Blue Lock
      case "interesse":
        return blueLock?.abrirPainel(i);
      case "pick": {
        if (!i.isStringSelectMenu()) return;
        if (ev.status !== "inscricoes") return i.reply(notice("As inscrições já fecharam."));
        if (!repo.getCharacter(uid)) return i.reply(notice(`${e("check-in")} Você precisa de uma ficha aprovada para se inscrever. Use **/ficha**.`, EVENT_COLOR));
        const t = repo.events.teams(ev.id).find((x) => x.team.id === i.values[0])!;
        const cur = repo.events.entryOf(ev.id, uid);
        if (cur?.team === t.team.id) return i.reply(notice(`Você já está na **${t.team.name}**.`, EVENT_COLOR));
        const vaga = slotProblem(t, repo.getCharacter(uid)!.position);
        if (vaga || t.locked) return i.reply(notice(`${e("area-trancada")} A **${t.team.name}** ${vaga ?? "está travada pelo balanceamento"}. Escolha outra escola.`));
        const wasCaptain = !!cur && repo.events.teams(ev.id).find((x) => x.team.id === cur.team)?.captain?.discordId === uid;
        // o menu do anúncio fica como estava (sem seleção marcada)
        return mostrar(i, t.team.color, () => joinCena(uid, t, cur, wasCaptain));
      }
      case "ok": {
        const r = repo.events.join(ev.id, uid, args[0]);
        if (!r.ok) return i.update(edit(card(BAD, noticeCard("Inscrição não feita", r.error, "area-trancada"))));
        refreshAnnouncement(ev.id);
        void cargos.escola(uid, args[0]);
        return show(() => myEntryCena(repo, ev, uid, `${e("check-in")} **Inscrição confirmada${r.captain ? " · você é o capitão!" : ""}**`));
      }
      case "x":
        return i.update(edit(card(EVENT_COLOR, noticeCard("Tudo bem", "Nada mudou. Quando quiser, escolha uma escola no anúncio.", "calendario-evento"))));
      case "sair": {
        const entry = repo.events.entryOf(ev.id, uid);
        if (!entry) return show(() => myEntryCena(repo, ev, uid));
        return i.update(
          edit(
            card(BAD, [
              text(`## ${e("area-trancada")} Sair da ${teamName(entry.team)}?\nVocê perde a vaga${repo.events.teams(ev.id).find((t) => t.team.id === entry.team)?.captain?.discordId === uid ? " e a capitania passa para o próximo inscrito" : ""}.\n-# Dá para se inscrever de novo enquanto as inscrições estiverem abertas.`),
              row(btn(`ev|${uid}|sair1`, "Sair da escola", { style: ButtonStyle.Danger }), btn(`ev|${uid}|minha`, "Voltar")),
            ]),
          ),
        );
      }
      case "sair1": {
        const r = repo.events.leave(ev.id, uid);
        if (r.ok) {
          refreshAnnouncement(ev.id);
          void cargos.escola(uid, null);
        }
        const body = r.ok ? `Você saiu da **${teamName(r.team)}**.${r.newCaptain ? ` ${r.newCaptain.name} agora é o capitão.` : ""}` : r.error;
        return i.update(edit(card(r.ok ? OK : BAD, noticeCard(r.ok ? "Inscrição cancelada" : "Não deu", body))));
      }
      case "esc": {
        if (!repo.events.entryOf(ev.id, uid)) return i.reply(notice("Você não está inscrito."));
        return show(async () => (await lineupCena(repo, ev, uid))!);
      }
      case "pos": {
        if (!i.isStringSelectMenu()) return;
        const entry = repo.events.entryOf(ev.id, uid);
        if (!entry) return i.reply(notice("Você não está inscrito."));
        const v = i.values[0];
        const r = repo.events.setLineup(ev.id, entry.team, args[0], v === "-" ? null : v, uid, isStaff(i));
        return show(async () => (await lineupCena(repo, ev, uid, r.ok ? `${e("check-in")} Escalação salva.` : `${e("area-trancada")} ${r.error}`))!);
      }
      case "campo":
      case "mv":
      case "forma": {
        const entry = repo.events.entryOf(ev.id, uid);
        if (!entry) return i.reply(notice("Você não está inscrito."));
        const slot = args[0];
        const at = repo.events.spotsOf(ev.id, entry.team)[slot];
        if (!at) return i.reply(notice("Posição inválida."));
        let msg = "";
        if (action === "mv") {
          const [dx, dy] = SPOT_STEP[args[1]] ?? [0, 0];
          const r = repo.events.setSpot(ev.id, entry.team, slot, { x: at.x + dx, y: at.y + dy }, uid, isStaff(i));
          msg = !r.ok ? `${e("area-trancada")} ${r.error}` : r.swapped ? `${e("check-in")} ${LINEUP_TAG[slot]} trocou de lugar com ${LINEUP_TAG[r.swapped]}.` : "";
        } else if (action === "forma") {
          if (!i.isStringSelectMenu()) return;
          const r = repo.events.setSpotPreset(ev.id, entry.team, i.values[0], uid, isStaff(i));
          msg = r.ok ? `${e("check-in")} Formação aplicada.` : `${e("area-trancada")} ${r.error}`;
        }
        return show(async () => (await spotsCena(repo, ev, uid, slot, msg))!);
      }
    }
  }

  async function onAdminComponent(i: Comp, action: string, args: string[]) {
    if (!isStaff(i)) return i.reply(notice("Só a staff."));
    if (action === "x") return i.update(edit(card(EVENT_COLOR, noticeCard("Nada feito", "Comando cancelado.", "calendario-evento"))));
    if (action === "criar") {
      const [ch, reg, first, gap, diff, ini, fim] = args;
      const janela = Number(ini) >= 0 ? { startHour: Number(ini), endHour: Number(fim) } : {};
      const opt = (v: string) => (Number(v) >= 0 ? Number(v) : undefined);
      const r = repo.events.create({ channelId: ch, registrationMin: opt(reg), firstMatchMin: opt(first), roundGapMin: Number(gap), maxDiff: Number(diff), ...janela });
      if (!r.ok) return i.update(edit(card(BAD, noticeCard("Não deu", r.error, "area-trancada"))));
      repo.progress.audit(i.user.id, "evento-criar", null, { event: r.event.id, channel: ch, reg, first, gap, diff, ...janela });
      await i.deferUpdate();
      const msg = await publish(r.event);
      return i.editReply(
        edit(
          card(OK, [
            text(
              `## ${e("trofeu-regional")} Jogos Regionais #${r.event.id} publicados\n${msg ? `Anúncio em <#${msg.channelId}>.` : `${e("area-trancada")} Não consegui postar em <#${ch}> (permissão?). O evento existe; use **/eventoadm cancelar** e tente outro canal.`}\n-# Inscrições fecham ${ts(r.event.closesAt, "R")}. **/eventoadm avancar** fecha antes.`,
            ),
          ]),
        ),
      );
    }
    if (action === "jogador1") {
      const id = Number(args[0]), sai = args[1], entra = args[2] === "-" ? null : args[2];
      const trava = travaElenco(repo.events.get(id), sai);
      const r = trava ? { ok: false as const, error: trava } : entra ? repo.events.replacePlayer(id, sai, entra) : repo.events.removePlayer(id, sai);
      repo.progress.audit(i.user.id, "evento-jogador", sai, { event: id, entra, ok: r.ok });
      if (!r.ok) return i.update(edit(card(BAD, noticeCard("Não deu", r.error, "area-trancada"))));
      refreshAnnouncement(id);
      void cargos.escola(sai, null);
      if (entra) void cargos.escola(entra, r.team);
      return i.update(edit(card(OK, noticeCard(entra ? "Jogador trocado" : "Jogador retirado", `<@${sai}> saiu da **${teamName(r.team)}**.${entra ? ` <@${entra}> entrou na vaga.` : ""}\nCapitania: ${r.captain ? `<@${r.captain.discordId}>` : "vaga"}.`, "check-in"))));
    }
    if (action === "cancelar1") {
      const id = Number(args[0]);
      const ok = repo.events.cancel(id);
      repo.progress.audit(i.user.id, "evento-cancelar", null, { event: id, ok });
      if (ok) {
        refreshAnnouncement(id);
        const ev = repo.events.get(id)!;
        await post(ev, noticeCard("Jogos Regionais cancelados", "A staff cancelou o evento. Fique de olho: um novo anúncio sai em breve.", "area-trancada"), BAD);
      }
      return i.update(edit(card(ok ? OK : BAD, noticeCard(ok ? "Evento cancelado" : "Não deu", ok ? "Partidas paradas e anúncio atualizado." : "O evento já tinha acabado."))));
    }
  }

  return { commands: EVENT_COMMANDS, onCommand, onComponent, start, tick };
}
