// Comemorações do portal: estilhaços que saem de onde a pessoa tocou, números que sobem contando e faíscas.
// Só transform e opacidade; tudo desliga com "reduzir movimento".

import { iconUrl } from "../icons";

const parado = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let toque = { x: innerWidth / 2, y: innerHeight / 2 };
document.addEventListener("click", (e) => {
  // clique pelo teclado não tem posição: usa o meio do botão
  const r = (e.target as HTMLElement).getBoundingClientRect?.();
  toque = e.detail || !r ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, true);

const CORES = ["#2fe3ff", "#2f62ff", "#ffffff", "#ffc83d"];

/** Explosão de estilhaços no último toque. `figuras`: ícones que voam junto (ex.: "moeda-premium"). */
export function festa(quantos = 18, figuras: string[] = []) {
  if (parado()) return;
  const box = document.createElement("div");
  box.className = "festa";
  box.style.cssText = `left:${toque.x}px;top:${toque.y}px`;
  document.body.append(box);
  const fim: Promise<unknown>[] = [];
  const anel = document.createElement("i");
  anel.className = "anel";
  box.append(anel);
  fim.push(anel.animate([{ transform: "scale(.2)", opacity: 1 }, { transform: `scale(${1 + quantos / 14})`, opacity: 0 }], { duration: 520, easing: "ease-out", fill: "forwards" }).finished);
  for (let i = 0; i < quantos; i++) {
    const fig = figuras.length && i % 3 === 0 ? figuras[(i / 3) % figuras.length | 0] : null;
    const el = document.createElement(fig ? "img" : "i");
    if (fig) (el as HTMLImageElement).src = iconUrl(fig);
    else el.style.background = CORES[i % CORES.length];
    box.append(el);
    const a = (i / quantos) * Math.PI * 2 + Math.random() * 0.5;
    const d = 70 + Math.random() * (60 + quantos * 5);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    const giro = Math.random() * 540 - 270;
    fim.push(
      el.animate(
        [
          { transform: "translate(0,0) scale(.3)", opacity: 1 },
          { transform: `translate(${x}px,${y}px) rotate(${giro / 2}deg) scale(1)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${x * 1.15}px,${y + 130}px) rotate(${giro}deg) scale(.6)`, opacity: 0 },
        ],
        { duration: 750 + Math.random() * 450, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" },
      ).finished,
    );
  }
  void Promise.allSettled(fim).then(() => box.remove());
}

/** Números com data-conta sobem contando ao abrir a tela. */
export function contar(raiz: HTMLElement) {
  if (parado()) return;
  raiz.querySelectorAll<HTMLElement>("[data-conta]").forEach((el) => {
    const alvo = Number(el.dataset.conta);
    if (!Number.isFinite(alvo) || alvo < 2) return;
    const t0 = performance.now();
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      el.textContent = Math.round(alvo * (1 - (1 - k) ** 3)).toLocaleString("pt-BR");
      if (k < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}

/** Faíscas subindo (decoração do fundo de um destaque). */
export const faiscas = (n: number) => `<span class="faiscas" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="--x:${(i * 37 + 8) % 100}%;--s:${4 + ((i * 5) % 7)}px;--t:${(4 + ((i * 13) % 40) / 10).toFixed(1)}s;--a:-${((i * 17) % 60) / 10}s"></i>`).join("")}</span>`;
