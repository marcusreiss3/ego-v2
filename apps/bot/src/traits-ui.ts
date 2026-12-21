// Textos de Traços, Flow e fôlego para as telas do bot (/ficha, /perfil).

import {
  ATTR_LABEL,
  FLOW_TRIGGER_LABEL,
  STAMINA,
  STAMINA_TIER_LABEL,
  flowBuffText,
  getFlow,
  getTrait,
  staminaMax,
  staminaRegen,
  traitOdds,
  traitStamina,
  type Rarity,
} from "@ego/content";
import { RARITY_LABEL, e } from "./ui";

/** Ícone do atributo (emojis do app). */
export const ATTR_ICON: Record<string, string> = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };

/** Uma linha: gema · nome · raridade · foco. */
export function traitLine(id: string): string {
  const t = getTrait(id);
  if (!t) return id;
  return `${e(`raridade-${t.rarity}`)} **${t.name}** · ${RARITY_LABEL[t.rarity]} · ${e(ATTR_ICON[t.focus])} ${ATTR_LABEL[t.focus]}`;
}

/** Bloco completo: nome, frase e regra. */
export function traitBlock(id: string): string {
  const t = getTrait(id);
  if (!t) return id;
  return `${traitLine(id)}\n> *${t.flavor}*\n> ${t.desc}`;
}

export function traitOddsLine(): string {
  const o = traitOdds();
  return `-# ${(["comum", "rara", "epica", "lendaria", "mitica"] as Rarity[]).map((r) => `${RARITY_LABEL[r]} ${(Math.round(o[r] * 1000) / 10).toLocaleString("pt-BR")}%`).join(" · ")}`;
}

export function flowLine(id: string | null | undefined): string {
  const f = getFlow(id);
  if (!f) return "—";
  return `${e("fluxo")} **${f.name}** · ${RARITY_LABEL[f.rarity]} · ${e(ATTR_ICON[f.attr])} ${ATTR_LABEL[f.attr]}`;
}

export function flowBlock(id: string | null | undefined): string {
  const f = getFlow(id);
  if (!f) return "—";
  return `${flowLine(id)}\n-# Ativa: ${FLOW_TRIGGER_LABEL[f.trigger]} · ${flowBuffText(f, ATTR_LABEL[f.attr])}`;
}

/** Fôlego da ficha (o mesmo cálculo do motor). `fx` = equipamento + talentos (rosterOf().gearFx). */
export function staminaOf(c: { attrs: { fisico: number }; traits?: string[] }, fx: { folegoRegen: number; sprintCusto: number } = { folegoRegen: 0, sprintCusto: 0 }) {
  const t = traitStamina(c.traits);
  const max = staminaMax(c.attrs.fisico, t.max);
  const regen = staminaRegen(c.attrs.fisico) + Math.min(STAMINA.regenExtraCap, t.regen + fx.folegoRegen);
  const sprint = Math.max(5, STAMINA.sprintCost + t.sprint + fx.sprintCusto);
  return { max, regen, rest: regen + STAMINA.restBonus, sprint, tired: Math.ceil(max * STAMINA.tiredRatio), exhausted: Math.ceil(max * STAMINA.exhaustedRatio), tierLabel: STAMINA_TIER_LABEL };
}
