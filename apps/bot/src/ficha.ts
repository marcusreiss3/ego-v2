// Criação de ficha guiada (/ficha): chat privado e temporário por jogador, etapas Nome → Idade → Sexo →
// Linhagem → Aparência → Revisão, tudo salvo no banco a cada passo. Depois vai para a análise dos registradores
// (aprovar/recusar com motivo). Interface em Components V2: um container principal que é atualizado no lugar.

import { fileURLToPath } from "node:url";
import { GACHA_ODDS, getLineage, getTrait } from "@ego/content";
import {
  FICHA_RULES,
  FICHA_STEPS,
  draftMissing,
  fichaAgeProblem,
  fichaNameProblem,
  tidy,
  type Appearance,
  type FichaData,
  type FichaDraft,
  type FichaImage,
  type FichaRecord,
  type FichaStep,
  type FichaTraitRoll,
  type Repo,
} from "@ego/db";
import {
  AttachmentBuilder,
  ChannelType,
  FileUploadBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
  type Attachment,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type ContainerBuilder,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type ThreadChannel,
  type User,
} from "discord.js";
import { etapasArt, faixaArt, fichaArt, linhagemArt, tracosArt, type Etapa, type Faixa } from "./art/telas";
import { COR } from "./art/kit";
import { animacaoScene, finalScene, temGiroAnimado, tocarAnimacao } from "./giro-linhagem";
import { lineageBlock, spinningScene } from "./screens";
import { BAD, BRAND, ButtonStyle, OK, RARITY_COLOR, RARITY_LABEL, bar, btn, card, comArte, e, emoOu, emojiUrl, gallery, notice, ou, row, section, sep, text, type Cena, type Part } from "./ui";
import type { Cargos } from "./cargos";
import { STAFF_ROLE, canReviewFicha } from "./staff";
import { tutorialInvite } from "./tutorial";
import { traitBlock, traitLine, traitOddsLine } from "./traits-ui";

// ---------- configuração ----------

/** Servidor oficial: a análise fica em #fichas-confirmadas (só a Staff vê) e a aprovada sai em #fichas-resultados (público). */
const OFICIAL = { channel: "1576076741531934807", review: "1576076881403576452", done: "1576076880879288392" };

/** No servidor oficial basta FICHA_CHANNEL; em outro, tudo cai no mesmo canal. A variável de cada canal sempre vale. */
export function canaisDeFicha(env: Record<string, string | undefined>) {
  const channel = env.FICHA_CHANNEL || "1573936106842619905";
  const base = channel === OFICIAL.channel ? OFICIAL : { review: channel, done: channel };
  return { channel, review: env.FICHA_REVIEW_CHANNEL || base.review, done: env.FICHA_DONE_CHANNEL || base.done };
}
export const FICHA_CFG = canaisDeFicha(process.env);

/** Abertura das fichas: 19/12/2026, 14:30 de Brasília. Antes disso o /ficha só avisa o horário; depois abre sozinho. */
export const FICHA_OPENS_AT = Date.parse("2026-12-19T14:30:00-03:00");
export const fichaOpen = (now = Date.now()) => now >= FICHA_OPENS_AT;

/** Reserva: se a trilha de etapas não puder ser desenhada. */
const BANNER_FILE = fileURLToPath(new URL("../assets/ficha-banner.png", import.meta.url));
const BANNER_NAME = "ficha-banner.png";
/** Tempo até apagar o chat temporário depois de enviar/cancelar. */
const THREAD_TTL_MS = 20_000;

// ---------- textos das etapas ----------

const STEP_INFO: Record<FichaStep, { title: string; emoji: string; todo: string }> = {
  nome: { title: "Nome", emoji: "✍️", todo: `Digite o nome do seu personagem (de ${FICHA_RULES.nameMin} a ${FICHA_RULES.nameMax} caracteres).\n-# Sem nome de linhagem (ex.: Isagi, Nagi, Bachira).` },
  idade: { title: "Idade", emoji: "🎂", todo: `Digite a idade do seu personagem (de ${FICHA_RULES.ageMin} a ${FICHA_RULES.ageMax} anos).` },
  sexo: { title: "Sexo", emoji: "👤", todo: "Escolha o sexo do seu personagem." },
  linhagem: {
    title: "Linhagem",
    emoji: "🧬",
    todo: `Gire sua linhagem: você tem **${FICHA_RULES.rolls} giros iniciais**, com as mesmas chances do \`/giro\`. Depois de cada giro, gire de novo ou siga com o resultado.\n-# Giros usados não voltam, nem cancelando a ficha.`,
  },
  traco: {
    title: "Traço",
    emoji: "✨",
    todo: "Gire o **traço** do seu personagem: uma característica nata que vale em campo. Você tem **1 giro inicial**.\nDe Comum a Lendária o traço sai direto; na **Mítica** você escolhe 1 de 3 Traços Míticos.\n-# O giro não volta, nem cancelando a ficha.",
  },
  aparencia: { title: "Aparência", emoji: "🖼️", todo: "Envie uma imagem do personagem que será sua aparência (PNG, JPG, WEBP ou GIF, até 8 MB)." },
  revisao: { title: "Revisão", emoji: "📋", todo: "Confira tudo. Se estiver certo, envie para a análise dos registradores." },
};

/** Ícone de cada etapa (assets/icons) e o emoji genérico enquanto o do app não subiu. */
const STEP_ICON: Record<FichaStep, string> = { nome: "ficha-nome", idade: "ficha-idade", sexo: "ficha-sexo", linhagem: "ficha-linhagem", traco: "ficha-traco", aparencia: "ficha-aparencia", revisao: "check-in" };
const eu = (s: FichaStep) => ou(STEP_ICON[s], STEP_INFO[s].emoji);

const SEX_LABEL = { masculino: "Masculino", feminino: "Feminino" } as const;

const fid = (owner: string, action: string, ...args: (string | number)[]) => ["fc", owner, action, ...args].join("|");
const mid = (owner: string, kind: string) => ["fcm", owner, kind].join("|");

const lineageLine = (id: string) => {
  const l = getLineage(id);
  return l ? `${e(`raridade-${l.rarity}`)} **${l.name}** · ${RARITY_LABEL[l.rarity]} · ${l.position === "goleiro" ? "Goleiro" : "Linha"} · ${l.style}` : id;
};
const appearanceLine = (a: Appearance) => `**${a.character}** — *${a.work}*`;

// ---------- imagem enviada ----------

const IMAGE_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const extOf = (att: Attachment) => IMAGE_EXT[(att.contentType ?? "").split(";")[0]];

export function imageProblem(att: Attachment): string | null {
  if (!extOf(att)) return "🖼️ Envie uma imagem PNG, JPG, WEBP ou GIF.";
  if (att.size > FICHA_RULES.imageMaxBytes) return "🖼️ A imagem passa de 8 MB.";
  return null;
}

export async function downloadImage(att: Attachment): Promise<FichaImage | null> {
  const res = await fetch(att.url).catch(() => null);
  if (!res?.ok) return null;
  return { data: new Uint8Array(await res.arrayBuffer()), name: `aparencia.${extOf(att)}` };
}

// ---------- tela principal ----------

export interface PanelCtx {
  rollsLeft: number;
  /** A aparência do rascunho já é de outra ficha. */
  taken: boolean;
  image: FichaImage | null;
  /** Giro em andamento (animação). */
  spinning?: boolean;
  /** Linhagem cuja animação própria está tocando (dentro do giro em andamento). */
  animada?: string | null;
  /** Giro inicial de traço (null = ainda não girou). */
  traitRoll?: FichaTraitRoll | null;
  /** Estado final (enviada). */
  sent?: FichaRecord;
}

export interface Panel {
  container: ContainerBuilder;
  files: AttachmentBuilder[];
}

function progress(d: FichaDraft): string {
  const total = FICHA_STEPS.length;
  const idx = d.step === "revisao" ? total : FICHA_STEPS.indexOf(d.step);
  const missing = new Set(draftMissing(d));
  const track = FICHA_STEPS.map((s) => {
    const label = STEP_INFO[s].title;
    if (s === d.step) return `▸ **${label}**`;
    return missing.has(s) ? `◻ ${label}` : `${ou("concluido", "✅")} ${label}`;
  }).join("  ");
  const pct = Math.round((idx / total) * 100);
  const head = d.step === "revisao" ? `Todas as ${total} etapas preenchidas` : `Etapa ${idx + 1} de ${total} · faltam ${total - idx}`;
  return `${head}\n\`${bar(idx, total, 15)}\` **${pct}%**\n-# ${track}`;
}

function previewLines(d: FichaDraft): string {
  const out: string[] = [];
  if (d.name) out.push(`${eu("nome")} **Nome** ${d.name}`);
  if (d.age != null) out.push(`${eu("idade")} **Idade** ${d.age} anos`);
  if (d.sex) out.push(`${eu("sexo")} **Sexo** ${SEX_LABEL[d.sex]}`);
  if (d.lineage) out.push(`${eu("linhagem")} **Linhagem** ${lineageLine(d.lineage)}`);
  if (d.trait) out.push(`${eu("traco")} **Traço** ${traitLine(d.trait)}`);
  if (d.appearance && d.appearanceConfirmed) out.push(`${eu("aparencia")} **Aparência** ${appearanceLine(d.appearance)}`);
  return out.join("\n");
}

function oddsLine(): string {
  return `-# ${(["comum", "rara", "epica", "lendaria", "mitica"] as const).map((r) => `${RARITY_LABEL[r]} ${(GACHA_ODDS[r] * 100).toLocaleString("pt-BR")}%`).join(" · ")} (goleiro não tem mítica)`;
}

/** Corpo da etapa atual: o que fazer, conteúdo e botões. */
async function resultScene(d: FichaDraft, ctx: PanelCtx): Promise<Cena | null> {
  if (ctx.spinning && ctx.animada) return animacaoScene(ctx.animada);
  if (ctx.spinning) return d.step === "linhagem" || d.step === "traco" ? spinningScene(d.step === "linhagem" ? "Girando sua linhagem" : "Sorteando seu traço") : null;
  if (d.step === "linhagem") {
    const show = d.rolled ?? d.lineage;
    if (!show) return null;
    if (d.rolled && temGiroAnimado(d.rolled)) {
      const fim = finalScene(d.rolled);
      return { parts: [...fim.parts, text(lineageBlock(d.rolled))], files: fim.files };
    }
    return comArte("linhagem", `Linhagem ${getLineage(show)!.name}`, () => linhagemArt(show, { rotulo: d.rolled ? "Resultado do giro" : "Linhagem atual" }), (art) => [art ?? section(`## ${lineageLine(show)}`, emojiUrl(`raridade-${getLineage(show)!.rarity}`)), text(lineageBlock(show))]);
  }
  const tr = ctx.traitRoll;
  if (d.step === "traco" && tr) {
    const escolha = tr.rarity === "mitica" && !tr.trait;
    const ids = escolha ? (tr.choices ?? []) : [tr.trait!];
    return comArte("traco", escolha ? "Escolha um dos três Traços Míticos" : `Traço ${getTrait(ids[0])?.name}`, () => tracosArt(ids, { titulo: escolha ? "Traço Mítico!" : "Seu traço", rotulo: escolha ? "Escolha um dos três" : "Resultado do giro", livres: 3, escolha }), (art) => (art ? [art] : ids.map((x) => text(traitBlock(x)))));
  }
  return null;
}

/** Trilha Nome → Aparência do topo. */
const trackArt = (d: FichaDraft) => {
  const missing = new Set(draftMissing(d)), total = FICHA_STEPS.length, rev = d.step === "revisao";
  const idx = rev ? total : FICHA_STEPS.indexOf(d.step as (typeof FICHA_STEPS)[number]);
  return etapasArt({ rotulo: rev ? "Criação de ficha · revisão" : `Criação de ficha · etapa ${idx + 1} de ${total}`, titulo: STEP_INFO[d.step].title, icone: STEP_ICON[d.step], cenario: "bg-corredor", lado: `${Math.round((idx / total) * 100)}%`, etapas: FICHA_STEPS.map((s): Etapa => ({ nome: STEP_INFO[s].title, icone: STEP_ICON[s], feita: !missing.has(s), atual: s === d.step })) });
};

/** Os dados da ficha no formato do desenho. */
const artData = (x: FichaData, image: FichaImage | null) => ({ nome: x.name, idade: x.age, sexo: SEX_LABEL[x.sex], linhagem: x.lineage, traco: x.trait, personagem: x.appearance.character, obra: x.appearance.work, imagem: image ? Buffer.from(image.data) : null });

function stepBody(d: FichaDraft, ctx: PanelCtx, imageUrl: string | null, res: Cena | null): Part[] {
  const o = d.discordId;
  const parts: Part[] = [text(`### Nesta etapa\n${STEP_INFO[d.step].todo}`)];
  switch (d.step) {
    case "nome":
      parts.push(row(btn(fid(o, "nome"), d.name ? `Mudar nome (${d.name})`.slice(0, 80) : "Digitar nome", { style: ButtonStyle.Primary })));
      break;
    case "idade":
      parts.push(row(btn(fid(o, "idade"), d.age != null ? `Mudar idade (${d.age})` : "Digitar idade", { style: ButtonStyle.Primary })));
      break;
    case "sexo":
      parts.push(
        row(
          btn(fid(o, "sexo", "masculino"), "Masculino", { style: d.sex === "masculino" ? ButtonStyle.Success : ButtonStyle.Primary }).setEmoji("♂️"),
          btn(fid(o, "sexo", "feminino"), "Feminino", { style: d.sex === "feminino" ? ButtonStyle.Success : ButtonStyle.Primary }).setEmoji("♀️"),
        ),
      );
      break;
    case "linhagem": {
      const used = FICHA_RULES.rolls - ctx.rollsLeft;
      parts.push(text(`${e("giro")} **Giros iniciais** ${"●".repeat(used)}${"○".repeat(ctx.rollsLeft)} · ${ctx.rollsLeft} de ${FICHA_RULES.rolls} restante(s)\n${oddsLine()}`));
      if (ctx.spinning) {
        parts.push(...(res?.parts ?? []));
        break;
      }
      const show = d.rolled ?? d.lineage;
      if (show) {
        parts.push(...(res?.parts ?? []));
      }
      const none = ctx.rollsLeft <= 0;
      const btns = [
        btn(fid(o, "girar", "linha", used), show ? "Girar de novo · Linha" : "Girar · Linha", { style: show ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "bola", disabled: none }),
        btn(fid(o, "girar", "goleiro", used), show ? "Girar de novo · Goleiro" : "Girar · Goleiro", { style: show ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "luvas-goleiro", disabled: none }),
      ];
      if (show) btns.push(btn(fid(o, "aceitar"), `Seguir com ${getLineage(show)!.name}`.slice(0, 80), { style: ButtonStyle.Success }));
      parts.push(row(...btns));
      if (none && !show) parts.push(text("-# Sem giros e sem resultado: fale com a staff."));
      break;
    }
    case "traco": {
      const tr = ctx.traitRoll;
      parts.push(text(`${e("giro")} **Giro de traço** ${tr ? "●" : "○"} · ${tr ? 0 : 1} de 1 restante
${traitOddsLine()}`));
      if (ctx.spinning) {
        parts.push(...(res?.parts ?? []));
        break;
      }
      if (!tr) {
        parts.push(row(btn(fid(o, "tgirar"), "Girar traço", { style: ButtonStyle.Primary, icon: "giro" })));
        break;
      }
      if (tr.rarity === "mitica" && !tr.trait) {
        parts.push(text(`## ${e("raridade-mitica")} TRAÇO MÍTICO!
Você tirou a faixa mais rara. Escolha **um** dos três Traços Míticos:`), ...(res?.parts ?? []));
        parts.push(row(...(tr.choices ?? []).map((id) => btn(fid(o, "tescolher", id), getTrait(id)?.name ?? id, { style: ButtonStyle.Primary, icon: "raridade-mitica" }))));
        break;
      }
      const t = getTrait(tr.trait!)!;
      parts.push(...(res?.parts ?? []));
      parts.push(row(btn(fid(o, "taceitar"), `Seguir com ${t.name}`.slice(0, 80), { style: ButtonStyle.Success })));
      break;
    }
    case "aparencia": {
      if (!d.hasImage) {
        parts.push(row(btn(fid(o, "img"), "Enviar imagem", { style: ButtonStyle.Primary }).setEmoji(emoOu("ficha-aparencia", "🖼️"))));
        break;
      }
      if (imageUrl) parts.push(gallery(imageUrl));
      if (!d.appearance) {
        parts.push(text(`Imagem recebida. Agora diga **qual é o personagem** e **de qual obra** ele é.`));
      } else if (ctx.taken) {
        parts.push(text(`${ou("recusado", "⛔")} **Aparência já em uso**\n${appearanceLine(d.appearance)} já está registrado em outra ficha. Troque a aparência.`));
      } else {
        parts.push(text(`**Personagem** ${d.appearance.character}\n**Obra** ${d.appearance.work}\n${ou("concluido", "✅")} Disponível · confira se está certo e confirme.`));
      }
      parts.push(
        row(
          btn(fid(o, "def"), d.appearance ? "Corrigir personagem" : "Definir personagem", { style: d.appearance ? ButtonStyle.Secondary : ButtonStyle.Primary }).setEmoji(emoOu("editar", "✏️")),
          btn(fid(o, "conf"), "Confirmar personagem", { style: ButtonStyle.Success, disabled: !d.appearance || ctx.taken }).setEmoji(emoOu("concluido", "✅")),
          btn(fid(o, "trocar"), "Trocar de personagem", { style: ctx.taken ? ButtonStyle.Danger : ButtonStyle.Secondary }).setEmoji(emoOu("trocar", "🔁")),
        ),
      );
      break;
    }
    case "revisao": {
      if (d.rejectReason) parts.push(text(`> ${ou("aviso", "⚠️")} **Ficha recusada**${d.rejectedBy ? ` por <@${d.rejectedBy}>` : ""}\n> ${d.rejectReason.replace(/\n/g, "\n> ")}\n-# Ajuste o que for preciso e envie de novo.`));
      parts.push(sep(), text(`### Prévia da ficha\n${previewLines(d) || "—"}`));
      if (imageUrl) parts.push(gallery(imageUrl));
      if (ctx.taken) parts.push(text(`${ou("recusado", "⛔")} **Aparência já em uso** por outra ficha. Troque a aparência antes de enviar.`));
      const missing = draftMissing(d);
      if (missing.length) parts.push(text(`-# Falta: ${missing.map((s) => STEP_INFO[s].title).join(", ")}`));
      parts.push(row(btn(fid(o, "enviar"), "Enviar para análise", { style: ButtonStyle.Success, disabled: !!missing.length || ctx.taken }).setEmoji(emoOu("ficha-enviar", "📨"))));
      const edits = FICHA_STEPS.map((s) => btn(fid(o, "ir", s), STEP_INFO[s].title).setEmoji(emoOu(STEP_ICON[s], STEP_INFO[s].emoji)));
      for (let i = 0; i < edits.length; i += 5) parts.push(row(...edits.slice(i, i + 5)));
      break;
    }
  }
  return parts;
}

/** Container principal da criação (com banner no topo). */
export async function fichaPanel(d: FichaDraft, ctx: PanelCtx): Promise<Panel> {
  const topo = ctx.sent
    ? await comArte("ficha", `Ficha #${ctx.sent.id} enviada`, () => fichaArt(artData(ctx.sent!.data, ctx.image), { texto: "ENVIADA", cor: COR.marca, rotulo: `Ficha #${ctx.sent!.id}` }), (art) => [art ?? gallery(`attachment://${BANNER_NAME}`)])
    : await comArte("etapas", `Criação de ficha: ${STEP_INFO[d.step].title}`, () => trackArt(d), (art) => [art ?? gallery(`attachment://${BANNER_NAME}`)]);
  const desenhado = topo.files.length > 0;
  const res = ctx.sent ? null : await resultScene(d, ctx);
  const files = [...(desenhado ? topo.files : [new AttachmentBuilder(BANNER_FILE, { name: BANNER_NAME })]), ...(res?.files ?? [])];
  const imageUrl = ctx.image ? `attachment://${ctx.image.name}` : null;
  // a imagem só vai junto quando a tela a mostra (anexo sem uso atrasa a resposta)
  const mostra = !!ctx.image && (ctx.sent ? !desenhado : d.step === "aparencia" || d.step === "revisao");
  if (ctx.image && mostra) files.push(new AttachmentBuilder(Buffer.from(ctx.image.data), { name: ctx.image.name }));

  if (ctx.sent) {
    const parts: Part[] = [
      ...topo.parts,
      text(`## ${ou("ficha-enviar", "📨")} Ficha enviada\nSua ficha **#${ctx.sent.id}** foi para a análise dos registradores. Você recebe o resultado por mensagem direta.`),
      ...(desenhado ? [] : [sep(), text(previewLines({ ...d, ...ctx.sent.data, appearanceConfirmed: true })), ...(imageUrl ? [gallery(imageUrl)] : [])]),
      text("-# Este chat será apagado em instantes."),
    ];
    return { container: card(OK, parts), files };
  }

  const info = STEP_INFO[d.step];
  const color = ctx.taken && (d.step === "aparencia" || d.step === "revisao") ? BAD : BRAND;
  const parts: Part[] = [...topo.parts, ...(desenhado ? [] : [text(`## ${info.emoji} ${info.title}\n${progress(d)}`), sep()]), ...stepBody(d, ctx, imageUrl, res)];
  const prev = d.step !== "revisao" ? previewLines(d) : "";
  if (prev) parts.push(sep(), text(`-# Até agora\n${prev}`));
  parts.push(sep(), text(`-# 💾 Seu progresso fica salvo a cada passo. Se sair, use **/ficha** em <#${FICHA_CFG.channel}> para continuar de onde parou.`));
  const nav = [];
  if (d.reviewing && d.step !== "revisao") nav.push(btn(fid(d.discordId, "ir", "revisao"), "Voltar à revisão").setEmoji(emoOu("check-in", "📋")));
  else if (!d.reviewing && d.step !== "nome") nav.push(btn(fid(d.discordId, "voltar"), "Etapa anterior").setEmoji(emoOu("anterior", "◀️")));
  nav.push(btn(fid(d.discordId, "cancelar"), "Cancelar ficha", { style: ButtonStyle.Danger }));
  // durante o giro, sair da etapa faria o resultado aparecer por cima da tela nova
  if (ctx.spinning) for (const b of nav) b.setDisabled(true);
  parts.push(row(...nav));
  return { container: card(color, parts), files };
}

/** Ficha para os registradores (e versão final aprovada/recusada). */
export async function reviewCard(f: FichaRecord, image: FichaImage | null, rollsUsed: number, mode: "analise" | "final"): Promise<Panel> {
  const estado = f.status === "pendente" ? { texto: "EM ANÁLISE", cor: COR.marca } : f.status === "aprovada" ? { texto: "APROVADA", cor: COR.ok } : { texto: "RECUSADA", cor: COR.mal };
  const arte = await comArte("ficha", `Ficha #${f.id} de ${f.data.name}`, () => fichaArt(artData(f.data, image), { ...(mode === "final" ? { texto: "APROVADA", cor: COR.ok } : estado), rotulo: `Ficha #${f.id}` }), (art) => (art ? [art] : []));
  const desenhado = arte.files.length > 0;
  const files: AttachmentBuilder[] = [...arte.files];
  // na análise a imagem original vai inteira (a do cartão é cortada)
  const original = !!image && (mode === "analise" || !desenhado);
  if (image && original) files.push(new AttachmentBuilder(Buffer.from(image.data), { name: image.name }));
  const l = getLineage(f.data.lineage);
  const head =
    mode === "final"
      ? `## ${ou("concluido", "✅")} Ficha aprovada · ${f.data.name}\nJogador: <@${f.discordId}>`
      : f.status === "pendente"
        ? `## ${ou("check-in", "📋")} Ficha #${f.id} · em análise\nJogador: <@${f.discordId}> · enviada <t:${Math.floor(f.createdAt / 1000)}:R>`
        : f.status === "aprovada"
          ? `## ${ou("concluido", "✅")} Ficha #${f.id} · aprovada\nJogador: <@${f.discordId}> · por <@${f.reviewer}>`
          : `## ${ou("recusado", "❌")} Ficha #${f.id} · recusada\nJogador: <@${f.discordId}> · por <@${f.reviewer}>`;
  const body = [
    `${eu("nome")} **Nome** ${f.data.name}`,
    `${eu("idade")} **Idade** ${f.data.age} anos`,
    `${eu("sexo")} **Sexo** ${SEX_LABEL[f.data.sex]}`,
    `${eu("linhagem")} **Linhagem** ${lineageLine(f.data.lineage)}`,
    ...(f.data.trait ? [`${eu("traco")} **Traço** ${traitLine(f.data.trait)}`] : []),
    `${eu("aparencia")} **Aparência** ${appearanceLine(f.data.appearance)}`,
  ].join("\n");
  const parts: Part[] = desenhado ? [...arte.parts, text(`${head}${f.data.trait ? `\n${traitBlock(f.data.trait)}` : ""}`)] : [section(head, emojiUrl(`raridade-${l?.rarity ?? "comum"}`)), sep(), text(body)];
  if (image && original) parts.push(gallery(`attachment://${image.name}`));
  if (f.status === "recusada" && f.reason) parts.push(text(`> **Motivo:** ${f.reason.replace(/\n/g, "\n> ")}`));
  if (mode === "analise") {
    // aviso à Staff no topo enquanto a ficha espera análise (o ping só vale no envio: ver postReview)
    if (f.status === "pendente") parts.unshift(text(`<@&${STAFF_ROLE}> nova ficha para analisar`));
    parts.push(text(`-# Giros iniciais usados: ${rollsUsed}/${FICHA_RULES.rolls}`));
    if (f.status === "pendente")
      parts.push(row(btn(`fr|${f.id}|aprovar`, "Aprovar", { style: ButtonStyle.Success }).setEmoji(emoOu("concluido", "✅")), btn(`fr|${f.id}|recusar`, "Recusar", { style: ButtonStyle.Danger }).setEmoji(emoOu("recusado", "❌"))));
  }
  const color = mode === "final" ? RARITY_COLOR[l?.rarity ?? "comum"] : f.status === "pendente" ? BRAND : f.status === "aprovada" ? OK : BAD;
  return { container: card(color, parts), files };
}

// ---------- mensagens ----------

const msgOf = (p: Panel) => ({ components: [p.container], files: p.files, flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } });
/** Para editar: troca os anexos antigos pelos novos. */
const editOf = (p: Panel) => ({ components: [p.container], files: p.files, attachments: [], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } });

// ---------- lógica ----------

type AnyInteraction = ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction;

export function setupFicha(repo: Repo, client: Client, cargos: Cargos) {
  const F = repo.fichas;

  const ctxOf = (d: FichaDraft, extra: Partial<PanelCtx> = {}): PanelCtx => ({
    rollsLeft: F.rollsLeft(d.discordId),
    taken: !!(d.appearance && F.appearanceTaken(d.appearance, d.discordId)),
    image: d.hasImage ? F.draftImage(d.discordId) : null,
    traitRoll: F.traitRoll(d.discordId),
    ...extra,
  });
  const panelOf = (d: FichaDraft, extra: Partial<PanelCtx> = {}) => fichaPanel(d, ctxOf(d, extra));

  /** Depois de preencher uma etapa: próxima etapa (ou volta à revisão). */
  const advance = (d: FichaDraft) => {
    if (d.reviewing) d.step = "revisao";
    else {
      const i = FICHA_STEPS.indexOf(d.step as (typeof FICHA_STEPS)[number]);
      d.step = i >= 0 && i < FICHA_STEPS.length - 1 ? FICHA_STEPS[i + 1] : "revisao";
    }
    if (d.step === "revisao") d.reviewing = true;
  };

  const deleteLater = (threadId: string | null) => {
    if (!threadId) return;
    setTimeout(async () => {
      const t = (await client.channels.fetch(threadId).catch(() => null)) as ThreadChannel | null;
      if (!t) return;
      await t.delete("ficha encerrada").catch(async () => {
        await t.setLocked(true).catch(() => {});
        await t.setArchived(true).catch(() => {});
      });
    }, THREAD_TTL_MS);
  };

  /** Abre (ou reabre) o chat privado do jogador e manda o painel lá. */
  async function openThread(d: FichaDraft, user: User): Promise<ThreadChannel> {
    let thread = d.threadId ? ((await client.channels.fetch(d.threadId).catch(() => null)) as ThreadChannel | null) : null;
    if (thread && thread.archived) await thread.setArchived(false).catch(() => {});
    if (!thread) {
      const parent = await client.channels.fetch(FICHA_CFG.channel);
      if (!parent || parent.type !== ChannelType.GuildText) throw new Error("O canal de fichas não é um canal de texto.");
      thread = await parent.threads.create({
        name: `ficha-${user.username}`.slice(0, 100),
        type: ChannelType.PrivateThread,
        invitable: false,
        autoArchiveDuration: 1440,
        reason: `Criação de ficha de ${user.username}`,
      });
      d.threadId = thread.id;
      d.messageId = null;
    }
    // (re)adiciona o jogador: ele pode ter saído do chat
    await thread.members.add(user.id);
    // painel sempre por último no chat
    if (d.messageId) await thread.messages.delete(d.messageId).catch(() => {});
    const msg = await thread.send(msgOf(await panelOf(d)));
    d.messageId = msg.id;
    F.saveDraft(d);
    return thread;
  }

  /** /ficha (o index já tratou quem tem ficha de jogo). */
  async function onCommand(i: ChatInputCommandInteraction) {
    if (!fichaOpen()) {
      const s = FICHA_OPENS_AT / 1000;
      return i.reply(notice(`## 🔒 Fichas ainda fechadas\nA criação de ficha abre <t:${s}:f> (<t:${s}:R>).`, BRAND));
    }
    const uid = i.user.id;
    const own = F.getDraft(uid);
    const inOwnThread = !!own?.threadId && i.channelId === own.threadId;
    if (i.channelId !== FICHA_CFG.channel && !inOwnThread) return i.reply(notice(`O **/ficha** só funciona em <#${FICHA_CFG.channel}>.`));
    const pending = F.pendingOf(uid);
    if (pending) return i.reply(notice(`📋 Sua ficha **#${pending.id}** está em análise. Você recebe o resultado por mensagem direta.`, BRAND));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const d = own ?? F.createDraft(uid);
    const thread = await openThread(d, i.user);
    const fresh = !own;
    return i.editReply({
      components: [card(BRAND, [text(`## ${fresh ? "✍️ Ficha iniciada" : "↩️ Continuando sua ficha"}\nSeu chat de ficha: <#${thread.id}>\n-# Só você e a staff veem esse chat.`)])],
      flags: MessageFlags.IsComponentsV2,
    });
  }

  // ---------- modais ----------

  const textModal = (owner: string, kind: string, title: string, fields: { id: string; label: string; desc?: string; min: number; max: number; value?: string | null; placeholder?: string; long?: boolean }[]) => {
    const m = new ModalBuilder().setCustomId(mid(owner, kind)).setTitle(title);
    for (const f of fields) {
      const input = new TextInputBuilder()
        .setCustomId(f.id)
        .setStyle(f.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
        .setMinLength(f.min)
        .setMaxLength(f.max)
        .setRequired(true);
      if (f.value) input.setValue(f.value);
      if (f.placeholder) input.setPlaceholder(f.placeholder);
      const label = new LabelBuilder().setLabel(f.label).setTextInputComponent(input);
      if (f.desc) label.setDescription(f.desc);
      m.addLabelComponents(label);
    }
    return m;
  };

  const imageModal = (owner: string) =>
    new ModalBuilder()
      .setCustomId(mid(owner, "img"))
      .setTitle("Aparência")
      .addLabelComponents(
        new LabelBuilder()
          .setLabel("Imagem do personagem")
          .setDescription("PNG, JPG, WEBP ou GIF, até 8 MB")
          .setFileUploadComponent(new FileUploadBuilder().setCustomId("img").setMinValues(1).setMaxValues(1).setRequired(true)),
      );

  const appearanceModal = (owner: string, a: Appearance | null) =>
    textModal(owner, "def", "Definir personagem", [
      { id: "char", label: "Nome do personagem", min: 2, max: FICHA_RULES.characterMax, value: a?.character, placeholder: "Ex.: Itoshi Rin" },
      { id: "work", label: "Obra de origem", min: 2, max: FICHA_RULES.workMax, value: a?.work, placeholder: "Ex.: Blue Lock" },
    ]);

  // ---------- botões do painel ----------

  /** Jogadores com um giro em andamento: outro clique nesse meio tempo é ignorado. */
  const girando = new Set<string>();

  async function onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
    const [, owner, action, ...args] = i.customId.split("|");
    if (owner !== i.user.id) return i.reply(notice("Essa ficha é de outra pessoa."));
    const uid = owner;

    // confirmação de cancelamento (mensagem efêmera)
    if (action === "cancelar-sim") {
      const d = F.getDraft(uid);
      F.deleteDraft(uid);
      await i.update({ components: [card(BAD, [text(`## 🗑️ Ficha cancelada\nTudo o que você preencheu foi apagado. Os giros de linhagem usados continuam contando.\n-# Use **/ficha** em <#${FICHA_CFG.channel}> para começar de novo quando quiser.`)])], flags: MessageFlags.IsComponentsV2 });
      if (d?.threadId && d.messageId) {
        const t = (await client.channels.fetch(d.threadId).catch(() => null)) as ThreadChannel | null;
        await t?.messages.edit(d.messageId, { components: [card(BAD, [text("## 🗑️ Ficha cancelada\n-# Este chat será apagado em instantes.")])], files: [], attachments: [], flags: MessageFlags.IsComponentsV2 }).catch(() => {});
      }
      deleteLater(d?.threadId ?? null);
      return;
    }
    if (action === "cancelar-nao") {
      await i.deferUpdate();
      return i.deleteReply().catch(() => {});
    }

    const d = F.getDraft(uid);
    if (!d) return i.reply(notice(`Essa ficha não existe mais. Use **/ficha** em <#${FICHA_CFG.channel}>.`));
    const refresh = async () => {
      if (!i.deferred) await i.deferUpdate();
      return i.editReply(editOf(await panelOf(d)));
    };

    /** Animação do giro e, junto, o desenho do resultado. */
    const spin = async (draft: FichaDraft) => {
      await i.editReply(editOf(await panelOf(draft, { spinning: true })));
      const [fim] = await Promise.all([panelOf(F.getDraft(uid) ?? draft), new Promise((ok) => setTimeout(ok, 2200))]);
      const animada = draft.step === "linhagem" && draft.rolled && temGiroAnimado(draft.rolled) ? draft.rolled : null;
      if (animada) await tocarAnimacao(animada, async () => i.editReply(editOf(await panelOf(draft, { spinning: true, animada }))));
      return i.editReply(editOf(fim));
    };

    /** Gira só depois que o Discord aceita o clique: se ele falhar por lag, nenhum giro é gasto. */
    const girar = async (step: FichaStep, roll: () => { ok: true; draft: FichaDraft } | { ok: false; error: string }) => {
      if (girando.has(uid)) return void (await i.deferUpdate());
      girando.add(uid);
      try {
        await i.deferUpdate();
        const now = F.getDraft(uid);
        if (now && now.step !== step) return await i.editReply(editOf(await panelOf(now)));
        const r = roll();
        if (!r.ok) return await i.followUp(notice(r.error));
        return await spin(r.draft);
      } finally {
        girando.delete(uid);
      }
    };

    switch (action) {
      case "cancelar":
        return i.reply({
          components: [
            card(BAD, [
              text(`## ⚠️ Cancelar a criação?\nTudo o que você preencheu será **apagado**. Os giros de linhagem já usados **não voltam** (restam ${F.rollsLeft(uid)}).`),
              row(btn(fid(uid, "cancelar-sim"), "Sim, cancelar", { style: ButtonStyle.Danger }), btn(fid(uid, "cancelar-nao"), "Continuar a ficha")),
            ]),
          ],
          flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        });

      case "voltar": {
        const k = FICHA_STEPS.indexOf(d.step as (typeof FICHA_STEPS)[number]);
        if (k > 0) d.step = FICHA_STEPS[k - 1];
        F.saveDraft(d);
        return refresh();
      }

      case "ir": {
        // pular entre etapas só depois de chegar na revisão uma vez
        const to = args[0] as FichaStep;
        if (d.reviewing && (to === "revisao" || FICHA_STEPS.includes(to as (typeof FICHA_STEPS)[number]))) d.step = to;
        F.saveDraft(d);
        return refresh();
      }

      case "nome":
        if (d.step !== "nome") return refresh();
        return i.showModal(textModal(uid, "nome", "Nome do personagem", [{ id: "v", label: "Nome", desc: `De ${FICHA_RULES.nameMin} a ${FICHA_RULES.nameMax} caracteres, sem nome de linhagem`, min: FICHA_RULES.nameMin, max: FICHA_RULES.nameMax, value: d.name }]));

      case "idade":
        if (d.step !== "idade") return refresh();
        return i.showModal(textModal(uid, "idade", "Idade do personagem", [{ id: "v", label: "Idade", desc: `De ${FICHA_RULES.ageMin} a ${FICHA_RULES.ageMax} anos`, min: 2, max: 2, value: d.age != null ? String(d.age) : null, placeholder: "14" }]));

      case "sexo":
        if (d.step !== "sexo") return refresh();
        d.sex = args[0] === "feminino" ? "feminino" : "masculino";
        advance(d);
        F.saveDraft(d);
        return refresh();

      case "girar": {
        if (d.step !== "linhagem") return refresh();
        // o botão leva quantos giros já tinham saído: clique repetido ou de painel antigo só mostra o resultado atual
        if (args[1] !== undefined && Number(args[1]) !== FICHA_RULES.rolls - F.rollsLeft(uid) && !girando.has(uid)) return refresh();
        return girar("linhagem", () => F.roll(uid, args[0] === "goleiro" ? "goleiro" : "linha"));
      }

      case "aceitar": {
        if (d.step !== "linhagem") return refresh();
        const pick = d.rolled ?? d.lineage;
        if (!pick) return i.reply(notice("Gire uma linhagem primeiro."));
        d.lineage = pick;
        d.rolled = null;
        advance(d);
        F.saveDraft(d);
        return refresh();
      }

      case "tgirar": {
        if (d.step !== "traco") return refresh();
        return girar("traco", () => F.rollTrait(uid));
      }

      case "tescolher": {
        if (d.step !== "traco") return refresh();
        const r = F.chooseTrait(uid, args[0]);
        if (!r.ok) return i.reply(notice(r.error));
        await i.deferUpdate();
        return i.editReply(editOf(await panelOf(r.draft)));
      }

      case "taceitar": {
        if (d.step !== "traco") return refresh();
        if (!d.trait) return i.reply(notice("Gire o traço primeiro."));
        advance(d);
        F.saveDraft(d);
        return refresh();
      }

      case "img":
        if (d.step !== "aparencia") return refresh();
        return i.showModal(imageModal(uid));

      case "def":
        if (d.step !== "aparencia" || !d.hasImage) return refresh();
        return i.showModal(appearanceModal(uid, d.appearance));

      case "trocar":
        if (d.step !== "aparencia") return refresh();
        d.appearance = null;
        d.appearanceConfirmed = false;
        F.setDraftImage(uid, null);
        d.hasImage = false;
        F.saveDraft(d);
        return refresh();

      case "conf": {
        if (d.step !== "aparencia" || !d.appearance || !d.hasImage) return refresh();
        const taken = F.appearanceTaken(d.appearance, uid);
        if (taken) {
          await refresh();
          return i.followUp(takenNotice(d.appearance, taken.status));
        }
        d.appearanceConfirmed = true;
        advance(d);
        F.saveDraft(d);
        return refresh();
      }

      case "enviar": {
        if (d.step !== "revisao") return refresh();
        const taken = d.appearance ? F.appearanceTaken(d.appearance, uid) : null;
        if (taken) {
          await refresh();
          return i.followUp(takenNotice(d.appearance!, taken.status));
        }
        await i.deferUpdate();
        const image = F.draftImage(uid);
        const r = F.submit(uid);
        if (!r.ok) {
          const again = F.getDraft(uid);
          if (again) await i.editReply(editOf(await panelOf(again)));
          return i.followUp(notice(r.error));
        }
        await i.editReply(editOf(await fichaPanel(d, { rollsLeft: 0, taken: false, image, sent: r.ficha })));
        await postReview(r.ficha);
        deleteLater(d.threadId);
        return;
      }
    }
    return refresh();
  }

  const takenNotice = (a: Appearance, status: string) =>
    notice(`## ⛔ Aparência já em uso\n${appearanceLine(a)} já está ${status === "pendente" ? "reservado por um pedido em análise" : "registrado em uma ficha aprovada"}.\nTroque a aparência para continuar.`);

  // ---------- envio dos modais do painel ----------

  async function onModal(i: ModalSubmitInteraction) {
    const [, owner, kind] = i.customId.split("|");
    if (owner !== i.user.id) return i.reply(notice("Essa ficha é de outra pessoa."));
    const d = F.getDraft(owner);
    if (!d) return i.reply(notice(`Essa ficha não existe mais. Use **/ficha** em <#${FICHA_CFG.channel}>.`));
    const done = async () => {
      F.saveDraft(d);
      if (i.isFromMessage()) {
        await i.deferUpdate();
        return i.editReply(editOf(await panelOf(d)));
      }
      return i.reply(notice("Salvo. Abra o painel da ficha de novo com **/ficha**.", OK));
    };

    switch (kind) {
      case "nome": {
        const v = i.fields.getTextInputValue("v");
        const prob = fichaNameProblem(v);
        if (prob) return i.reply(notice(`✍️ ${prob}`));
        d.name = tidy(v);
        if (d.step === "nome") advance(d);
        return done();
      }
      case "idade": {
        const v = i.fields.getTextInputValue("v");
        const prob = fichaAgeProblem(v);
        if (prob) return i.reply(notice(`🎂 ${prob}`));
        d.age = Number(v.trim());
        if (d.step === "idade") advance(d);
        return done();
      }
      case "img": {
        const files = i.fields.getUploadedFiles("img", true);
        const att = files.first();
        if (!att) return i.reply(notice("Nenhuma imagem recebida."));
        const prob = imageProblem(att);
        if (prob) return i.reply(notice(prob));
        await i.deferUpdate();
        const img = await downloadImage(att);
        if (!img) return i.followUp(notice("Não consegui baixar a imagem. Tente de novo."));
        F.setDraftImage(owner, img);
        d.hasImage = true;
        d.appearance = null;
        d.appearanceConfirmed = false;
        F.saveDraft(d);
        return i.editReply(editOf(await panelOf(d)));
      }
      case "def": {
        const a: Appearance = { character: tidy(i.fields.getTextInputValue("char")), work: tidy(i.fields.getTextInputValue("work")) };
        if (a.character.length < 2 || a.work.length < 2) return i.reply(notice("Preencha o personagem e a obra."));
        d.appearance = a;
        d.appearanceConfirmed = false;
        F.saveDraft(d);
        const taken = F.appearanceTaken(a, owner);
        await done();
        if (taken) return i.followUp(takenNotice(a, taken.status));
        return;
      }
    }
  }

  // ---------- análise ----------

  async function postReview(f: FichaRecord) {
    const ch = await client.channels.fetch(FICHA_CFG.review).catch(() => null);
    if (!ch || !ch.isSendable()) return console.error("ficha: canal de análise indisponível");
    const msg = await ch.send({ ...msgOf(await reviewCard(f, F.image(f.id), FICHA_RULES.rolls - F.rollsLeft(f.discordId), "analise")), allowedMentions: { roles: [STAFF_ROLE] } });
    F.setReviewMessage(f.id, ch.id, msg.id);
  }

  /** Ficha enviada com o canal de análise fora do ar (ou o bot caindo na hora): publica no próximo início. */
  async function postMissing() {
    for (const f of F.pendingUnposted()) await postReview(f).catch((err) => console.error(`ficha #${f.id}: análise:`, err));
  }

  /** Avisa no log se a análise de fichas está num canal que qualquer um vê. */
  async function checkChannels() {
    for (const [nome, id] of [["análise", FICHA_CFG.review], ["aprovadas", FICHA_CFG.done]] as const) {
      const ch = await client.channels.fetch(id).catch(() => null);
      if (!ch || !("guild" in ch) || !ch.isSendable()) console.error(`ficha: canal de ${nome} (${id}) indisponível`);
      else if (nome === "análise" && id !== FICHA_CFG.channel && ch.permissionsFor(ch.guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel))
        console.warn(`ficha: o canal de análise #${ch.name} está visível para todo mundo`);
    }
  }

  /** Administradores, STAFF_IDS e o cargo Staff analisam fichas. */
  const isRegistrar = (i: AnyInteraction) => canReviewFicha(i);

  /** Mensagem com faixa desenhada no topo (sem ela, o título vai em texto). */
  async function band(color: number, f: Faixa, parts: Part[]): Promise<Panel> {
    const c = await comArte("faixa", f.titulo, () => faixaArt(f), (art) => [art ?? text(`## ${f.titulo}`), ...parts]);
    return { container: card(color, c.parts), files: c.files };
  }

  async function dm(uid: string, p: Panel): Promise<boolean> {
    const u = await client.users.fetch(uid).catch(() => null);
    if (!u) return false;
    return !!(await u.send(msgOf(p)).catch(() => null));
  }

  async function onReviewButton(i: ButtonInteraction) {
    const [, idTxt, action] = i.customId.split("|");
    if (!isRegistrar(i)) return i.reply(notice("Só a staff pode analisar fichas."));
    const f = F.get(Number(idTxt));
    if (!f) return i.reply(notice("Ficha não encontrada."));
    if (f.status !== "pendente") {
      await i.deferUpdate();
      return i.editReply(editOf(await reviewCard(f, F.image(f.id), FICHA_RULES.rolls - F.rollsLeft(f.discordId), "analise")));
    }

    if (action === "recusar") {
      return i.showModal(
        new ModalBuilder()
          .setCustomId(`frm|${f.id}`)
          .setTitle(`Recusar ficha #${f.id}`)
          .addLabelComponents(
            new LabelBuilder()
              .setLabel("Motivo")
              .setDescription("Vai para o jogador junto com a opção de ajustar e reenviar")
              .setTextInputComponent(new TextInputBuilder().setCustomId("reason").setStyle(TextInputStyle.Paragraph).setMinLength(3).setMaxLength(1000).setRequired(true)),
          ),
      );
    }
    if (action === "aprovar") {
      await i.deferUpdate();
      const r = F.approve(f.id, i.user.id);
      const now = F.get(f.id)!;
      await i.editReply(editOf(await reviewCard(now, F.image(f.id), FICHA_RULES.rolls - F.rollsLeft(f.discordId), "analise")));
      if (!r.ok) return i.followUp(notice(r.error));
      await cargos.registrar(f.discordId);
      // versão final no chat de fichas confirmadas
      const done = await client.channels.fetch(FICHA_CFG.done).catch(() => null);
      if (done?.isSendable()) await done.send(msgOf(await reviewCard(now, F.image(f.id), 0, "final"))).catch((err) => console.error("ficha confirmada:", err));
      else console.error(`ficha: canal das aprovadas (${FICHA_CFG.done}) indisponível`);
      const char = repo.getCharacter(f.discordId);
      const invite = char ? tutorialInvite(repo, char) : [];
      const sent = await dm(
        f.discordId,
        await band(OK, { icone: "concluido", rotulo: "Bem-vindo ao EGO", titulo: "Ficha aprovada", resumo: `${f.data.name} já pode entrar em campo.`, cor: COR.ok, pose: "pose-camisa", cenario: "bg-estadio" }, [text(`Sua ficha **${f.data.name}** foi aprovada por <@${i.user.id}>.`), ...invite]),
      );
      if (!sent) {
        // DM fechada: o convite vai no canal de fichas (os botões só respondem ao dono)
        const ch = await client.channels.fetch(FICHA_CFG.channel).catch(() => null);
        if (ch?.isSendable())
          await ch
            .send({ ...msgOf({ container: card(OK, [text(`<@${f.discordId}>, sua ficha **${f.data.name}** foi aprovada!`), ...invite]), files: [] }), allowedMentions: { users: [f.discordId] } })
            .catch((err) => console.error("convite do tutorial:", err));
      }
    }
  }

  async function onReviewModal(i: ModalSubmitInteraction) {
    const id = Number(i.customId.split("|")[1]);
    if (!isRegistrar(i)) return i.reply(notice("Só a staff pode analisar fichas."));
    const reason = i.fields.getTextInputValue("reason").trim();
    const r = F.reject(id, i.user.id, reason);
    const f = F.get(id);
    if (i.isFromMessage() && f) {
      await i.deferUpdate();
      await i.editReply(editOf(await reviewCard(f, F.image(id), FICHA_RULES.rolls - F.rollsLeft(f.discordId), "analise")));
    }
    else await i.reply(notice(r.ok ? "Ficha recusada." : r.error, r.ok ? OK : BAD));
    if (!r.ok) return i.isFromMessage() ? i.followUp(notice(r.error)) : undefined;
    const sent = await dm(
      r.ficha.discordId,
      await band(BAD, { icone: "recusado", rotulo: `Ficha #${r.ficha.id}`, titulo: "Ficha recusada", resumo: "Dá para ajustar e enviar de novo.", cor: COR.mal }, [
        text(`Sua ficha **${r.ficha.data.name}** foi recusada por <@${i.user.id}>.\n> **Motivo:** ${reason.replace(/\n/g, "\n> ")}`),
        sep(),
        text(`Seus dados foram guardados. Use **/ficha** em <#${FICHA_CFG.channel}> para ajustar o que estiver errado e enviar de novo.\n-# A reserva da aparência foi liberada: ela é conferida de novo no reenvio.`),
      ]),
    );
    if (!sent) {
      // DM fechada: avisa no canal de fichas, sem expor o motivo
      const ch = await client.channels.fetch(FICHA_CFG.channel).catch(() => null);
      if (ch?.isSendable())
        await ch
          .send({ content: `<@${r.ficha.discordId}>, sua ficha foi recusada e não consegui te mandar mensagem direta. Use **/ficha** aqui para ver o motivo e ajustar.`, allowedMentions: { users: [r.ficha.discordId] } })
          .catch(() => {});
    }
  }

  /** Apaga chats de ficha que ficaram para trás (bot reiniciou antes de apagar). */
  async function cleanupThreads() {
    const parent = await client.channels.fetch(FICHA_CFG.channel).catch(() => null);
    if (!parent || parent.type !== ChannelType.GuildText) return console.warn(`ficha: canal ${FICHA_CFG.channel} não encontrado ou não é de texto`);
    const live = new Set(F.draftThreads());
    const active = await parent.threads.fetchActive().catch(() => null);
    for (const t of active?.threads.values() ?? []) {
      if (t.parentId !== parent.id || t.ownerId !== client.user?.id || !t.name.startsWith("ficha-") || live.has(t.id)) continue;
      await t.delete("chat de ficha órfão").catch(() => {});
    }
  }

  /** Reset completo (testes/staff): ficha de jogo, criação, fichas enviadas e, por padrão, os giros iniciais.
   *  Apaga na hora o chat de criação e as mensagens de análise. */
  async function reset(discordId: string, opts: { rolls?: boolean } = {}) {
    const hadChar = !!repo.getCharacter(discordId);
    repo.deleteCharacter(discordId);
    const w = F.wipe(discordId, { rolls: opts.rolls ?? true });
    await cargos.resetar(discordId);
    let cleaned = 0;
    if (w.threadId) {
      const t = (await client.channels.fetch(w.threadId).catch(() => null)) as ThreadChannel | null;
      if (t && (await t.delete("ficha resetada").then(() => true).catch(() => false))) cleaned++;
    }
    for (const r of w.reviews) {
      const ch = await client.channels.fetch(r.channelId).catch(() => null);
      if (ch?.isTextBased() && (await ch.messages.delete(r.messageId).then(() => true).catch(() => false))) cleaned++;
    }
    return { hadChar, thread: !!w.threadId, reviews: w.reviews.length, cleaned };
  }

  return {
    onCommand,
    onComponent,
    onModal,
    onReviewButton,
    onReviewModal,
    cleanupThreads,
    postMissing,
    checkChannels,
    reset,
    /** Dados de exemplo para conferir as telas sem Discord. */
    panelOf,
  };
}

export type { FichaData };
