// /passe: o mesmo Passe de Batalha do portal (Perfil → Passe de Batalha). Lê e grava pelo repo.pass, então nível,
// compra do premium e resgates são os mesmos no site e no Discord (e nada é entregue duas vezes).
// /passeadm: a staff monta a temporada (rascunho), as recompensas, publica e ajusta o XP de cada atividade.

import {
  PASS_LEVELS,
  PASS_REWARD_ICON,
  PASS_REWARD_TYPES,
  PASS_XP_LABEL,
  compactLevels,
  parseZoned,
  passRewardLabel,
  type PassReward,
  type PassTrack,
  type PassXpConfig,
} from "@ego/content";
import { timeZone, type PassLevelView, type PassView, type Repo, type SeasonRow } from "@ego/db";
import {
  ApplicationCommandOptionType,
  ButtonBuilder,
  ButtonStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type StringSelectMenuInteraction,
} from "discord.js";
import { publicBase } from "./guides";
import { PASSE_POR_PAGINA as N, faixaArt, passeArt } from "./art/telas";
import { BAD, OK, bar, btn, comArte, e, emo, emojiUrl, mostrar, notice, num, ou, row, section, sep, text, type Cena, type Part } from "./ui";

export const PASS_COLOR = 0x7c5cff;
const pid = (owner: string, action: string, ...args: (string | number)[]) => ["bp", owner, action, ...args].join("|");
const ts = (ms: number, f: "R" | "f" = "R") => `<t:${Math.floor(ms / 1000)}:${f}>`;

/** Link pessoal para o portal (login de uso único) numa aba. */
function siteButton(repo: Repo, uid: string, aba: "passe" | "shards", label: string): ButtonBuilder | null {
  const base = publicBase(repo);
  if (!base) return null;
  const b = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(`${base}/site/entrar?t=${repo.createLoginToken(uid)}&aba=${aba}`).setLabel(label);
  const em = emo("passe-temporada");
  if (em) b.setEmoji(em);
  return b;
}

const STATE_MARK: Record<PassLevelView["free"]["state"], string> = { resgatado: "✅", disponivel: "🎁", bloqueado: "🔒", premium: "💜🔒", vazio: "", expirado: "⌛" };

function cell(c: PassLevelView["free"]) {
  if (!c.reward) return "—";
  return `${e(PASS_REWARD_ICON[c.reward.type])} ${c.label} ${STATE_MARK[c.state]}`.trim();
}

// ---------- telas ----------

const ULTIMA = Math.ceil(PASS_LEVELS / N) - 1;
/** Página pedida (ou a do nível atual), sem sair da trilha. */
const paginaDe = (nivel: number, page?: number) => Math.max(0, Math.min(ULTIMA, page ?? Math.floor((nivel - 1) / N)));

/** Passe com a trilha desenhada (uma fileira de níveis por página). */
export function passScene(repo: Repo, uid: string, page?: number, msg = ""): Promise<Cena> {
  const v = repo.pass.view(uid);
  const pg = paginaDe(v.level, page);
  const draw = () => (v.season ? passeArt(v, pg) : faixaArt({ icone: "passe-temporada", rotulo: "Passe de Batalha", titulo: v.next?.name ?? "Entre temporadas", resumo: v.next ? "A próxima temporada já tem data." : "Nenhuma temporada ativa agora.", cor: "#7C5CFF", cenario: "bg-passe" }));
  return comArte("passe", v.season ? `${v.season.name}: nível ${v.level} de 50, níveis ${pg * N + 1} a ${(pg + 1) * N}` : "Passe de Batalha sem temporada ativa", draw, (art) => passScreen(repo, uid, pg, msg, art));
}

export function passScreen(repo: Repo, uid: string, page?: number, msg = "", art?: Part): Part[] {
  const v = repo.pass.view(uid);
  if (!v.season && art) return [art, ...(v.next ? [text(`**${v.next.name}** começa ${ts(v.next.startsAt)}.`)] : []), ...(msg ? [text(msg)] : [])];
  if (!v.season)
    return [
      section(`## ${e("passe-temporada")} Passe de Batalha\nNenhuma temporada ativa agora.${v.next ? `\n**${v.next.name}** começa ${ts(v.next.startsAt)}.` : ""}`, emojiUrl("passe-temporada")),
      ...(msg ? [text(msg)] : []),
    ];
  const s = v.season;
  const pg = paginaDe(v.level, page);
  const total = v.claimable.free + v.claimable.premium;
  const parts: Part[] = art ? [art] : [
    section(
      `## ${e("passe-temporada")} Passe de Batalha · ${s.name}\n${s.phase === "ativa" ? `Termina ${ts(s.endsAt)}` : `Encerrada · resgate até ${ts(s.claimUntil, "f")}`} · ${v.premium ? "💜 **Premium ativo**" : "Trilha gratuita"}\n**Nível ${v.level}**/50 ${v.max ? "· completo!" : `· ${num(v.into)}/${num(v.need)} XP`}\n${bar(v.max ? 1 : v.into, v.max ? 1 : v.need, 14)}`,
      emojiUrl("passe-temporada"),
    ),
  ];
  if (msg) parts.push(text(msg));
  parts.push(text((art ? `${s.phase === "ativa" ? `Termina ${ts(s.endsAt)}` : `Encerrada · resgate até ${ts(s.claimUntil, "f")}`}\n` : "") + (total ? `${ou("presente", "🎁")} **${total}** recompensa${total > 1 ? "s" : ""} para resgatar (gratuita ${v.claimable.free} · premium ${v.claimable.premium})` : `-# Nada para resgatar agora.${!v.premium && v.premiumUnlockNow ? ` ${v.premiumUnlockNow} recompensa(s) premium esperando o Premium.` : ""}`)));
  if (!art) parts.push(sep());
  const lines = v.levels.slice(pg * N, (pg + 1) * N).map((l) => `${l.level === v.level ? "▶ " : ""}**${l.level}** · ${cell(l.free)} │ 💜 ${cell(l.premium)}`);
  if (art) parts.push(text("-# Borda dourada = pronto para resgatar"));
  else parts.push(text(`### Níveis ${pg * N + 1}–${(pg + 1) * N}\n${lines.join("\n")}\n-# ✅ resgatado · 🎁 disponível · 🔒 bloqueado · 💜🔒 precisa do Premium`));
  parts.push(
    row(
      btn(pid(uid, "pag", pg - 1, "a"), "Anterior", { icon: "anterior", disabled: pg === 0 }),
      btn(pid(uid, "pag", pg, "x"), `${pg * N + 1}–${(pg + 1) * N}`, { disabled: true }),
      btn(pid(uid, "pag", pg + 1, "b"), "Próximos", { icon: "proxima", disabled: pg === ULTIMA }),
      btn(pid(uid, "pag", paginaDe(v.level), "c"), "Meu nível", { icon: "xp", disabled: pg === paginaDe(v.level) }),
    ),
  );
  const actions: ButtonBuilder[] = [];
  if (total) actions.push(btn(pid(uid, "resgatar", pg), "Resgatar tudo", { style: ButtonStyle.Success, icon: "bau" }));
  if (v.canBuy) actions.push(btn(pid(uid, "premium", pg), `Ativar Premium · ${num(s.premiumPrice)}`, { style: ButtonStyle.Primary, icon: "moeda-premium" }));
  const site = siteButton(repo, uid, "passe", "Abrir no site");
  if (site) actions.push(site);
  if (actions.length) parts.push(row(...actions));
  return parts;
}

export function premiumConfirm(repo: Repo, uid: string, page: number): Part[] {
  const v = repo.pass.view(uid);
  const s = v.season;
  if (!s || !v.canBuy) return passScreen(repo, uid, page, v.premium ? "O Premium já está ativo." : "O Premium não está à venda agora.");
  const after = v.balance - s.premiumPrice;
  const parts: Part[] = [
    text(
      `-# Passe de Batalha · ${s.name}\n## Ativar Passe Premium?\n${e("moeda-premium")} Preço: **${num(s.premiumPrice)}** Ego Shards · Saldo: **${num(v.balance)}** · Depois: **${num(after)}**\nLibera a trilha premium dos 50 níveis.${v.premiumUnlockNow ? ` Você está no nível **${v.level}**: **${v.premiumUnlockNow}** recompensa(s) premium ficam disponíveis na hora.` : ""}\n-# O valor sai do saldo e o premium ativa na mesma operação. Vale só para esta temporada.`,
    ),
  ];
  const buttons: ButtonBuilder[] = [];
  if (after < 0) {
    parts.push(text(`**Faltam ${num(-after)} Ego Shards.** Os pacotes ficam na página de Ego Shards do portal.`));
    const site = siteButton(repo, uid, "shards", "Ver pacotes de Shards");
    if (site) buttons.push(site);
  } else buttons.push(btn(pid(uid, "comprar", s.id, page), `Ativar por ${num(s.premiumPrice)}`, { style: ButtonStyle.Success, icon: "moeda-premium" }));
  buttons.push(btn(pid(uid, "pag", page), "Voltar"));
  parts.push(row(...buttons));
  return parts;
}

/** Confirmação da compra com o antes e depois do saldo. */
export function premiumScene(repo: Repo, uid: string, page: number): Cena | Promise<Cena> {
  const v = repo.pass.view(uid), s = v.season;
  if (!s || !v.canBuy) return passScene(repo, uid, page, v.premium ? "O Premium já está ativo." : "O Premium não está à venda agora.");
  const draw = () =>
    faixaArt({ icone: "premium", rotulo: s.name, titulo: "Ativar Premium?", resumo: "Libera a trilha premium dos 50 níveis.", cor: "#7C5CFF", cenario: "bg-passe", premios: [{ icone: "moeda-premium", texto: `Preço ${num(s.premiumPrice)}` }, { icone: "moeda-premium", texto: `Saldo ${num(v.balance)}` }, ...(v.premiumUnlockNow ? [{ icone: "presente", texto: `${v.premiumUnlockNow} na hora` }] : [])] });
  return comArte("premium", `Ativar o Premium de ${s.name} por ${num(s.premiumPrice)} Ego Shards`, draw, (art) => [...(art ? [art] : []), ...premiumConfirm(repo, uid, page)]);
}

// ---------- comando e botões ----------

export const PASS_COMMAND = { name: "passe", description: "Passe de Batalha: temporada, nível, recompensas e Premium" } as const;

export function setupPass(repo: Repo) {
  return {
    onCommand(i: ChatInputCommandInteraction) {
      return mostrar(i, PASS_COLOR, () => passScene(repo, i.user.id));
    },

    async onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
      const [, owner, action, ...args] = i.customId.split("|");
      if (owner !== i.user.id) return i.reply(notice("Esse painel é de outra pessoa. Use **/passe** você mesmo."));
      const uid = owner;
      let cena: () => Cena | Promise<Cena>;
      let color = PASS_COLOR;
      switch (action) {
        case "pag":
          cena = () => passScene(repo, uid, args[0] ? Number(args[0]) : undefined);
          break;
        case "premium":
          cena = () => premiumScene(repo, uid, Number(args[0]));
          break;
        case "comprar": {
          const r = repo.pass.buyPremium(uid, args[0]);
          color = r.ok ? OK : BAD;
          cena = () => passScene(repo, uid, Number(args[1]), r.ok ? `### ${ou("premium", "💜")} Passe Premium ativo!\n${r.unlocked ? `${r.unlocked} recompensa(s) premium dos níveis que você já alcançou estão liberadas. ` : ""}Saldo: **${num(r.balance)}** Ego Shards.` : `**Não deu:** ${r.error}`);
          break;
        }
        case "resgatar": {
          const r = repo.pass.claimAll(uid);
          color = r.ok ? OK : BAD;
          cena = () => passScene(repo, uid, Number(args[0]), r.ok ? `### ${ou("presente", "🎁")} Resgatado!\n${r.claimed.slice(0, 12).map((c) => `▸ Nível ${c.level} (${c.track === "premium" ? "premium" : "gratuita"}): ${c.label}`).join("\n")}${r.claimed.length > 12 ? `\n▸ …e mais ${r.claimed.length - 12}` : ""}` : `**Não deu:** ${r.error}`);
          break;
        }
        default:
          cena = () => passScene(repo, uid);
      }
      return mostrar(i, color, cena, { noLugar: true });
    },
  };
}

// ---------- staff: /passeadm ----------

const TRACK_CHOICES = [
  { name: "Gratuita", value: "free" },
  { name: "Premium", value: "premium" },
];
const XP_CHOICES = (Object.keys(PASS_XP_LABEL) as (keyof PassXpConfig)[]).map((k) => ({ name: PASS_XP_LABEL[k], value: k }));

export const PASS_ADMIN_COMMAND: RESTPostAPIChatInputApplicationCommandsJSONBody = {
  name: "passeadm",
  description: "[Staff] Passe de Batalha: temporadas, recompensas, publicação e XP",
  options: [
    {
      name: "temporada",
      description: "Cria ou altera um rascunho (sem opções além do id: mostra o que falta)",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        { name: "id", description: "Id curto (ex.: t1-2027)", type: ApplicationCommandOptionType.String, required: true, max_length: 30 },
        { name: "nome", description: "Nome mostrado", type: ApplicationCommandOptionType.String, max_length: 60 },
        { name: "inicio", description: "AAAA-MM-DD HH:mm (fuso do jogo)", type: ApplicationCommandOptionType.String },
        { name: "fim", description: "AAAA-MM-DD HH:mm (fuso do jogo)", type: ApplicationCommandOptionType.String },
        { name: "preco", description: "Preço do Premium em Ego Shards (proposta: 550)", type: ApplicationCommandOptionType.Integer, min_value: 1, max_value: 100000 },
        { name: "dias_resgate", description: "Dias para resgatar depois do fim", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 60 },
        { name: "faixas", description: "XP por nível: nivel_ate:xp, ... (ex.: 10:400,30:600,49:800)", type: ApplicationCommandOptionType.String },
        { name: "apagar", description: "Apaga o rascunho", type: ApplicationCommandOptionType.Boolean },
      ],
    },
    {
      name: "recompensa",
      description: "Define a recompensa de um nível numa trilha (rascunho)",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        { name: "id", description: "Temporada", type: ApplicationCommandOptionType.String, required: true },
        { name: "nivel", description: `Nível (1–${PASS_LEVELS})`, type: ApplicationCommandOptionType.Integer, required: true, min_value: 1, max_value: PASS_LEVELS },
        { name: "trilha", description: "Trilha", type: ApplicationCommandOptionType.String, required: true, choices: TRACK_CHOICES },
        { name: "tipo", description: "Tipo (vazio + remover = tira)", type: ApplicationCommandOptionType.String, choices: PASS_REWARD_TYPES.map((t) => ({ name: t, value: t })) },
        { name: "quantidade", description: "Moedas, Shards, XP, material ou giros", type: ApplicationCommandOptionType.Integer, min_value: 1 },
        { name: "valor", description: "Material, raridade (comum/rara/epica/lendaria), giro (linhagem/flow/traco), id do Flow ou do visual", type: ApplicationCommandOptionType.String },
        { name: "remover", description: "Tira a recompensa desse nível", type: ApplicationCommandOptionType.Boolean },
      ],
    },
    {
      name: "importar",
      description: "Importa a temporada inteira de um JSON (fica em rascunho)",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        { name: "id", description: "Temporada", type: ApplicationCommandOptionType.String, required: true, max_length: 30 },
        { name: "arquivo", description: "JSON (modelo em packages/content/src/temporadas/temporada-1.json)", type: ApplicationCommandOptionType.Attachment, required: true },
      ],
    },
    {
      name: "publicar",
      description: "Publica uma temporada completa (ou volta para rascunho antes de começar)",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        { name: "id", description: "Temporada", type: ApplicationCommandOptionType.String, required: true },
        { name: "despublicar", description: "Volta para rascunho (só antes do início)", type: ApplicationCommandOptionType.Boolean },
      ],
    },
    {
      name: "xp",
      description: "Quanto XP do passe cada atividade dá (sem opções: mostra)",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        { name: "atividade", description: "Atividade", type: ApplicationCommandOptionType.String, choices: XP_CHOICES },
        { name: "xp", description: "XP (0 = não conta)", type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: 100000 },
      ],
    },
    { name: "status", description: "Temporadas (rascunho/publicada) e o que falta em cada uma", type: ApplicationCommandOptionType.Subcommand },
  ],
};

const fmt = (ms: number) => (Number.isFinite(ms) ? `${ts(ms, "f")}` : "—");

function seasonSummary(s: SeasonRow): string {
  const d = s.data;
  const prem = Object.keys(d.rewards.premium).length;
  const free = Object.keys(d.rewards.free).length;
  return `**${d.name || "(sem nome)"}** \`${s.id}\` · ${s.status === "publicada" ? "**publicada**" : "rascunho"}\n${fmt(d.startsAt)} → ${fmt(d.endsAt)} · Premium ${num(d.premiumPrice)} Shards · resgate ${d.claimDays}d\nFaixas: ${d.xpBands.map((b) => `até ${b.upTo}: ${b.xp}`).join(" · ")} · Recompensas: gratuita ${free}/50 · premium ${prem}/50${s.problems.length ? `\n**Falta:**\n• ${s.problems.slice(0, 6).join("\n• ")}` : "\n✅ Completa"}`;
}

function rewardFrom(tipo: string, qtd: number | null, valor: string | null): PassReward | string {
  switch (tipo) {
    case "moedas":
    case "shards":
    case "xp":
      return qtd ? ({ type: tipo, amount: qtd } as PassReward) : "Informe a quantidade.";
    case "material":
      return qtd && valor ? { type: "material", material: valor as never, amount: qtd } : "Informe o material (valor) e a quantidade.";
    case "giro":
      return qtd && valor ? { type: "giro", kind: valor as never, amount: qtd } : "Informe o giro (valor: linhagem, flow ou traco) e a quantidade.";
    case "item":
      return valor ? { type: "item", rarity: valor as never } : "Informe a raridade (valor).";
    case "flow":
    case "cosmetico":
      return valor ? ({ type: tipo, id: valor } as PassReward) : "Informe o id (valor).";
    default:
      return "Tipo inválido.";
  }
}

export async function onPassAdmin(repo: Repo, i: ChatInputCommandInteraction, audit: (action: string, target: string | null, data: unknown) => void) {
  const sub = i.options.getSubcommand();
  const staff = i.user.id;
  const tz = timeZone();
  if (sub === "status") {
    const all = repo.pass.seasons();
    return i.reply(notice(all.length ? `## ${e("passe-temporada")} Temporadas\n${all.map(seasonSummary).join("\n\n")}`.slice(0, 3900) : "Nenhuma temporada. Crie com **/passeadm temporada** ou **/passeadm importar**.", PASS_COLOR));
  }
  if (sub === "xp") {
    const k = i.options.getString("atividade") as keyof PassXpConfig | null;
    const v = i.options.getInteger("xp");
    const cfg = k !== null && v !== null ? repo.pass.setXp(k, v) : repo.pass.xpConfig();
    if (k !== null && v !== null) audit("passe-xp", null, { [k]: v });
    return i.reply(notice(`## ${e("passe-temporada")} XP do passe por atividade\n${(Object.keys(PASS_XP_LABEL) as (keyof PassXpConfig)[]).map((x) => `▸ ${PASS_XP_LABEL[x]}: **${num(cfg[x])}**`).join("\n")}\n-# Cada evento conta uma vez (mesma partida, mensagem ou missão não soma de novo).`, OK));
  }
  const id = i.options.getString("id", true).trim().toLowerCase();
  if (sub === "temporada") {
    if (i.options.getBoolean("apagar")) {
      const r = repo.pass.deleteDraft(id);
      if (!r.ok) return i.reply(notice(r.error));
      audit("passe-apagar", id, {});
      return i.reply(notice(`Rascunho \`${id}\` apagado.`, OK));
    }
    const patch: Record<string, unknown> = {};
    const nome = i.options.getString("nome");
    const ini = i.options.getString("inicio");
    const fim = i.options.getString("fim");
    const preco = i.options.getInteger("preco");
    const dias = i.options.getInteger("dias_resgate");
    const faixas = i.options.getString("faixas");
    if (nome !== null) patch.name = nome;
    if (ini !== null) patch.startsAt = parseZoned(ini, tz);
    if (fim !== null) patch.endsAt = parseZoned(fim, tz);
    if ((ini !== null && !Number.isFinite(patch.startsAt)) || (fim !== null && !Number.isFinite(patch.endsAt))) return i.reply(notice(`Data inválida. Use AAAA-MM-DD HH:mm (fuso ${tz}).`));
    if (preco !== null) patch.premiumPrice = preco;
    if (dias !== null) patch.claimDays = dias;
    if (faixas !== null) {
      const bands = faixas.split(",").map((p) => p.trim().split(":").map(Number));
      if (bands.some((b) => b.length !== 2 || b.some((n) => !Number.isInteger(n)))) return i.reply(notice("Faixas: nivel_ate:xp separados por vírgula (ex.: 10:400,30:600,49:800)."));
      patch.xpBands = bands.map(([upTo, xp]) => ({ upTo, xp }));
    }
    const r = repo.pass.saveSeason(id, patch);
    if (!r.ok) return i.reply(notice(r.error));
    if (Object.keys(patch).length) audit("passe-temporada", id, patch);
    return i.reply(notice(`## ${e("passe-temporada")} Temporada\n${seasonSummary(r.season)}`.slice(0, 3900), r.season.problems.length ? PASS_COLOR : OK));
  }
  if (sub === "recompensa") {
    const lv = i.options.getInteger("nivel", true);
    const track = i.options.getString("trilha", true) as PassTrack;
    let reward: PassReward | null = null;
    if (!i.options.getBoolean("remover")) {
      const tipo = i.options.getString("tipo");
      if (!tipo) return i.reply(notice("Escolha o tipo (ou use remover)."));
      const rw = rewardFrom(tipo, i.options.getInteger("quantidade"), i.options.getString("valor"));
      if (typeof rw === "string") return i.reply(notice(rw));
      reward = rw;
    }
    const r = repo.pass.setReward(id, track, lv, reward);
    if (!r.ok) return i.reply(notice(r.error));
    audit("passe-recompensa", id, { lv, track, reward });
    const missing: number[] = [];
    for (let l = 1; l <= PASS_LEVELS; l++) if (!r.season.data.rewards.premium[l]) missing.push(l);
    return i.reply(notice(`Nível **${lv}** (${track === "premium" ? "premium" : "gratuita"}): ${reward ? passRewardLabel(reward) : "sem recompensa"}.${missing.length ? `\n-# Premium sem recompensa: ${compactLevels(missing)}.` : "\n-# Trilha premium completa."}`, OK));
  }
  if (sub === "importar") {
    const att = i.options.getAttachment("arquivo", true);
    if (att.size > 200_000) return i.reply(notice("Arquivo grande demais (máx. 200 KB)."));
    let raw: unknown;
    try {
      const res = await fetch(att.url);
      raw = JSON.parse(await res.text());
    } catch {
      return i.reply(notice("Não consegui ler o JSON."));
    }
    // datas em texto no JSON usam o fuso do jogo
    const o = raw as Record<string, unknown>;
    for (const k of ["startsAt", "endsAt"]) if (typeof o?.[k] === "string" && /^\d{4}-\d{2}-\d{2}/.test(o[k] as string) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(o[k] as string)) o[k] = parseZoned((o[k] as string).slice(0, 16), tz);
    const r = repo.pass.importSeason(id, raw);
    if (!r.ok) return i.reply(notice(`Importação recusada: ${r.error}`));
    audit("passe-importar", id, { file: att.name });
    return i.reply(notice(`## ${e("passe-temporada")} Importada (rascunho)\n${seasonSummary(r.season)}`.slice(0, 3900), OK));
  }
  if (sub === "publicar") {
    const r = i.options.getBoolean("despublicar") ? repo.pass.unpublish(id) : repo.pass.publish(id, staff);
    if (!r.ok) return i.reply(notice(r.error.slice(0, 1900)));
    audit(i.options.getBoolean("despublicar") ? "passe-despublicar" : "passe-publicar", id, {});
    return i.reply(notice(`## ${e("passe-temporada")} ${r.season.status === "publicada" ? "Publicada" : "De volta ao rascunho"}\n${seasonSummary(r.season)}`.slice(0, 3900), OK));
  }
  return i.reply(notice("Subcomando desconhecido."));
}

export type { PassView };
