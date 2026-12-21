// Faixa de efeitos acima da placa do jogador: o que o Fluxo e o Flow estão dando agora e quanto falta para acabar.

import { ATTR_LABEL, getFlow } from "@ego/content";
import { getStatus, type PlayerState } from "@ego/rules";

export interface Efeito { id: "fluxo" | "flow"; nome: string; efeito: string; resta: string; curto: string }

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** Efeitos ativos no jogador. `minhaVez`: ele está montando a jogada (o que vence no começo deste turno já não vale). */
export function efeitosDe(p: PlayerState, minhaVez: boolean): Efeito[] {
  const out: Efeito[] = [];
  const fx = getStatus(p, "em_fluxo");
  if (fx) out.push({ id: "fluxo", nome: "Em Fluxo", efeito: "Rola 2 dados e fica com o maior", resta: `acaba em ${n(fx.uses, "rolagem", "rolagens")}`, curto: n(fx.uses, "rolagem", "rolagens") });

  const def = getFlow(p.flow);
  if (def?.attr === "velocidade") {
    const t = p.flags.flowMoveTurns ?? 0;
    if (t > 0) out.push({ id: "flow", nome: def.name, efeito: `+${n(p.flags.flowMove ?? 0, "casa", "casas")} de movimento`, resta: `acaba em ${n(t, "turno seu", "turnos seus")}`, curto: n(t, "turno", "turnos") });
  } else if (def) {
    const bs = p.buffs.filter((b) => b.label === `Flow: ${def.name}` && b.uses > 0);
    // o motor desconta 1 no começo da vez do jogador, então o que ainda vale é um a menos
    const t = Math.max(0, ...bs.map((b) => b.turns - 1));
    if (bs.length && (t > 0 || !minhaVez)) {
      const b = bs[0];
      const efeito = [b.value ? `+${b.value}` : "", b.adv === 1 ? "vantagem" : ""].filter(Boolean).join(" e ");
      out.push({ id: "flow", nome: def.name, efeito: `${efeito} em ${ATTR_LABEL[def.attr]}`, resta: t > 0 ? `acaba em ${n(t, "turno seu", "turnos seus")}` : "acaba na sua próxima vez", curto: t > 0 ? n(t, "turno", "turnos") : "acabando" });
    }
  }
  return out;
}

let antes: Efeito[] = [];

/** Desenha a faixa e devolve os nomes do que acabou desde a última vez. */
export function renderEfeitos(p: PlayerState | null, minhaVez: boolean): string[] {
  const lista = p ? efeitosDe(p, minhaVez) : [];
  const acabou = p ? antes.filter((a) => !lista.some((b) => b.id === a.id)).map((a) => (a.id === "fluxo" ? "Fluxo" : a.nome)) : [];
  antes = lista;
  // fechado: só o nome e quanto falta de cada um
  document.getElementById("efeitosBtn")!.replaceChildren(...lista.map((e) => {
    const c = document.createElement("span");
    c.className = `chip-efeito ${e.id}`;
    c.append(Object.assign(document.createElement("b"), { textContent: e.id === "fluxo" ? "Fluxo" : "Flow" }), ` ${e.curto}`);
    return c;
  }));
  document.getElementById("efeitosLista")!.replaceChildren(...lista.map((e) => {
    const d = document.createElement("div");
    d.className = `efeito ${e.id}`;
    for (const [tag, texto] of [["b", e.nome], ["span", e.efeito], ["small", e.resta]]) d.appendChild(Object.assign(document.createElement(tag), { textContent: texto }));
    return d;
  }));
  document.body.classList.toggle("com-efeito", lista.length > 0);
  return acabou;
}
