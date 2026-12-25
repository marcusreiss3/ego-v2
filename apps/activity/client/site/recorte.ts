// Ajuste da foto do jogador: arrasta e aproxima a imagem dentro da moldura 4:5. Fica fora do #app, para o redesenho da
// página não fechar no meio. O servidor confere e faz o corte.

export type Recorte = { x: number; y: number; w: number };
const RATIO = 4 / 5;
const ZOOM_MAX = 5;

export function abrirRecorte(o: { src: string; atual: Recorte | null; salvar(r: Recorte | null): Promise<boolean> }) {
  if (document.querySelector(".rec")) return;
  const voltar = document.activeElement as HTMLElement | null;
  const el = document.createElement("div");
  el.className = "modal rec";
  el.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="rec-t">
    <h2 id="rec-t">Ajustar foto</h2>
    <p class="muted">Arraste a imagem e use o zoom. É assim que ela aparece no /perfil, aqui e nas partidas.</p>
    <div class="rec-q" tabindex="0" role="group" aria-label="Foto: use as setas para mover, + e - para o zoom"><img alt="" draggable="false"></div>
    <label class="rec-z">Zoom<input type="range" min="1" max="${ZOOM_MAX}" step="0.01" value="1" disabled></label>
    <p class="rec-e" role="alert"></p>
    <div class="row"><button class="btn primary" data-rec="salvar" disabled>Salvar</button>${o.atual ? `<button class="btn" data-rec="auto">Voltar ao automático</button>` : ""}<button class="btn" data-rec="fechar">Cancelar</button></div>
  </div>`;
  const q = el.querySelector<HTMLElement>(".rec-q")!, img = q.querySelector("img")!, range = el.querySelector("input")!, erro = el.querySelector<HTMLElement>(".rec-e")!;
  const botoes = [...el.querySelectorAll<HTMLButtonElement>("button")];
  let W = 0, H = 0, ocupado = false;
  /** Centro (fração da imagem) e zoom (1 = o maior recorte que cabe). */
  let cx = 0.5, cy = 0.5, z = 1;
  const larg = () => Math.min(W, H * RATIO) / z;

  const pinta = () => {
    const w = larg(), h = w / RATIO;
    cx = Math.max(w / 2 / W, Math.min(1 - w / 2 / W, cx));
    cy = Math.max(h / 2 / H, Math.min(1 - h / 2 / H, cy));
    // tudo em % da moldura: acompanha se a tela mudar de tamanho
    img.style.width = `${(W / w) * 100}%`;
    img.style.height = `${(H / h) * 100}%`;
    img.style.left = `${(-(cx * W - w / 2) / w) * 100}%`;
    img.style.top = `${(-(cy * H - h / 2) / h) * 100}%`;
    range.value = String(z);
  };
  /** Zoom mantendo parado o ponto (px, py) da moldura (fração). */
  const zoom = (novo: number, px = 0.5, py = 0.5) => {
    const a = larg();
    z = Math.max(1, Math.min(ZOOM_MAX, novo));
    const d = a - larg();
    cx += ((px - 0.5) * d) / W;
    cy += ((py - 0.5) * d) / RATIO / H;
    pinta();
  };
  const move = (dx: number, dy: number) => {
    const k = larg() / q.clientWidth;
    cx -= (dx * k) / W;
    cy -= (dy * k) / H;
    pinta();
  };

  img.onload = () => {
    W = img.naturalWidth;
    H = img.naturalHeight;
    if (o.atual) {
      z = Math.max(1, Math.min(ZOOM_MAX, Math.min(W, H * RATIO) / (o.atual.w * W)));
      cx = o.atual.x + o.atual.w / 2;
      cy = o.atual.y + (o.atual.w * W) / RATIO / 2 / H;
    } else cy = 0; // rosto costuma estar no alto
    range.disabled = false;
    botoes[0].disabled = false;
    pinta();
  };
  img.onerror = () => (erro.textContent = "Não deu para abrir a imagem. Feche e tente de novo.");

  // sem isto o navegador lê o arrasto como rolagem e engole o toque seguinte (o Salvar só ia no segundo)
  for (const t of ["touchstart", "touchmove"] as const) q.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  const dedos = new Map<number, [number, number]>();
  q.addEventListener("pointerdown", (e) => {
    if (!W) return;
    q.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
  });
  q.addEventListener("pointermove", (e) => {
    const antes = dedos.get(e.pointerId);
    if (!antes || ocupado) return;
    const outro = [...dedos].find(([id]) => id !== e.pointerId)?.[1];
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    const dx = e.clientX - antes[0], dy = e.clientY - antes[1];
    if (!outro) return move(dx, dy);
    // dois dedos: a distância dá o zoom e o meio arrasta
    const r = q.getBoundingClientRect();
    const d0 = Math.hypot(antes[0] - outro[0], antes[1] - outro[1]), d1 = Math.hypot(e.clientX - outro[0], e.clientY - outro[1]);
    move(dx / 2, dy / 2);
    if (d0 > 10) zoom((z * d1) / d0, ((e.clientX + outro[0]) / 2 - r.left) / r.width, ((e.clientY + outro[1]) / 2 - r.top) / r.height);
  });
  for (const t of ["pointerup", "pointercancel"] as const) q.addEventListener(t, (e) => dedos.delete(e.pointerId));
  q.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!W || ocupado) return;
    const r = q.getBoundingClientRect();
    zoom(z * Math.exp(-e.deltaY * 0.0015), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }, { passive: false });
  range.addEventListener("input", () => zoom(Number(range.value)));

  const fechar = () => {
    if (ocupado) return;
    removeEventListener("keydown", tecla, true);
    el.remove();
    voltar?.isConnected ? voltar.focus() : document.querySelector<HTMLElement>("[data-foto-ajuste]")?.focus();
  };
  const enviar = async (r: Recorte | null) => {
    if (ocupado) return;
    ocupado = true;
    erro.textContent = "";
    const antes = botoes.map((b) => b.disabled);
    botoes.forEach((b) => (b.disabled = true));
    let ok = false;
    try {
      ok = await o.salvar(r);
    } catch {
      erro.textContent = "Erro de conexão. Tente de novo.";
    }
    ocupado = false;
    botoes.forEach((b, i) => (b.disabled = antes[i]));
    if (ok) fechar();
  };
  const tecla = (e: KeyboardEvent) => {
    // com a janela aberta, as setas e o Esc são dela
    e.stopPropagation();
    if (e.key === "Escape") return fechar();
    if (e.key === "Tab") {
      const f = [...el.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), .rec-q")];
      const i = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      return;
    }
    if (document.activeElement !== q || !W || ocupado) return;
    const passo = 12;
    const seta = ({ ArrowLeft: [passo, 0], ArrowRight: [-passo, 0], ArrowUp: [0, passo], ArrowDown: [0, -passo] } as Record<string, [number, number]>)[e.key];
    if (seta) move(...seta);
    else if (e.key === "+" || e.key === "=") zoom(z * 1.1);
    else if (e.key === "-") zoom(z / 1.1);
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", tecla, true);
  el.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-rec]")?.dataset.rec;
    if (a === "fechar") fechar();
    else if (a === "auto") void enviar(null);
    else if (a === "salvar") {
      const w = larg(), h = w / RATIO;
      void enviar({ x: cx - w / 2 / W, y: cy - h / 2 / H, w: w / W });
    }
  });
  document.body.append(el);
  img.src = o.src;
  q.focus({ preventScroll: true });
}
