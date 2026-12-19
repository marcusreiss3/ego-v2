// Painel do treinador no tutorial jogável: explica a lição, diz o próximo toque e mostra a recompensa no fim.
// O servidor decide se a lição foi cumprida; aqui só mostra e destaca o botão da vez.

import { LESSONS, type LessonId, type TutorialReward } from "@ego/content";
import { ACTION_ICON, icon } from "./icons";

export interface AulaView {
  id: LessonId;
  i: number;
  n: number;
  cleared: boolean;
  result: { paid: TutorialReward | null; from: number; level: number } | null;
}
/** Próximo toque: o texto e os botões que piscam (pelo rótulo); `goal` destaca o gol. */
export interface AulaStep { text: string; focus: string[]; goal?: boolean }
export interface AulaHandlers { next(): void; exit(): void; play(): void }

const el = () => document.getElementById("coach")!;
const num = (n: number) => n.toLocaleString("pt-BR");

export function hideCoach() {
  el().className = "panel";
}

export function showCoach(a: AulaView, step: AulaStep | null, wrong: boolean, on: AulaHandlers) {
  const def = LESSONS[a.id];
  const root = el();
  const dots = Array.from({ length: a.n }, (_, k) => `<i class="${k < a.i || (k === a.i && a.cleared) ? "ok" : k === a.i ? "now" : ""}"></i>`).join("");
  const head = `<div class="coach-top"><span>Lição ${a.i + 1} de ${a.n}</span><div class="coach-dots">${dots}</div>${a.result ? "" : `<button class="coach-skip" data-exit>Sair</button>`}</div>`;
  if (a.result) {
    const { paid, from, level } = a.result;
    root.innerHTML = `${head}
      <h3>${icon("trofeu-regional", "ico big")}Tutorial concluído!</h3>
      <p>${def.done}</p>
      ${paid
        ? `<div class="coach-prize">${paid.xp ? `<span>${icon("xp")}+${num(paid.xp)} XP</span>` : ""}${paid.coins ? `<span>${icon("moeda-jogo")}+${num(paid.coins)} moedas</span>` : ""}${paid.shards ? `<span>${icon("moeda-premium")}+${num(paid.shards)} Ego Shards</span>` : ""}</div>
           ${level > from ? `<p class="coach-level">Nível ${from} → <b>Nível ${level}</b></p>` : ""}`
        : `<p class="muted">Você já tinha recebido a recompensa do tutorial.</p>`}
      <div class="coach-btns"><button data-play>${icon(ACTION_ICON.chute, "ico sm")}Jogar contra bots fáceis</button><button class="ghost" data-exit>Ir para o saguão</button></div>`;
  } else if (a.cleared) {
    root.innerHTML = `${head}<h3 class="ok">Muito bem!</h3><p>${def.done}</p><div class="coach-btns"><button data-next>Próxima lição</button></div>`;
  } else {
    root.innerHTML = `${head}<h3>${def.title}</h3><p>${def.text}</p>${wrong ? `<p class="coach-wrong">Ainda não foi. ${def.hint}</p>` : ""}${step ? `<div class="coach-step">${step.text}</div>` : ""}`;
  }
  root.className = `panel show${a.cleared ? " cleared" : ""}${a.result ? " final" : ""}`;
  const bind = (sel: string, f: () => void) => root.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.onclick = () => { b.disabled = true; f(); }));
  bind("[data-next]", on.next);
  bind("[data-exit]", on.exit);
  bind("[data-play]", on.play);
}

/** Faz piscar os botões da vez e apaga os destaques antigos. */
export function pulse(step: AulaStep | null) {
  document.querySelectorAll(".pulse").forEach((b) => b.classList.remove("pulse"));
  if (!step) return;
  document.querySelectorAll<HTMLButtonElement>("#plan button[data-k], #menu button[data-k]").forEach((b) => {
    if (step.focus.includes(b.dataset.k!) && !b.disabled) b.classList.add("pulse");
  });
  if (step.goal) document.getElementById("goal")!.classList.add("pulse");
}
