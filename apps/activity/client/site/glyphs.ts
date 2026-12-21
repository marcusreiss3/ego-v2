// Nomes de ícone usados nas telas e no conteúdo (guias, visuais) → arte do bot (assets/icons, servida em /icons).

import { iconUrl } from "../icons";

/** Ícone de cada atributo (nome em assets/icons). */
export const ATTR_ICON: Record<string, string> = { finalizacao: "acao-chute", passe: "acao-passe", drible: "acao-drible", velocidade: "acao-corrida", defesa: "acao-desarme", fisico: "acao-proteger", reflexo: "acao-defesa" };

const ICONE: Record<string, string> = {
  ...ATTR_ICON,
  traco: "ficha-traco",
  flow: "fluxo",
  folego: "folego",
  shard: "moeda-premium",
  giro: "giro",
  cadeado: "area-trancada",
  mais: "presente",
  nivel: "xp",
  olho: "despertar",
  alvo: "acao-marcar",
  coroa: "premium",
  arvore: "despertar",
  montagem: "check-in",
  linhagem: "ficha-linhagem",
  mochila: "bau",
  guia: "guia",
  bola: "bola",
};

export function glyph(name: string, cls = "gl"): string {
  const f = ICONE[name];
  return f ? `<img class="${cls}" src="${iconUrl(f)}" alt="" draggable="false">` : "";
}

/** Arte própria de um item; se o arquivo ainda não existe, mostra a reserva. */
const comReserva = (nome: string, reserva: string, cls: string) => `<img class="${cls}" src="${iconUrl(nome)}" alt="" draggable="false" onerror="this.onerror=null;this.src='${iconUrl(reserva)}'">`;
/** Cada Flow tem a sua arte (assets/icons/flow-*.png). */
export const flowArte = (id: string, cls = "ico") => comReserva(`flow-${id}`, "fluxo", cls);
/** Tipo de visual: aura, moldura, trilha, entrada ou comemoração (assets/icons/visual-*.png). */
export const visualArte = (kind: string, cls = "ico") => comReserva(`visual-${kind}`, "premium", cls);
/** Arte de um visual: a própria (exclusivos do passe, `def.icon`) ou a do tipo. */
export const cosArte = (def: { kind: string; icon?: string }, cls = "ico") => (def.icon ? comReserva(def.icon, `visual-${def.kind}`, cls) : visualArte(def.kind, cls));
