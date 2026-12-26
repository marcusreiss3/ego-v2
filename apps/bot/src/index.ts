// Bot do EGO (docs/PLANO.md seções 2 e 14, fase 8): ficha, perfil, atributos, giro, linhagens, mochila,
// missões, ranking, admin e anúncios. Tudo em Components V2 com os ícones do Codex como emojis do app.
// Usa o mesmo banco da Activity (data/ego.db ou ACTIVITY_DB).

import { fileURLToPath } from "node:url";
import {
  AREAS,
  AREA_LABEL,
  GEAR_SLOTS,
  ITEM_RARITIES,
  MATERIAL_LABEL,
  SLOTS,
  ATTR_LABEL,
  getLineage,
  getTrait,
  getMission,
  FIELD_DAILY_POOL,
  FIELD_WEEKLY_POOL,
  itemChanges,
  itemName,
  rollItem,
  type AttrKey,
  type GearSlot,
  type ItemRarity,
  type MaterialId,
} from "@ego/content";
import { aplicarLancamentos, nomeDoBanco, openDb, paymentsConfigured, type Repo } from "@ego/db";
import { adminMasteryScreen, adminMissionsScreen, adminTrainingScreen, adminXpScreen, missionsRows, notificationScene } from "./progress-screens";
import {
  ApplicationCommandOptionType,
  ButtonBuilder,
  Client,
  Events,
  GatewayIntentBits,

  MessageFlags,
  type Message,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
  type StringSelectMenuInteraction,
} from "discord.js";
import { animacaoScene, melhorAnimada, tocarAnimacao } from "./giro-linhagem";
import { announceScene, materialsScreen, profileColor, profileScene, profileView, spinningScene, type RankKind, type Who } from "./screens";
import { attributesScene, backpackScene, buildsScene, gachaResultScene, gachaScene, itemScene, lineagesScene, missionsScene, rankingScene, trainingScene, traitsScene } from "./cenas";
import { faixaFixa } from "./art/telas";
import { COR } from "./art/kit";
import { FICHA_CFG, setupFicha } from "./ficha";
import { PERSONAGEM_COMMAND, setupPersonagem } from "./personagem";
import { setupAcademias } from "./academias";
import { setupCargos } from "./cargos";
import { isStaff, soAdmin } from "./staff";
import { HONEYPOT_CHANNEL, setupHoneypot } from "./honeypot";
import { setupVagas } from "./vagas";
import { BLUELOCK_COMMANDS, setupBlueLock } from "./bluelock";
import { EVENT_COMMANDS, setupEvents } from "./events";
import { METRO_COMMAND, setupMetro } from "./metro";
import { marcarCanaisRp } from "./canais-rp";
import { setupTutorial } from "./tutorial";
import { ensureRules } from "./regras";
import { CODE_COMMAND, ensureCodeAnnouncement, onCodeCommand } from "./codigo";
import { ensureSiteInfo } from "./site-info";
import { BOOST_ADMIN_SUBCOMMAND, BOOST_LINK_SUBCOMMAND, setupBoost } from "./boost";
import { TAG_COMMAND, setupTag } from "./tag";
import { setupWelcome } from "./welcome";
import { PREMIUM_ADMIN_SUBCOMMANDS, PREMIUM_COMMAND, onPremiumAdmin, setupPremium } from "./premium";
import { startSalesNotices } from "./pagamentos";
import { PASS_ADMIN_COMMAND, PASS_COMMAND, onPassAdmin, setupPass } from "./passe";
import { guideButton, guideLink } from "./guides";
import { GUIDES, TUTORIAL_REWARD_MAX, foldText, getGuide, guideSearchText } from "@ego/content";
import { BAD, BRAND, OK, RARITY_COLOR, ButtonStyle, card, cenaEdit, comArte, e, edit, emo, loadEmojis, mostrar, notice, responder, row, section, text, view, emojiUrl } from "./ui";

const TOKEN = process.env.DISCORD_TOKEN;
if (!TOKEN) throw new Error("Falta DISCORD_TOKEN no .env");
const DB_FILE = process.env.ACTIVITY_DB ?? fileURLToPath(new URL("../../../data/ego.db", import.meta.url));
const repo: Repo = openDb(DB_FILE, { paymentsReady: paymentsConfigured });
// temporada do passe, vitrine e outras mudanças de dados que entram no ar com a versão nova (uma vez por banco)
const lancados = aplicarLancamentos(repo);
for (const linha of lancados) console.log(`[lançamento] ${linha}`);

// ---------- comandos ----------

const userOpt = (required = false) => ({ name: "usuario", description: "Jogador", type: ApplicationCommandOptionType.User, required }) as const;

const COMMANDS: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
  { name: "ficha", description: "Cria sua ficha (no canal de fichas) ou continua de onde parou" },
  { name: "tutorial", description: "Tutorial para começar a jogar e resgatar a recompensa inicial (ficha aprovada)" },
  {
    name: "guias",
    description: "Link para um guia do portal (regras, sistemas e comandos)",
    options: [{ name: "assunto", description: "Sistema ou comando (ex.: giro, goleiro, fôlego)", type: ApplicationCommandOptionType.String, autocomplete: true }],
  },
  { name: "perfil", description: "Perfil de um jogador", options: [userOpt()] },
  PERSONAGEM_COMMAND,
  { name: "atributos", description: "Distribui seus pontos de atributo" },
  { name: "giro", description: "Gira uma linhagem nova" },
  { name: "linhagens", description: "Sua coleção de linhagens e os espaços" },
  { name: "mochila", description: "Equipamento: equipar, aprimorar, reforjar e desmontar" },
  { name: "missoes", description: "Missões diárias, semanais e check-in" },
  { name: "treino", description: "Treinamento especializado: foco de atributo e ciclo" },
  { name: "build", description: "Espaços de build (o 2º libera no nível 40)" },
  {
    name: "ranking",
    description: "Ranking do servidor",
    options: [{ name: "tipo", description: "O que contar", type: ApplicationCommandOptionType.String, choices: [{ name: "Nível", value: "nivel" }, { name: "Vitórias", value: "vitorias" }, { name: "Gols", value: "gols" }, { name: "Assistências", value: "assistencias" }] }],
  },
  {
    name: "resetar",
    description: "[Testes] Apaga sua ficha (ou a de alguém) e zera os giros para começar do zero",
    options: [userOpt(), { name: "manter_giros", description: "Não zera os giros iniciais de linhagem", type: ApplicationCommandOptionType.Boolean }],
  },
  METRO_COMMAND,
  CODE_COMMAND,
  { name: "jogar", description: "Abre a Activity do EGO" },
  { name: "site", description: "Link pessoal para o portal (árvore, montagem, mochila)" },
  PREMIUM_COMMAND,
  PASS_COMMAND,
  PASS_ADMIN_COMMAND,
  {
    name: "admin",
    description: "Ferramentas da staff",
    options: [
      {
        name: "dar",
        description: "Dá moedas, XP, material ou um item",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          userOpt(true),
          { name: "moedas", description: "Moedas", type: ApplicationCommandOptionType.Integer },
          { name: "shards", description: "Ego Shards (negativo tira)", type: ApplicationCommandOptionType.Integer },
          { name: "xp", description: "XP", type: ApplicationCommandOptionType.Integer },
          { name: "material", description: "Material", type: ApplicationCommandOptionType.String, choices: (Object.keys(MATERIAL_LABEL) as MaterialId[]).map((m) => ({ name: MATERIAL_LABEL[m], value: m })) },
          { name: "quantidade", description: "Quantidade do material", type: ApplicationCommandOptionType.Integer },
          { name: "item", description: "Espaço do item", type: ApplicationCommandOptionType.String, choices: GEAR_SLOTS.map((s) => ({ name: SLOTS[s].name, value: s })) },
          { name: "raridade", description: "Raridade do item", type: ApplicationCommandOptionType.String, choices: ITEM_RARITIES.map((r) => ({ name: r, value: r })) },
        ],
      },
      {
        name: "area",
        description: "Muda a área do jogador (libera dificuldades e treinos)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [userOpt(true), { name: "area", description: "Área", type: ApplicationCommandOptionType.String, required: true, choices: AREAS.map((a) => ({ name: AREA_LABEL[a], value: a })) }],
      },
      {
        name: "teste",
        description: "[Testes] Libera tudo (nível máximo, linhagens, Flows, itens, 99.999 Ego Shards) ou desfaz",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: "acao",
            description: "Liberar tudo ou voltar ao estado de antes",
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
              { name: "Liberar tudo", value: "liberar" },
              { name: "Resetar (volta ao estado de antes)", value: "resetar" },
            ],
          },
          { name: "usuario", description: "Jogador (padrão: você)", type: ApplicationCommandOptionType.User },
        ],
      },
      {
        name: "anuncios",
        description: "Canal onde o bot anuncia drops raros",
        type: ApplicationCommandOptionType.Subcommand,
        options: [{ name: "canal", description: "Canal de texto", type: ApplicationCommandOptionType.Channel, required: true }],
      },
      {
        name: "resetar",
        description: "Apaga a ficha de um jogador (ficha de jogo, criação em andamento e fichas enviadas)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [userOpt(true), { name: "giros", description: "Também zera os giros iniciais de linhagem da ficha", type: ApplicationCommandOptionType.Boolean }],
      },
      {
        name: "canal",
        description: "Canais de RP (XP por mensagem) e sem XP — vale canal, thread ou categoria",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: "acao",
            description: "O que fazer",
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
              { name: "Listar", value: "listar" },
              { name: "Marcar como RP (XP por mensagem)", value: "rp" },
              { name: "Marcar como sem XP", value: "bloqueado" },
              { name: "Remover configuração", value: "remover" },
            ],
          },
          { name: "canal", description: "Canal, thread ou categoria", type: ApplicationCommandOptionType.Channel },
        ],
      },
      {
        name: "xp",
        description: "Adiciona ou remove XP de personagem (com motivo, fica no histórico e na auditoria)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          userOpt(true),
          { name: "quantidade", description: "XP (negativo remove)", type: ApplicationCommandOptionType.Integer, required: true },
          { name: "motivo", description: "Motivo (obrigatório)", type: ApplicationCommandOptionType.String, required: true, max_length: 200 },
        ],
      },
      {
        name: "consultar",
        description: "XP e histórico, missões, maestria, treinamento ou pagamentos (xp_ledger) de um jogador",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          userOpt(true),
          {
            name: "o_que",
            description: "O que ver",
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
              { name: "XP e histórico", value: "xp" },
              { name: "Pagamentos de XP de personagem (xp_ledger)", value: "pagamentos" },
              { name: "Pagamentos de maestria (xp_ledger)", value: "pagamentos_maestria" },
              { name: "Missões", value: "missoes" },
              { name: "Maestria por linhagem", value: "maestria" },
              { name: "Treinamento especializado", value: "treino" },
              { name: "Auditoria da staff", value: "auditoria" },
            ],
          },
        ],
      },
      {
        name: "missao",
        description: "Ajusta o progresso ou reinicia uma missão do período atual (com auditoria)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          userOpt(true),
          { name: "missao", description: "Id da missão (veja em /admin consultar o_que:Missões)", type: ApplicationCommandOptionType.String, required: true },
          { name: "acao", description: "Ajustar ou reiniciar", type: ApplicationCommandOptionType.String, required: true, choices: [{ name: "Ajustar progresso", value: "ajustar" }, { name: "Reiniciar", value: "reiniciar" }] },
          { name: "progresso", description: "Novo progresso (para ajustar)", type: ApplicationCommandOptionType.Integer },
        ],
      },
      {
        name: "missao-campo",
        description: "Fixa o objetivo da missão de Campo (diária ou semanal) para os próximos períodos",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "periodo", description: "Diária ou semanal", type: ApplicationCommandOptionType.String, required: true, choices: [{ name: "Diária", value: "diaria" }, { name: "Semanal", value: "semanal" }] },
          { name: "missao", description: "Id da missão (vazio = sorteio)", type: ApplicationCommandOptionType.String },
        ],
      },
      {
        name: "evento",
        description: "Registra participação num evento oficial (conta para a missão Competitiva semanal)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [userOpt(true), { name: "evento", description: "Identificador do evento", type: ApplicationCommandOptionType.String, required: true, max_length: 60 }],
      },
      {
        name: "tutorial",
        description: "Vê ou muda a recompensa inicial do /tutorial (paga uma vez por conta)",
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          { name: "xp", description: `XP de personagem (0 a ${TUTORIAL_REWARD_MAX.xp})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: TUTORIAL_REWARD_MAX.xp },
          { name: "moedas", description: `Moedas (0 a ${TUTORIAL_REWARD_MAX.coins})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: TUTORIAL_REWARD_MAX.coins },
          { name: "shards", description: `Ego Shards (0 a ${TUTORIAL_REWARD_MAX.shards})`, type: ApplicationCommandOptionType.Integer, min_value: 0, max_value: TUTORIAL_REWARD_MAX.shards },
        ],
      },
      {
        name: "trava-competitiva",
        description: "Liga/desliga a trava de troca de build durante evento competitivo",
        type: ApplicationCommandOptionType.Subcommand,
        options: [{ name: "ligada", description: "Trava ligada?", type: ApplicationCommandOptionType.Boolean, required: true }],
      },
    ],
  },
];

// ---------- cliente ----------

// GuildMessages + MessageContent: RP automático lê as mensagens dos canais configurados (MessageContent precisa
// estar ligado no Developer Portal → Bot → Privileged Gateway Intents)
/** EGO_RP=0 desliga o RP automático (o bot conecta só com o intent Guilds). */
const RP_ON = process.env.EGO_RP !== "0";
/** EGO_WELCOME=0 desliga a DM de boas-vindas (o intent "Server Members" deixa de ser pedido). */
const WELCOME_ON = process.env.EGO_WELCOME !== "0";
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    ...(RP_ON ? [GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] : HONEYPOT_CHANNEL ? [GatewayIntentBits.GuildMessages] : []),
    ...(WELCOME_ON ? [GatewayIntentBits.GuildMembers] : []),
  ],
});
const cargos = setupCargos(repo, client, FICHA_CFG.channel);
const ficha = setupFicha(repo, client, cargos);
const personagem = setupPersonagem(repo, client);
const blueLock = setupBlueLock(repo, client, cargos);
const events = setupEvents(repo, client, cargos, blueLock);
const metro = setupMetro(repo, client, cargos);
const academias = setupAcademias(repo, client);
const welcome = setupWelcome(repo, client);
const boost = setupBoost(repo, client);
const tag = setupTag(repo, client);
const honeypot = setupHoneypot(client);
const vagas = setupVagas(client);
COMMANDS.push(TAG_COMMAND, ...EVENT_COMMANDS, ...BLUELOCK_COMMANDS);
(COMMANDS.find((c) => c.name === "admin")!.options as unknown[]).push(...PREMIUM_ADMIN_SUBCOMMANDS, BOOST_ADMIN_SUBCOMMAND, BOOST_LINK_SUBCOMMAND);
const premium = setupPremium(repo);
const pass = setupPass(repo);

client.once(Events.ClientReady, async (c) => {
  const n = await loadEmojis(c);
  setInterval(() => void loadEmojis(c).catch((err) => console.error("emojis:", err)), 10 * 60_000); // ícone enviado com o bot no ar
  // comandos de servidor (aparecem na hora); o comando global "launch" da Activity fica intocado
  for (const g of c.guilds.cache.values()) {
    await g.commands.set(COMMANDS.map(soAdmin));
    console.log(`comandos registrados em ${g.name}`);
  }
  console.log(`bot on como ${c.user.tag} · ${n} emojis · banco ${nomeDoBanco(DB_FILE)} · fichas em #${FICHA_CFG.channel}, análise em #${FICHA_CFG.review}, aprovadas em #${FICHA_CFG.done}`);
  startAnnouncements();
  startNotifications();
  events.start();
  blueLock.start();
  metro.start();
  await ficha.cleanupThreads().catch((err) => console.error("limpeza de chats de ficha:", err));
  await welcome.ensurePin().catch((err) => console.error("mensagem fixa do canal de fichas:", err));
  await welcome.sweep().catch((err) => console.error("limpeza do canal de fichas:", err));
  await ensureRules(repo, c).catch((err) => console.error("mensagem de regras:", err));
  await ensureCodeAnnouncement(repo, c).catch((err) => console.error("anúncio do código:", err));
  await ensureSiteInfo(repo, c).catch((err) => console.error("mensagem do site:", err));
  await boost.start().catch((err) => console.error("boost:", err));
  await tag.start().catch((err) => console.error("tag:", err));
  // salário da staff pago neste início: o resultado vai para o log da staff
  const salarios = lancados.filter((l) => l.startsWith("salario-staff-")).map((l) => `- ${l.slice(l.indexOf(": ") + 2)}`);
  if (salarios.length) await boost.avisar(`**Salário da staff**\n${salarios.join("\n")}`);
  if (RP_ON) marcarCanaisRp(repo, c);
  await metro.ensurePanels().catch((err) => console.error("painéis do metrô:", err));
  await ficha.checkChannels().catch((err) => console.error("canais de ficha:", err));
  await ficha.postMissing().catch((err) => console.error("fichas sem análise:", err));
  await personagem.postMissing().catch((err) => console.error("trocas sem análise:", err));
  // a lista de membros só vem com o intent "Server Members"
  if (WELCOME_ON) await cargos.conferir().catch((err) => console.error("conferência de cargos:", err));
  if (WELCOME_ON) await academias.start().catch((err) => console.error("academias:", err));
});

client.on(Events.MessageCreate, (m) => boost.onMessage(m));
client.on(Events.MessageCreate, (m) => void honeypot.onMessage(m));
client.on(Events.GuildMemberUpdate, (old, m) => boost.onMemberUpdate(old, m));
client.on(Events.GuildMemberUpdate, (old, m) => void cargos.mudou(old, m).catch((err) => console.error("cargos da academia:", err)));
client.on(Events.GuildMemberRemove, (m) => boost.onMemberRemove(m));
client.on(Events.GuildUpdate, (old, g) => boost.onGuildUpdate(old, g));
client.on(Events.GuildMemberAdd, (m) => void welcome.onMemberAdd(m).catch((err) => console.error("boas-vindas:", err)));
client.on(Events.GuildMemberAdd, (m) => blueLock.voltou(m.id));
client.on(Events.GuildMemberAdd, (m) => void cargos.entrou(m).catch((err) => console.error("cargos de quem voltou:", err)));

client.on(Events.GuildCreate, async (g) => {
  await g.commands.set(COMMANDS.map(soAdmin));
});

/** Avatar do Discord de qualquer jogador (cache do cliente; busca na API com prazo curto). */
const avatarOf = async (id: string): Promise<string | null> => {
  const u = client.users.cache.get(id) ?? (await Promise.race([client.users.fetch(id), new Promise<null>((ok) => setTimeout(() => ok(null), 2000))]).catch(() => null));
  return u ? u.displayAvatarURL({ size: 256, extension: "png" }) : null;
};
const whoOf = (u: { id: string; displayName?: string; username: string; displayAvatarURL: (o?: { size?: number; extension?: "png" }) => string }): Who => ({ id: u.id, name: u.displayName ?? u.username, avatar: u.displayAvatarURL({ size: 128, extension: "png" }) });
const tutorial = setupTutorial(repo, whoOf);

function needChar(i: ChatInputCommandInteraction | ButtonInteraction | StringSelectMenuInteraction, uid = i.user.id) {
  const c = repo.getCharacter(uid);
  if (!c) void i.reply(notice(`${e("check-in")} ${uid === i.user.id ? `Você ainda não tem ficha. Use **/ficha** em <#${FICHA_CFG.channel}>.` : "Esse jogador ainda não tem ficha."}`, BRAND));
  return c;
}

client.on(Events.InteractionCreate, async (i) => {
  try {
    if (i.isAutocomplete()) {
      if (i.commandName !== "guias") return;
      const q = foldText(String(i.options.getFocused() ?? "")).trim();
      const hits = GUIDES.filter((g) => !q || guideSearchText(g).includes(q)).sort((a, b) => Number(foldText(b.title).includes(q)) - Number(foldText(a.title).includes(q)));
      return await i.respond(hits.slice(0, 25).map((g) => ({ name: g.title.slice(0, 100), value: g.slug })));
    }
    if (i.isChatInputCommand()) return await onCommand(i);
    if (i.isButton() || i.isStringSelectMenu()) return await onComponent(i);
    if (i.isModalSubmit()) {
      if (i.customId.startsWith("fcm|")) return await ficha.onModal(i);
      if (i.customId.startsWith("frm|")) return await ficha.onReviewModal(i);
      if (i.customId.startsWith("psm|")) return await personagem.onModal(i);
      if (i.customId.startsWith("prm|")) return await personagem.onReviewModal(i);
      if (i.customId === "vagam") return await vagas.onModal(i);
    }
  } catch (err) {
    console.error(err);
    const msg = notice(`Deu erro: ${String((err as Error)?.message ?? err).slice(0, 200)}`);
    if (i.isRepliable()) {
      if (i.replied || i.deferred) await i.followUp(msg).catch(() => {});
      else await i.reply(msg).catch(() => {});
    }
  }
});

async function onCommand(i: ChatInputCommandInteraction) {
  const uid = i.user.id;
  switch (i.commandName) {
    case "ficha": {
      const c = repo.getCharacter(uid);
      if (c) return mostrar(i, profileColor(repo, uid), () => profileScene(repo, whoOf(i.user), true));
      return ficha.onCommand(i);
    }
    case "personagem":
      return personagem.onCommand(i);
    case "tutorial":
      return tutorial.onCommand(i);
    case "codigo":
      return onCodeCommand(repo, i);
    case "tag":
      // recompensa da conta (não precisa de ficha)
      return tag.onCommand(i);
    case "metro":
      return metro.onCommand(i);
    case "loja-premium":
      // saldo e visuais são da conta (não precisa de ficha)
      return premium.onCommand(i);
    case "passe":
      return pass.onCommand(i);
    case "passeadm":
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
      return onPassAdmin(repo, i, (action, target, data) => repo.progress.audit(i.user.id, action, target, data));
    case "guias": {
      const slug = i.options.getString("assunto");
      const g = slug ? getGuide(slug) : undefined;
      if (slug && !g) return i.reply(notice("Não achei esse guia. Escolha um da lista ao digitar."));
      const link = guideLink(repo, g?.slug);
      if (!link) return i.reply(notice(`${e("missao")} Os guias ficam na aba **Guias** do portal. Ainda não sei o endereço público do portal: abra a Activity uma vez pelo Discord e tente de novo.`, BRAND));
      const b = guideButton(repo, g?.slug ?? "primeiros-passos", g ? `Abrir: ${g.title}` : "Abrir os Guias")!;
      const md = g ? `## ${e("missao")} ${g.title}\n${g.summary}\n-# Onde: ${g.where.replace(/`/g, "")}` : `## ${e("missao")} Guias do EGO\nPrimeiros passos, personagem, progressão, partidas, habilidades, economia e comandos — com busca.`;
      const faixa = () => faixaFixa(`guia:${g?.slug ?? ""}`, { icone: "guia", rotulo: "Guias do EGO", titulo: g?.title ?? "Guias", resumo: g?.summary ?? "Primeiros passos, personagem, partidas, habilidades e economia.", cenario: "bg-missoes" });
      return mostrar(i, BRAND, () => comArte("guia", g?.title ?? "Guias do EGO", faixa, (art) => (art ? [art, ...(g ? [text(`-# Onde: ${g.where.replace(/`/g, "")}`)] : []), row(b)] : [text(md), row(b)])));
    }
    case "perfil": {
      const u = i.options.getUser("usuario") ?? i.user;
      const c = needChar(i, u.id);
      if (!c) return;
      if (u.id === uid) repo.tutorial.mark(uid, "perfil");
      await i.deferReply();
      return i.editReply(await profileView(repo, whoOf(u), u.id === uid));
    }
    case "atributos": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, BRAND, () => attributesScene(c, 1));
    }
    case "giro": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, RARITY_COLOR.lendaria, () => gachaScene(c));
    }
    case "linhagens": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, BRAND, () => lineagesScene(repo, c, null));
    }
    case "mochila": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, BRAND, () => backpackScene(repo, c));
    }
    case "missoes": {
      const c = needChar(i);
      if (!c) return;
      repo.tutorial.mark(uid, "missoes");
      return mostrar(i, OK, () => missionsScene(repo, c), { rows: missionsRows(repo, c) });
    }
    case "treino": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, BRAND, () => trainingScene(repo, c));
    }
    case "build": {
      const c = needChar(i);
      if (!c) return;
      return mostrar(i, BRAND, () => buildsScene(repo, c));
    }
    case "ranking": {
      const kind = (i.options.getString("tipo") ?? "nivel") as RankKind;
      return mostrar(i, RARITY_COLOR.lendaria, () => rankingScene(repo, kind, uid, avatarOf), { publico: true });
    }
    case "jogar":
      return i.launchActivity();
    case "site": {
      if (!needChar(i)) return;
      // avatar do Discord: o site usa quando a ficha não tem imagem
      repo.setSetting(`avatar:${uid}`, i.user.displayAvatarURL({ size: 256, extension: "png" }));
      const base = repo.getSetting("public_url") ?? "http://localhost:5173";
      const link = `${base}/site/entrar?t=${repo.createLoginToken(uid)}`;
      const linkBtn = new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel("Abrir o portal");
      const em = emo("bola");
      if (em) linkBtn.setEmoji(em);
      const warn = base.includes("localhost") ? "\n-# Endereço público ainda desconhecido (só abre neste PC). Abra a Activity uma vez pelo Discord e peça o link de novo." : "";
      const md = `## ${e("check-in")} Portal do EGO\nÁrvore de habilidades, montagem, atributos, linhagens e mochila.\n-# Link só seu, vale 10 minutos e uma vez. Não compartilhe.${warn}`;
      const faixa = () => faixaFixa("site", { icone: "portal", rotulo: "Acesso pessoal", titulo: "Portal do EGO", resumo: "Árvore de habilidades, montagem, atributos, linhagens e mochila.", cenario: "bg-corredor", cor: COR.neon });
      return mostrar(i, BRAND, () => comArte("portal", "Portal do EGO", faixa, (art) => [art ?? section(md, emojiUrl("check-in")), ...(art ? [text(`-# Link só seu, vale 10 minutos e uma vez. Não compartilhe.${warn}`)] : []), row(linkBtn)]));
    }
    case "resetar": {
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
      const u = i.options.getUser("usuario") ?? i.user;
      repo.progress.audit(i.user.id, "resetar", u.id, { manterGiros: !!i.options.getBoolean("manter_giros") });
      return doReset(i, u, !i.options.getBoolean("manter_giros"));
    }
    case "evento":
    case "marcar":
    case "eventoadm":
      return events.onCommand(i);
    case "bluelock":
    case "bluelockadm":
      return blueLock.onCommand(i);
    case "admin":
      if (!isStaff(i)) return i.reply(notice("Só a staff pode usar esse comando."));
      return onAdmin(i);
  }
}

async function doReset(i: ChatInputCommandInteraction, u: { id: string; username: string }, rolls: boolean) {
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const r = await ficha.reset(u.id, { rolls });
  const who = u.id === i.user.id ? "Sua ficha" : `Ficha de **${u.username}**`;
  const what = [r.hadChar ? "ficha de jogo" : "", r.thread ? "criação em andamento" : "", r.reviews ? `${r.reviews} ficha(s) enviada(s)` : ""].filter(Boolean).join(", ");
  const md = `${e("check-in")} ${who} foi resetada.\n-# Apagado: ${what || "nada para apagar"}${rolls ? " · giros iniciais zerados" : " · giros mantidos"}. Use **/ficha** em <#${FICHA_CFG.channel}> para recomeçar.`;
  // usado dentro do próprio chat de ficha, o canal some junto: não há onde responder
  await i.editReply(edit(card(OK, [text(md)]))).catch(() => {});
}

/** Resposta do modo teste: o que mudou e o botão para desfazer (ou liberar de novo). */
function testModeView(staff: string, target: string, name: string, r: ReturnType<Repo["testUnlock"]>, unlocked: boolean) {
  if (!r.ok) return notice(r.error);
  const c = r.character!;
  const md = unlocked
    ? `## ${e("check-in")} Modo teste ligado · ${name}\nNível **${c.level}** · **${Object.keys(c.owned).length}** linhagens · **${Object.keys(c.flows.owned).length}** Flows · ${c.traitSlots} espaços de traço (escolha qualquer traço na aba Traços do site)\nItens Lendários +10 de cada efeito único · 9.999 de cada material · 999.999 moedas · **99.999 Ego Shards** · maestria máxima · área Copa\n-# Pontos de atributo e de técnica ficam livres para você distribuir. O reset devolve tudo ao estado de antes.`
    : `## ${e("check-in")} Modo teste desligado · ${name}\nFicha de volta ao estado de antes: nível **${c.level}**, itens, maestria, moedas e Ego Shards restaurados.`;
  const btn = new ButtonBuilder()
    .setCustomId(`teste|${staff}|${unlocked ? "resetar" : "liberar"}|${target}`)
    .setStyle(unlocked ? ButtonStyle.Danger : ButtonStyle.Success)
    .setLabel(unlocked ? "Resetar (voltar ao nível 1)" : "Liberar tudo de novo");
  return view(card(OK, [text(md), row(btn)]), { ephemeral: true });
}

async function onAdmin(i: ChatInputCommandInteraction) {
  const sub = i.options.getSubcommand();
  const staff = i.user.id;
  const audit = (action: string, target: string | null, data: unknown) => repo.progress.audit(staff, action, target, data);
  const loja = onPremiumAdmin(repo, i, sub, audit);
  if (loja) return loja;
  if (sub === "boost") return boost.onAdmin(i, audit);
  if (sub === "boost-passar") return boost.onAdminLink(i, audit);
  if (sub === "anuncios") {
    const ch = i.options.getChannel("canal", true);
    repo.setSetting("announce_channel", ch.id);
    repo.setSetting("announce_last", String(repo.lastDropId()));
    audit("anuncios", ch.id, {});
    return i.reply(notice(`${e("check-in")} Drops raros (épico e lendário) e giros lendários/míticos serão anunciados em <#${ch.id}>.`, OK));
  }
  if (sub === "canal") {
    const acao = i.options.getString("acao", true);
    const ch = i.options.getChannel("canal");
    if (acao !== "listar") {
      if (!ch) return i.reply(notice("Escolha o canal (ou categoria)."));
      repo.progress.adminChannel(staff, ch.id, acao === "remover" ? null : (acao as "rp" | "bloqueado"));
    }
    const list = repo.progress.rp.channels();
    const by = (k: string) => list.filter((x) => x.kind === k).map((x) => `<#${x.channelId}>`).join(" ") || "—";
    const head = acao === "listar" ? "" : `${e("check-in")} <#${ch!.id}> ${acao === "remover" ? "sem configuração" : `marcado como **${acao === "rp" ? "RP" : "sem XP"}**`}.\n`;
    return i.reply(notice(`${head}**RP (XP por mensagem):** ${by("rp")}\n**Sem XP:** ${by("bloqueado")}\n-# Categoria vale para os canais e threads dentro dela. Sem XP vence RP.`, OK));
  }
  if (sub === "missao-campo") {
    const periodo = i.options.getString("periodo", true);
    const mid = i.options.getString("missao")?.trim() || "";
    const pool = periodo === "diaria" ? FIELD_DAILY_POOL : FIELD_WEEKLY_POOL;
    if (mid && !pool.some((m) => m.id === mid)) return i.reply(notice(`Missão de campo inválida. Opções: ${pool.map((m) => `\`${m.id}\``).join(", ")}`));
    repo.setSetting(periodo === "diaria" ? "missoes.campo_diaria" : "missoes.campo_semanal", mid);
    audit("missao-campo", null, { periodo, missao: mid || null });
    return i.reply(notice(`${e("missao")} Campo ${periodo === "diaria" ? "diária" : "semanal"}: ${mid ? `**${getMission(mid)!.desc}**` : "sorteio por jogador"} (vale a partir do próximo período de cada jogador).`, OK));
  }
  if (sub === "trava-competitiva") {
    const on = i.options.getBoolean("ligada", true);
    repo.setSetting("competitive_lock", on ? "1" : "0");
    audit("trava-competitiva", null, { on });
    return i.reply(notice(`${e("trofeu-copa")} Troca de build ${on ? "**bloqueada** (evento competitivo)" : "liberada"}.`, OK));
  }
  if (sub === "tutorial") {
    const change = { xp: i.options.getInteger("xp") ?? undefined, coins: i.options.getInteger("moedas") ?? undefined, shards: i.options.getInteger("shards") ?? undefined };
    const changed = Object.values(change).some((v) => v !== undefined);
    const r = changed ? repo.tutorial.setReward(change) : repo.tutorial.reward();
    if (changed) audit("tutorial", null, r);
    return i.reply(notice(`${e("bau")} Recompensa do **/tutorial**${changed ? " atualizada" : ""}: ${e("xp")} ${r.xp} XP · ${e("moeda-jogo")} ${r.coins} moedas · ${e("moeda-premium")} ${r.shards} Ego Shards\n-# Paga uma vez por conta. Quem já resgatou não recebe a diferença. Cosmético de estreia: quando existirem cosméticos.`, OK));
  }
  if (sub === "teste") {
    const t = i.options.getUser("usuario") ?? i.user;
    const acao = i.options.getString("acao", true);
    audit(`teste-${acao}`, t.id, {});
    return i.reply(testModeView(staff, t.id, t.username, acao === "liberar" ? repo.testUnlock(t.id) : repo.testReset(t.id), acao === "liberar"));
  }
  const u = i.options.getUser("usuario", true);
  if (sub === "resetar") {
    audit("resetar", u.id, { giros: i.options.getBoolean("giros") ?? false });
    return doReset(i, u, i.options.getBoolean("giros") ?? false);
  }
  const c = repo.getCharacter(u.id);
  if (!c) return i.reply(notice("Esse jogador não tem ficha."));
  if (sub === "area") {
    const area = i.options.getString("area", true) as (typeof AREAS)[number];
    repo.setArea(u.id, area);
    audit("area", u.id, { area });
    return i.reply(notice(`${e("trofeu-regional")} **${u.username}** agora está em **${AREA_LABEL[area]}**.`, OK));
  }
  if (sub === "dar") {
    const coins = i.options.getInteger("moedas") ?? 0;
    const shards = i.options.getInteger("shards") ?? 0;
    const xp = i.options.getInteger("xp") ?? 0;
    const mat = i.options.getString("material") as MaterialId | null;
    const qty = i.options.getInteger("quantidade") ?? 1;
    const slot = i.options.getString("item") as GearSlot | null;
    const rarity = (i.options.getString("raridade") ?? "comum") as ItemRarity;
    const item = slot ? rollItem(Math.random, slot, rarity) : null;
    repo.grant(u.id, { coins, materials: mat ? { [mat]: qty } : {}, items: item ? [item] : [] }, `admin ${i.user.username}`);
    if (xp) repo.progress.adminXp(staff, u.id, xp, "/admin dar");
    const sh = shards ? repo.grantShards(u.id, shards, `admin ${i.user.username}`) : null;
    if (sh && !sh.ok) return i.reply(notice(sh.error));
    audit("dar", u.id, { coins, shards, xp, material: mat, qty, item: item ? { slot: item.slot, rarity: item.rarity } : null });
    const got = [coins ? `${e("moeda-jogo")} ${coins}` : "", shards ? `${e("moeda-premium")} ${shards} Ego Shards` : "", xp ? `${e("xp")} ${xp} XP` : "", mat ? `${qty}× ${MATERIAL_LABEL[mat]}` : "", item ? itemName(item) : ""].filter(Boolean).join(" · ");
    return i.reply(notice(`Dado para **${u.username}**: ${got || "nada"}`, OK));
  }
  if (sub === "xp") {
    const qty = i.options.getInteger("quantidade", true);
    const motivo = i.options.getString("motivo", true).trim();
    if (!motivo) return i.reply(notice("Informe o motivo."));
    const r = repo.progress.adminXp(staff, u.id, qty, motivo);
    return i.reply(notice(`${e("xp")} **${u.username}**: ${r.delta >= 0 ? "+" : ""}${r.delta} XP (${motivo}) · nível ${r.before.level} → **${r.after.level}** · total ${r.after.xpTotal}`, OK));
  }
  if (sub === "consultar") {
    const what = i.options.getString("o_que", true);
    const screen =
      what === "xp"
        ? adminXpScreen(repo, c)
        : what === "pagamentos"
          ? adminXpScreen(repo, c, "char")
          : what === "pagamentos_maestria"
            ? adminXpScreen(repo, c, "mastery")
            : what === "missoes"
              ? adminMissionsScreen(repo, c)
              : what === "maestria"
                ? adminMasteryScreen(repo, c)
                : what === "treino"
                  ? adminTrainingScreen(repo, c)
                  : [
                      text(
                        `## Auditoria · ${c.name}\n${
                          repo.progress
                            .auditLog(15, u.id)
                            .map((a) => `\`${new Date(a.createdAt).toISOString().slice(5, 16).replace("T", " ")}\` <@${a.staffId}> **${a.action}** ${a.data}`)
                            .join("\n")
                            .slice(0, 3800) || "nada"
                        }`,
                      ),
                    ];
    return i.reply({ ...view(card(BRAND, screen), { ephemeral: true }), allowedMentions: { parse: [] } });
  }
  if (sub === "missao") {
    const mid = i.options.getString("missao", true).trim();
    const acao = i.options.getString("acao", true);
    if (acao === "ajustar") {
      const p = i.options.getInteger("progresso");
      if (p === null) return i.reply(notice("Informe o progresso."));
      const r = repo.progress.adminMissionAdjust(staff, u.id, mid, p);
      if (!r.ok) return i.reply(notice(r.error));
      return i.reply(notice(`${e("missao")} \`${mid}\` de **${u.username}**: ${r.row.progress}/${r.row.goal}${r.completed.length ? ` · concluída(s): ${r.completed.map((m) => m.missionId).join(", ")}` : ""}`, OK));
    }
    const r = repo.progress.adminMissionReset(staff, u.id, mid);
    if (!r.ok) return i.reply(notice(r.error));
    return i.reply(notice(`${e("missao")} \`${mid}\` de **${u.username}** reiniciada.${r.wasPaid ? " A recompensa já tinha sido paga e não será paga de novo." : ""}`, OK));
  }
  if (sub === "evento") {
    const ev = i.options.getString("evento", true).trim();
    const done = repo.progress.recordOfficialEvent(u.id, ev, staff);
    return i.reply(notice(`${e("trofeu-copa")} Participação de **${u.username}** no evento \`${ev}\` registrada.${done.length ? ` Concluiu: ${done.map((m) => m.def.name).join(", ")}.` : ""}`, OK));
  }
}

// ---------- botões e menus ----------

async function onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
  const [cmd, owner, action, ...args] = i.customId.split("|");
  if (cmd === "fc") return ficha.onComponent(i);
  if (cmd === "fr") return i.isButton() ? ficha.onReviewButton(i) : undefined;
  if (cmd === "ps") return i.isButton() ? personagem.onButton(i) : undefined;
  if (cmd === "pr") return i.isButton() ? personagem.onReviewButton(i) : undefined;
  if (cmd === "ev" || cmd === "eva") return events.onComponent(i);
  if (cmd === "bl" || cmd === "bla") return blueLock.onComponent(i);
  if (cmd === "tut") return tutorial.onComponent(i);
  if (cmd === "metro") return i.isButton() ? metro.onButton(i) : undefined;
  if (cmd === "vaga") return i.isButton() ? (owner === "ok" || owner === "nao" ? vagas.onDecision(i) : vagas.onButton(i)) : undefined;
  if (cmd === "lp") return premium.onComponent(i);
  if (cmd === "bp") return pass.onComponent(i);
  if (cmd === "teste" && owner === i.user.id) {
    const target = args[0] ?? owner;
    const on = action === "liberar";
    repo.progress.audit(owner, `teste-${action}`, target, { botao: true });
    const r = on ? repo.testUnlock(target) : repo.testReset(target);
    const v = testModeView(owner, target, target === owner ? "você" : target, r, on);
    return i.update({ components: [...v.components] } as never);
  }
  if (owner && owner !== i.user.id && cmd !== "ranking") return i.reply(notice("Esse painel é de outra pessoa. Use o comando você mesmo."));
  const uid = i.user.id;

  const c = repo.getCharacter(uid);
  if (!c && cmd !== "ranking") return i.reply(notice(`Você ainda não tem ficha. Use **/ficha** em <#${FICHA_CFG.channel}>.`, BRAND));

  switch (cmd) {
    case "perfil":
      repo.tutorial.mark(uid, "perfil");
      return mostrar(i, profileColor(repo, uid), () => profileScene(repo, whoOf(i.user), true));

    case "traco": {
      let msg = "";
      if (action === "girar") {
        const r = repo.rollTrait(uid);
        msg = !r.ok ? r.error : r.roll.rarity === "mitica" ? "Você tirou um **Traço Mítico**! Escolha um dos três." : `Novo traço: **${getTrait(r.roll.trait)?.name ?? r.roll.trait}**`;
      } else if (action === "regirar") {
        const r = repo.rerollTrait(uid, Number(args[0]));
        msg = !r.ok ? r.error : r.roll.rarity === "mitica" ? `Você tirou um **Traço Mítico**! Escolha um dos três para o espaço ${Number(args[0]) + 1}.` : `Novo traço no espaço ${Number(args[0]) + 1}: **${getTrait(r.roll.trait)?.name ?? r.roll.trait}**`;
      } else if (action === "escolher") {
        const r = repo.chooseTrait(uid, args[0]);
        msg = r.ok ? "Traço Mítico escolhido!" : r.error;
      }
      const fresh = repo.getCharacter(uid)!;
      const lastRar = fresh.traitPending ? "mitica" : getTrait(fresh.traits.at(-1) ?? "")?.rarity ?? "comum";
      return mostrar(i, RARITY_COLOR[lastRar], () => traitsScene(fresh, msg), { noLugar: action !== "ver" });
    }

    case "attr": {
      const amount = Number(action === "ver" ? args[0] : action === "add" ? args[1] : action === "auto" ? args[1] : args[0]) || 1;
      let msg = "";
      if (action === "add") {
        const r = repo.spendPoints(uid, args[0] as AttrKey, amount);
        msg = r.ok ? `+${amount} em ${args[0]}` : r.error;
      } else if (action === "auto") {
        repo.setAutoAttrs(uid, args[0] === "1");
        msg = args[0] === "1" ? "Automático ligado: os pontos foram distribuídos" : "Automático desligado";
      } else if (action === "reset") {
        const r = repo.resetAttrs(uid);
        msg = r.ok ? "Pontos devolvidos" : r.error;
      }
      const fresh = repo.getCharacter(uid)!;
      return mostrar(i, BRAND, () => attributesScene(fresh, amount, msg));
    }

    case "giro": {
      if (action === "girar") {
        const n = args[0] === "10" ? 10 : 1;
        const r = repo.spin(uid, n, undefined, args[1] === "gratis");
        if (!r.ok) return i.reply(notice(`${e("moeda-jogo")} ${r.error}`));
        await i.update(cenaEdit(RARITY_COLOR.lendaria, spinningScene(n === 10 ? "Girando 10×" : "Girando")));
        // o resultado é desenhado enquanto a animação roda
        const animada = melhorAnimada(r.results.map((x) => x.lineage.id));
        const [cena] = await Promise.all([gachaResultScene(r.character, r.results, animada), new Promise((ok) => setTimeout(ok, 2200))]);
        if (animada) await tocarAnimacao(animada, () => i.editReply(cenaEdit(RARITY_COLOR.lendaria, animacaoScene(animada))));
        const best = r.results.map((x) => x.rarity).sort((a, b) => ["comum", "rara", "epica", "lendaria", "mitica"].indexOf(b) - ["comum", "rara", "epica", "lendaria", "mitica"].indexOf(a))[0];
        return responder(i, RARITY_COLOR[best], cena);
      }
      return mostrar(i, RARITY_COLOR.lendaria, () => gachaScene(c!));
    }

    case "lin": {
      let picked: string | null = null;
      let msg = "";
      if (action === "pick" && i.isStringSelectMenu()) picked = i.values[0];
      if (action === "set") {
        const r = repo.setLineage(uid, Number(args[0]), args[1]);
        picked = args[1];
        msg = r.ok ? `${getLineage(args[1])?.name} no ${args[0] === "0" ? "espaço principal" : `espaço ${Number(args[0]) + 1}`}` : r.error;
      }
      if (action === "tirar") {
        const slot = c!.lineages.indexOf(args[0]);
        const r = repo.setLineage(uid, slot, null);
        picked = args[0];
        msg = r.ok ? "Linhagem tirada do espaço" : r.error;
      }
      const cor = RARITY_COLOR[(picked && getLineage(picked)?.rarity) || ""] ?? BRAND;
      return mostrar(i, cor, () => lineagesScene(repo, repo.getCharacter(uid)!, picked, msg));
    }

    case "mochila": {
      if (action === "ver") {
        return mostrar(i, BRAND, () => backpackScene(repo, repo.getCharacter(uid)!));
      }
      if (action === "mats" || action === "fundir") {
        const r = action === "fundir" ? repo.fuseEssence(uid, args[0] as MaterialId) : null;
        const msg = !r ? "" : r.ok ? `Fusão feita: +1 ${MATERIAL_LABEL[Object.keys(r.gained!)[0] as MaterialId].toLowerCase()}` : r.error;
        return mostrar(i, BRAND, async () => ({ parts: materialsScreen(repo.getCharacter(uid)!, msg), files: [] }));
      }
      const itemId = action === "item" && i.isStringSelectMenu() ? i.values[0] : action === "tirar" ? args[1] : args[0];
      let msg = "";
      let confirm = false;
      if (action === "equipar") {
        const r = repo.equip(uid, itemId);
        msg = r.ok ? "Equipado" : r.error;
      } else if (action === "tirar") {
        repo.unequip(uid, args[0] as GearSlot);
        msg = "Desequipado";
      } else if (action === "up") {
        const antes = repo.items(uid).find((x) => x.id === itemId);
        const r = repo.upgrade(uid, itemId, undefined, args[1] === "cristal");
        msg = r.ok ? (r.success ? `${e("xp")} Sucesso! Agora +${r.item!.plus}: ${itemChanges(antes!, r.item!).join(", ") || "nenhum número mudou ainda"}` : `Falhou (${Math.round((r.chance ?? 0) * 100)}%). A garantia subiu.`) : r.error;
      } else if (action === "lapidar") {
        const antes = repo.items(uid).find((x) => x.id === itemId);
        const r = repo.polish(uid, itemId, args[1] === "1");
        msg = r.ok ? `Qualidade em **${r.item!.quality}%**: ${itemChanges(antes!, r.item!).join(", ") || "nenhum número mudou ainda"}` : r.error;
      } else if (action === "reforjar") {
        const r = repo.reforge(uid, itemId, Number(args[1]));
        msg = r.ok ? "Efeito reforjado" : r.error;
      } else if (action === "desmontar") {
        if (args[1] !== "1") confirm = true;
        else {
          const r = repo.dismantle(uid, itemId);
          const fresh = repo.getCharacter(uid)!;
          return mostrar(i, BRAND, () => backpackScene(repo, fresh, r.ok ? "Item desmontado: materiais na mochila" : r.error), { noLugar: true });
        }
      }
      const fresh = repo.getCharacter(uid)!;
      const it = repo.items(uid).find((x) => x.id === itemId);
      if (!it) return mostrar(i, BRAND, () => backpackScene(repo, fresh, "Item não encontrado"), { noLugar: true });
      return mostrar(i, RARITY_COLOR[it.rarity], () => itemScene(repo, fresh, it, msg, confirm), { noLugar: true });
    }

    case "missoes": {
      let msg = "";
      if (action === "checkin") {
        const r = repo.checkin(uid);
        msg = r.ok ? "Check-in feito!" : r.error;
      }
      repo.tutorial.mark(uid, "missoes");
      // missões concluem e pagam sozinhas (sem botão de resgate): aqui só mostra o estado do banco
      const tab = args[0] === "semanal" ? "semanal" : "diaria";
      const fresh = repo.getCharacter(uid)!;
      return mostrar(i, OK, () => missionsScene(repo, fresh, msg, tab), { rows: missionsRows(repo, fresh, tab) });
    }

    case "treino": {
      let msg = "";
      let confirm: AttrKey | undefined;
      const attr = (action === "escolher" && i.isStringSelectMenu() ? i.values[0] : args[0]) as AttrKey;
      if (action === "escolher" || action === "foco") {
        const cur = repo.progress.training.view(uid)?.cycle;
        // trocar um foco em andamento pede confirmação (descarta as sessões)
        if (cur && cur.status === "active" && cur.attr !== attr && cur.sessions > 0 && args[1] !== "1") confirm = attr;
        else {
          const r = repo.progress.chooseFocus(uid, attr);
          msg = r.ok ? `Foco em ${ATTR_LABEL[attr]}: ciclo iniciado${r.abandoned ? ` (ciclo de ${ATTR_LABEL[r.abandoned.attr]} encerrado sem ponto)` : ""}` : r.error;
        }
      }
      return mostrar(i, BRAND, () => trainingScene(repo, repo.getCharacter(uid)!, { msg, confirm }));
    }

    case "build": {
      let msg = "";
      if (action === "salvar") {
        const r = repo.progress.builds.save(uid, Number(args[0]));
        msg = r.ok ? `Configuração atual salva na Build ${Number(args[0]) + 1}` : r.error;
      } else if (action === "trocar") {
        const r = repo.progress.builds.swap(uid, Number(args[0]));
        msg = r.ok ? `Agora usando a Build ${Number(args[0]) + 1}` : r.error;
      }
      return mostrar(i, BRAND, () => buildsScene(repo, repo.getCharacter(uid)!, msg));
    }

    case "ranking":
      return mostrar(i, RARITY_COLOR.lendaria, () => rankingScene(repo, args[0] as RankKind, uid, avatarOf), { noLugar: true });
  }
}

// ---------- RP automático ----------

/** Canal pai (thread → canal) e categoria, do mais próximo ao mais distante. */
function parentsOf(m: Message): string[] {
  const out: string[] = [];
  const ch = m.channel;
  if (!("parentId" in ch) || !ch.parentId) return out;
  out.push(ch.parentId);
  if (ch.isThread() && ch.parent?.parentId) out.push(ch.parent.parentId);
  return out;
}

client.on(Events.MessageCreate, (m) => void welcome.onMessage(m));
client.on(Events.MessageCreate, (m) => {
  if (!RP_ON) return;
  // bots, webhooks, mensagens de sistema e DMs não contam
  if (m.author.bot || m.webhookId || m.system || !m.inGuild()) return;
  try {
    repo.progress.rp.onMessage({
      messageId: m.id,
      authorId: m.author.id,
      channelId: m.channelId,
      parents: parentsOf(m),
      content: m.content,
      createdAt: m.createdTimestamp,
    });
  } catch (err) {
    console.error("RP:", err);
  }
});

// ---------- avisos (missão concluída, nível, maestria, treino) ----------

function startNotifications() {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      for (const n of repo.progress.pendingNotifications(20)) {
        // marca antes de enviar: DM fechada não fica tentando para sempre (o histórico fica no banco)
        repo.progress.markDelivered(n.id);
        const cena = await notificationScene(n.kind, JSON.parse(n.data));
        if (!cena) continue;
        const user = await client.users.fetch(n.discordId).catch(() => null);
        if (user) await user.send(cenaEdit(OK, cena)).catch(() => {});
      }
    } finally {
      busy = false;
    }
  };
  setInterval(() => void tick().catch((err) => console.error("avisos:", err)), 10_000);
}

// ---------- anúncios de drop raro ----------

function startAnnouncements() {
  const tick = async () => {
    const channelId = repo.getSetting("announce_channel");
    if (!channelId) return;
    const last = Number(repo.getSetting("announce_last") ?? repo.lastDropId());
    const rows = repo.dropsSince(last);
    if (!rows.length) return;
    repo.setSetting("announce_last", String(rows[rows.length - 1].id));
    const ch = await client.channels.fetch(channelId).catch(() => null);
    if (!ch || !ch.isSendable()) return;
    for (const r of rows) {
      const data = JSON.parse(r.data) as { items?: { slot: GearSlot; rarity: ItemRarity; plus: number }[]; lineages?: { id: string; rarity: string }[] };
      const items = (data.items ?? []).filter((x) => x.rarity === "epica" || x.rarity === "lendaria");
      const lins = (data.lineages ?? []).filter((x) => x.rarity === "lendaria" || x.rarity === "mitica");
      if (!items.length && !lins.length) continue;
      const name = repo.getCharacter(r.discordId)?.name ?? "Alguém";
      const lines = [
        ...items.map((x) => `${e(x.slot === "luvas" ? "luvas-goleiro" : x.slot)} ${itemName({ slot: x.slot, rarity: x.rarity, plus: x.plus ?? 0 })}`),
        ...lins.map((x) => `${e(`raridade-${x.rarity}`)} Linhagem **${getLineage(x.id)?.name ?? x.id}** no giro`),
      ];
      const top = lins.some((x) => x.rarity === "mitica") ? "mitica" : lins.length || items.some((x) => x.rarity === "lendaria") ? "lendaria" : "epica";
      await ch.send({ ...cenaEdit(RARITY_COLOR[top], await announceScene(name, lines, top)), allowedMentions: { parse: [] } }).catch((err) => console.error("anúncio:", err));
    }
  };
  setInterval(() => void tick().catch((err) => console.error(err)), 15_000);
}

client.once(Events.ClientReady, () => startSalesNotices(client, repo));

void BAD;
await client.login(TOKEN).catch((err) => {
  if ((RP_ON || WELCOME_ON) && /disallowed intents/i.test(String(err?.message ?? err))) {
    console.error(
      "O Discord recusou um intent privilegiado. Em Developer Portal → Bot → Privileged Gateway Intents, ligue" +
        (RP_ON ? " Message Content Intent (RP automático; ou EGO_RP=0)" : "") +
        (RP_ON && WELCOME_ON ? " e" : "") +
        (WELCOME_ON ? " Server Members Intent (DM de boas-vindas; ou EGO_WELCOME=0)" : "") +
        ".",
    );
    process.exit(1);
  }
  throw err;
});
