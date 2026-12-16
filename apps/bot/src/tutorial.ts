// /tutorial: tutorial interativo para quem acabou de ter a ficha aprovada. Cinco etapas curtas, cada uma com um
// exercício que o sistema confere sozinho (abrir o perfil, abrir as missões, jogar na Activity, ver a árvore) e a
// recompensa inicial no fim, paga uma vez por conta. O progresso fica no banco (repo.tutorial).

import {
  ATTR_LABEL,
  AWAKENING_LEVEL,
  RP_CONFIG,
  TRAINING_CYCLE,
  TUTORIAL_STEPS,
  buyProblem,
  getLineage,
  getTechnique,
  levelFromXp,
  techPointsAt,
  techPointsFree,
  type AttrKey,
  type TreeNode,
  type TutorialCheck,
} from "@ego/content";
import { capsOf, type CharacterRow, type Repo, type TutorialView } from "@ego/db";
import type { ButtonBuilder, ButtonInteraction, ChatInputCommandInteraction, StringSelectMenuInteraction } from "discord.js";
import { FICHA_CFG } from "./ficha";
import { guideButton, guideMd } from "./guides";
import { tutorialArt } from "./art/telas";
import { missionsScene } from "./cenas";
import { missionsRows } from "./progress-screens";
import { profileColor, profileScene, type Who } from "./screens";
import { BRAND, ButtonStyle, OK, RARITY_LABEL, bar, btn, card, cenaEdit, cenaNova, comArte, e, emoOu, emojiUrl, notice, ou, row, section, sep, text, type Cena, type Part } from "./ui";

const tid = (owner: string, action: string, ...args: (string | number)[]) => ["tut", owner, action, ...args].join("|");

const CHECK_LABEL: Record<TutorialCheck, string> = {
  perfil: "Abrir o perfil",
  missoes: "Abrir as missões",
  campo: "Jogar na Activity",
  arvore: "Ver as técnicas da árvore",
};

const ATTRS: AttrKey[] = ["finalizacao", "passe", "drible", "velocidade", "defesa", "fisico", "reflexo"];

/** Por que o jogador ainda não pode usar o /tutorial (null = pode). */
export function tutorialGate(repo: Repo, uid: string): string | null {
  if (repo.getCharacter(uid)) return null;
  const pending = repo.fichas.pendingOf(uid);
  if (pending) return `📋 Sua ficha **#${pending.id}** está em análise. O **/tutorial** libera assim que ela for aprovada — você recebe o aviso por mensagem direta.`;
  if (repo.fichas.getDraft(uid)) return `✍️ Você tem uma ficha em criação. Termine e envie com **/ficha** em <#${FICHA_CFG.channel}>; o **/tutorial** libera quando ela for aprovada.`;
  return `${e("check-in")} Você ainda não tem ficha. Crie a sua com **/ficha** em <#${FICHA_CFG.channel}>; quando ela for aprovada, use **/tutorial**.`;
}

// ---------- telas ----------

const rewardLine = (r: { xp: number; coins: number; shards: number }) =>
  [r.xp ? `${e("xp")} **${r.xp} XP**` : "", r.coins ? `${e("moeda-jogo")} **${r.coins} moedas**` : "", r.shards ? `${e("moeda-premium")} **${r.shards} Ego Shards**` : ""].filter(Boolean).join(" · ") || "nada configurado";

function header(v: TutorialView): string {
  const i = v.step;
  const s = TUTORIAL_STEPS[i];
  const track = TUTORIAL_STEPS.map((st, k) => {
    const ok = st.check ? !!v.checks[st.check] : !!v.claimedAt;
    return k === i ? `▸ **${k + 1}**` : ok ? `✅ ${k + 1}` : `◻ ${k + 1}`;
  }).join("  ");
  return `-# Tutorial do EGO · etapa ${i + 1} de ${TUTORIAL_STEPS.length}\n## ${s.title}\n\`${bar(v.done, v.total, 12)}\` ${v.done}/${v.total} exercícios\n-# ${track}`;
}

function exerciseLine(v: TutorialView): string {
  const s = TUTORIAL_STEPS[v.step];
  if (!s.check) return "";
  const at = v.checks[s.check];
  return at ? `### ${ou("concluido", "✅")} Exercício concluído\n-# ${s.task.replace(/\*\*/g, "")}` : `### ◻ Exercício\n${s.task}`;
}

/** Nós da árvore que dá para comprar agora e os próximos (com o motivo). */
function treeNodes(c: CharacterRow): { now: string[]; later: string[] } {
  const now: string[] = [];
  const later: string[] = [];
  for (const lid of c.lineages) {
    const l = getLineage(lid);
    if (!l) continue;
    for (const n of l.tree) {
      if (c.tree.includes(n.id)) continue;
      const prob = buyProblem(c, n.id);
      const line = `${nodeName(n)} · ${n.cost} pt${c.lineages.length > 1 ? ` · ${l.name}` : ""}`;
      if (!prob) now.push(`${e("xp")} ${line}`);
      else if (prob !== "Compre o nó anterior primeiro" || n.type === "despertar") later.push(`${e("area-trancada")} ${line} — ${prob}`);
    }
  }
  return { now, later };
}

function nodeName(n: TreeNode): string {
  if (n.type === "talento") {
    const t = n.talent!;
    return `Talento: ${t.kind === "teto" ? `teto de ${ATTR_LABEL[t.attr]} +1` : t.kind === "folego" ? `fôlego +${Math.max(1, Math.round(t.valor / 10))}/turno` : "recarga −1"}`;
  }
  const t = n.tech ? getTechnique(n.tech) : undefined;
  if (n.type === "evolucao") {
    const k = Number(n.id.slice(-1)) - 1;
    return `**${t?.evolutions?.[k]?.name ?? `Evolução ${k + 1}`}** (evolução de ${t?.name ?? "técnica"})`;
  }
  return `**${t?.name ?? n.id}**${n.type === "despertar" ? " (Despertar)" : ""}`;
}

function stepBody(repo: Repo, c: CharacterRow, v: TutorialView, showTree: boolean): { parts: Part[]; buttons: ButtonBuilder[] } {
  const o = c.discordId;
  const s = TUTORIAL_STEPS[v.step];
  const parts: Part[] = [];
  const buttons: ButtonBuilder[] = [];
  switch (s.id) {
    case "ficha": {
      const l = getLineage(c.lineages[0]);
      const caps = capsOf(c);
      const attrs = ATTRS.filter((a) => c.position === "goleiro" || a !== "reflexo")
        .map((a) => `${ATTR_LABEL[a]} **${c.attrs[a]}**/${caps[a]}`)
        .join(" · ");
      parts.push(
        section(
          `Sua ficha é o seu jogador: **${c.name}**, nível **${c.level}**.\n${l ? `${e(`raridade-${l.rarity}`)} Linhagem **${l.name}** · ${RARITY_LABEL[l.rarity]} · ${l.style}` : ""}`,
          l ? emojiUrl(`raridade-${l.rarity}`) : null,
        ),
        text(
          `**Atributos** (valor/teto)\n${attrs}\n-# A linhagem define os tetos. Pontos livres: **${c.freePoints}** — distribua em **/atributos** (o automático já faz isso por você).`,
        ),
        text(`**Onde consultar**\n• **/perfil** — cartão com nível, XP, atributos, linhagens, traço e equipamento\n• **/atributos** — distribuir pontos · **/linhagens** — coleção e espaços\n-# Mais detalhes: ${guideMd(repo, "atributos")} · ${guideMd(repo, "linhagens")}`),
      );
      buttons.push(btn(tid(o, "perfil"), "Abrir meu perfil", { style: v.checks.perfil ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "check-in" }));
      break;
    }
    case "evoluir": {
      const lv = levelFromXp(c.xpTotal);
      parts.push(
        text(
          `**XP de personagem** sobe o seu nível. Você está no nível **${c.level}**${lv.need ? ` · \`${bar(lv.into, lv.need, 10)}\` ${lv.into}/${lv.need} XP` : ""}.\n` +
            `• **RP** nos canais de roleplay: ${RP_CONFIG.blockXp} XP a cada 10 minutos de cena válida (até ${RP_CONFIG.maxBlocksPerDay * RP_CONFIG.blockXp} por dia)\n` +
            `• **Missões** diárias e semanais em **/missoes** — pagam sozinhas ao concluir\n` +
            `• **Eventos** e premiações da staff`,
        ),
        text(
          `**Treino**\n• **Treino focado** na Activity: solo, rende moedas, material e XP de **maestria** da linhagem\n• **/treino** (especializado): escolha um atributo; ${TRAINING_CYCLE.sessions} sessões em dias diferentes (mínimo ${TRAINING_CYCLE.minDays} dias) dão **+1 permanente**\n-# Partidas e treinos dão maestria, não XP de personagem. Mais: ${guideMd(repo, "xp-e-niveis")} · ${guideMd(repo, "missoes")}`,
        ),
      );
      buttons.push(btn(tid(o, "missoes"), "Abrir minhas missões", { style: v.checks.missoes ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "missao" }));
      break;
    }
    case "campo": {
      parts.push(
        text(
          `A **Activity** é onde as partidas acontecem, direto no chat. Abra com **/jogar** ou pelo botão abaixo.\n` +
            `• No **saguão**, escolha **Treinos** (solo, sem pressão) ou **Partida contra bots** no **Fácil**\n` +
            `• No seu turno: **mover** → **ação** (passe, chute, drible, desarme…) → **confirmar**. A chance aparece antes de confirmar\n` +
            `• Você tem 30 s por turno; sem decisão, a IA joga por você`,
        ),
        text(`-# Não precisa de outro jogador. Terminou? Volte aqui e toque em **Conferir**. Mais: ${guideMd(repo, "activity")} · ${guideMd(repo, "controles")}`),
      );
      buttons.push(btn(tid(o, "jogar"), "Abrir a Activity", { style: v.checks.campo ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "bola" }));
      if (!v.checks.campo) buttons.push(btn(tid(o, "conferir"), "Conferir", { icon: "check-in" }));
      break;
    }
    case "build": {
      const free = techPointsFree(c);
      parts.push(
        text(
          `A **árvore de habilidades** fica no portal (**/site** → Habilidades). Você tem **${free}** de **${techPointsAt(c.level)}** pontos de técnica livres (nível + 2).\n` +
            `• Técnica **3** pt · evolução **2** · talento **1** · Despertar **5** (nível ${AWAKENING_LEVEL}, linhagem lendária ou mítica)\n` +
            `• A **compra automática** já gasta por você; comprar na mão desliga\n` +
            `• Depois, escolha as técnicas da partida em **/site** → Montagem`,
        ),
      );
      if (showTree || v.checks.arvore) {
        const t = treeNodes(c);
        const now = t.now.slice(0, 6);
        const later = t.later.slice(0, 5);
        parts.push(
          sep(),
          text(
            `**Pode desbloquear agora**\n${now.join("\n") || "-# Nada agora: junte pontos subindo de nível."}${t.now.length > now.length ? `\n-# … e mais ${t.now.length - now.length}` : ""}` +
              (later.length ? `\n\n**Próximos (requisito)**\n${later.join("\n")}` : ""),
          ),
        );
      }
      parts.push(text(`-# Mais: ${guideMd(repo, "arvore")} · ${guideMd(repo, "tecnicas")}`));
      buttons.push(btn(tid(o, "arvore"), "Ver técnicas que posso desbloquear", { style: v.checks.arvore ? ButtonStyle.Secondary : ButtonStyle.Primary, icon: "material-ascensao" }));
      break;
    }
    case "concluir": {
      const list = TUTORIAL_STEPS.filter((st) => st.check)
        .map((st) => `${v.checks[st.check!] ? "✅" : "◻"} ${CHECK_LABEL[st.check!]}`)
        .join("\n");
      if (v.claimedAt) {
        parts.push(text(`### ${e("bau")} Recompensa resgatada\n${rewardLine(v.paid ?? v.reward)}\n-# Resgatada <t:${Math.floor(v.claimedAt / 1000)}:R>. A recompensa sai uma vez por conta.`));
      } else {
        parts.push(text(`**Exercícios**\n${list}`), text(`### ${e("bau")} Recompensa inicial\n${rewardLine(v.reward)}\n-# Uma vez por conta.${v.ready ? "" : " Conclua os exercícios para liberar o resgate."}`));
        buttons.push(btn(tid(o, "resgatar"), "Resgatar recompensa", { style: ButtonStyle.Success, icon: "bau", disabled: !v.ready }));
      }
      parts.push(text(`**Próximos passos**\n• **/missoes** todo dia (e o check-in)\n• **/giro** para novas linhagens · **/mochila** para equipamentos\n• Dúvidas de regra: ${guideMd(repo, "primeiros-passos")} · ${guideMd(repo, "comandos")}`));
      break;
    }
  }
  return { parts, buttons };
}

export const tutorialColor = (repo: Repo, uid: string) => (repo.tutorial.view(uid).claimedAt ? OK : BRAND);

/** Painel com a trilha de etapas desenhada no topo. */
export function tutorialScene(repo: Repo, c: CharacterRow, opts: { msg?: string; showTree?: boolean } = {}): Promise<Cena> {
  const v = repo.tutorial.view(c.discordId);
  return comArte("tutorial", `Tutorial, etapa ${v.step + 1} de ${TUTORIAL_STEPS.length}: ${TUTORIAL_STEPS[v.step].title}. ${v.done} de ${v.total} exercícios feitos`, () => tutorialArt(v), (art) => tutorialParts(repo, c, { ...opts, art }));
}

export const tutorialPanel = (repo: Repo, c: CharacterRow, opts: { msg?: string; showTree?: boolean } = {}) => card(tutorialColor(repo, c.discordId), tutorialParts(repo, c, opts));

/** Conteúdo do tutorial na etapa atual (com `art`, a trilha em texto sai). */
function tutorialParts(repo: Repo, c: CharacterRow, opts: { msg?: string; showTree?: boolean; art?: Part }): Part[] {
  const v = repo.tutorial.view(c.discordId);
  const s = TUTORIAL_STEPS[v.step];
  const { parts, buttons } = stepBody(repo, c, v, !!opts.showTree);
  const ex = exerciseLine(v);
  const guide = guideButton(repo, s.guide);
  const all: Part[] = opts.art ? [opts.art, ...parts] : [text(header(v)), sep(), ...parts];
  if (ex) all.push(sep(), text(ex));
  if (buttons.length || guide) all.push(row(...buttons, ...(guide ? [guide] : [])));
  if (opts.msg) all.push(text(`-# ${opts.msg}`));
  all.push(
    sep(),
    row(
      btn(tid(c.discordId, "ir", v.step - 1), "Anterior", { disabled: v.step === 0 }).setEmoji(emoOu("anterior", "◀️")),
      btn(tid(c.discordId, "ir", v.step + 1), "Próxima", { style: ButtonStyle.Primary, disabled: v.step >= TUTORIAL_STEPS.length - 1 }).setEmoji(emoOu("proxima", "▶️")),
    ),
    text(`-# 💾 Progresso salvo. Use **/tutorial** a qualquer momento para continuar de onde parou.`),
  );
  return all;
}

// ---------- lógica ----------

export function setupTutorial(repo: Repo, whoOf: (u: ButtonInteraction["user"]) => Who) {
  async function onCommand(i: ChatInputCommandInteraction) {
    const gate = tutorialGate(repo, i.user.id);
    if (gate) return i.reply(notice(gate, BRAND));
    const c = repo.getCharacter(i.user.id)!;
    return i.reply(cenaNova(tutorialColor(repo, i.user.id), await tutorialScene(repo, c), { ephemeral: true }));
  }

  async function onComponent(i: ButtonInteraction | StringSelectMenuInteraction) {
    const [, owner, action, ...args] = i.customId.split("|");
    if (owner !== i.user.id) return i.reply(notice("Esse tutorial é de outra pessoa. Use **/tutorial** você mesmo."));
    const uid = owner;
    const gate = tutorialGate(repo, uid);
    if (gate) return i.reply(notice(gate, BRAND));
    const c = () => repo.getCharacter(uid)!;
    const refresh = async (opts: { msg?: string; showTree?: boolean } = {}) => {
      await i.deferUpdate();
      return i.editReply(cenaEdit(tutorialColor(repo, uid), await tutorialScene(repo, c(), opts)));
    };

    switch (action) {
      case "ir":
        repo.tutorial.setStep(uid, Number(args[0]));
        return refresh();
      case "perfil": {
        const first = repo.tutorial.mark(uid, "perfil");
        await refresh({ msg: first ? "Exercício concluído! Seu perfil abriu logo abaixo." : undefined });
        if (!i.isButton()) return;
        return i.followUp(cenaNova(profileColor(repo, uid), await profileScene(repo, whoOf(i.user), true), { ephemeral: true }));
      }
      case "missoes": {
        const first = repo.tutorial.mark(uid, "missoes");
        await refresh({ msg: first ? "Exercício concluído! Suas missões abriram logo abaixo." : undefined });
        return i.followUp(cenaNova(OK, await missionsScene(repo, c()), { ephemeral: true, rows: missionsRows(repo, c()) }));
      }
      case "arvore": {
        const first = repo.tutorial.mark(uid, "arvore");
        return refresh({ showTree: true, msg: first ? "Exercício concluído!" : undefined });
      }
      case "conferir": {
        const v = repo.tutorial.view(uid);
        return refresh({ msg: v.checks.campo ? "Exercício concluído! Você já jogou na Activity." : "Ainda não encontrei um treino focado ou partida contra bots terminados. Termine um e confira de novo." });
      }
      case "jogar":
        if (!i.isButton()) return;
        return i.launchActivity();
      case "resgatar": {
        const r = repo.tutorial.claim(uid);
        return refresh({ msg: r.ok ? `🎉 Recompensa resgatada: ${rewardLine(r.reward)}. Bem-vindo ao EGO!` : r.error });
      }
    }
    return refresh();
  }

  return { onCommand, onComponent };
}
