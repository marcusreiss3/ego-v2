// Disputa de pênaltis: marcador das cobranças no topo e o gol para escolher o canto (quem bate) ou o pulo (quem defende).

import { PENALTY, getPlayer, penaltyChance, type MatchState, type Team, type Zone } from "@ego/rules";

/** Espelha `penView` do servidor. `chose` é só a escolha de quem recebe: a do outro lado nunca vem. */
export interface PenView {
  /** Falta na área durante o jogo: uma cobrança só, sem marcador. */
  live: boolean;
  n: number;
  kicks: { team: Team; result: "gol" | "defesa" | "fora" }[];
  score: Record<Team, number>;
  team: Team;
  shooter: string;
  keeper: string;
  role: "bate" | "defende" | null;
  chose: Zone | null;
  free: boolean;
  finished: boolean;
  winner: Team | null;
}

const $ = (id: string) => document.getElementById(id)!;
const SETA = ["↖", "↑", "↗", "↙", "↓", "↘"];
const NOME = ["Alto, à esquerda", "Alto, no meio", "Alto, à direita", "Baixo, à esquerda", "Baixo, no meio", "Baixo, à direita"];
const RESULTADO = { gol: "gol", defesa: "defendido", fora: "para fora" };

/** Bolinhas de cada time: verde = gol, vermelho = perdido, contorno = a cobrança de agora. */
export function renderPenDots(el: HTMLElement, pen: PenView) {
  const rows = (["A", "B"] as const).map((t) => {
    const done = pen.kicks.filter((k) => k.team === t);
    const total = Math.max(PENALTY.rounds, ...(["A", "B"] as const).map((x) => pen.kicks.filter((k) => k.team === x).length + (!pen.finished && pen.team === x ? 1 : 0)));
    // nas alternadas só as últimas cabem
    const from = Math.max(0, total - 7);
    const dots = Array.from({ length: total - from }, (_, j) => {
      const i = from + j, k = done[i];
      const now = !pen.finished && pen.team === t && i === done.length;
      return `<i class="${k ? (k.result === "gol" ? "gol" : "erro") : now ? "agora" : ""}" title="${i + 1}ª cobrança${k ? `: ${RESULTADO[k.result]}` : ""}"></i>`;
    }).join("");
    return `<span class="pen-lado t${t}">${dots}<b>${pen.score[t]}</b></span>`;
  });
  el.innerHTML = rows.join("");
  el.title = `Pênaltis: ${pen.score.A} × ${pen.score.B}`;
}

/** Texto da faixa de vez. */
export function penTurn(s: MatchState, pen: PenView, you: string | null): string {
  if (pen.finished) return "Fim dos pênaltis";
  if (pen.role && pen.chose !== null) return "Esperando o outro lado…";
  if (pen.role === "bate") return "Sua cobrança!";
  if (pen.role === "defende") return "Você defende!";
  const p = getPlayer(s, pen.shooter);
  return p.id === you ? "Sua cobrança!" : `${p.name} vai bater`;
}

/** Abre o gol para escolher (ou fecha, se não é com você). */
export function renderPenZones(s: MatchState, pen: PenView | null, open: boolean, choose: (zone: Zone) => void) {
  const box = $("zones");
  $("zonesBack").hidden = !!pen;
  if (!pen) return;
  if (!open || !pen.role || pen.finished || pen.chose !== null) { box.className = "panel"; return; }
  const bate = pen.role === "bate";
  const shooter = getPlayer(s, pen.shooter), keeper = getPlayer(s, pen.keeper);
  $("zonesCap").textContent = bate ? "Escolha o canto (chance sem saber o pulo do goleiro)" : "Para onde você pula? Esquerda e direita como na tela";
  $("goal").replaceChildren(...([0, 1, 2, 3, 4, 5] as Zone[]).map((z) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = bate ? `${Math.round(penaltyChance(shooter, keeper, z) * 100)}%` : SETA[z];
    b.title = NOME[z];
    b.setAttribute("aria-label", bate ? `${NOME[z]}, ${b.textContent}` : NOME[z]);
    b.onclick = () => { box.className = "panel"; choose(z); };
    return b;
  }));
  box.className = "panel show pen";
}
