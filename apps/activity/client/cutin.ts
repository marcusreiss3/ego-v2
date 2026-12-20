// Cut-in de técnica: faixa diagonal azul-noite com o olhar do personagem da linhagem e o nome da técnica.
// Imagens em client/public/cutins/, listadas em cutins.json: { "isagi": "isagi.webp" } (scripts/cutins.ts gera os dois).
// Sem imagem cadastrada: silhueta genérica de atleta desenhada aqui (original), na cor do time.

import { AWAKEN_MS, CUTIN_MS } from "./timing";

let manifest: Promise<Record<string, string>> | null = null;
const loadManifest = (): Promise<Record<string, string>> =>
  // sempre fresco: o servidor deixa arquivos de public/ em cache por dias, e uma lista velha (era {}) apaga todos os olhares
  (manifest ??= fetch("/cutins/cutins.json?v=2", { cache: "no-cache" })
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, string>>) : {}))
    .catch(() => ({})));

const prontas = new Map<string, HTMLImageElement>();
/** Baixa antes as artes de quem está em campo: o cut-in dura pouco mais de 1 s e não pode esperar a rede. */
export async function preloadCutins(lineages: string[]): Promise<void> {
  const m = await loadManifest();
  for (const id of lineages) {
    if (!m[id] || prontas.has(id)) continue;
    const img = new Image();
    img.src = `/cutins/${m[id]}`;
    prontas.set(id, img);
  }
}

/** Silhueta genérica em pose de chute (SVG original, só formas simples). */
function silhouette(color: string): string {
  return `<svg viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg" class="cutin-sil">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="${color}" stop-opacity=".9"/></linearGradient></defs>
    <g fill="url(#g)" stroke="#0b1020" stroke-width="5" stroke-linejoin="round">
      <circle cx="112" cy="40" r="24"/>
      <path d="M96 66 L132 66 L142 130 L118 136 L100 132 Z"/>
      <path d="M100 76 L60 104 L52 96 L94 64 Z"/>
      <path d="M130 74 L176 60 L180 70 L136 92 Z"/>
      <path d="M104 130 L82 196 L60 236 L46 228 L66 190 L84 128 Z"/>
      <path d="M128 132 L160 168 L192 168 L192 182 L152 184 L118 142 Z"/>
    </g>
    <circle cx="190" cy="196" r="12" fill="#fff" stroke="#0b1020" stroke-width="4"/>
  </svg>`;
}

export async function playCutin(opts: { lineage: string | null; tech: string; player: string; color: string; awakening: boolean; static?: boolean }): Promise<void> {
  const root = document.getElementById("cutin")!;
  const m = await loadManifest();
  const file = opts.lineage ? m[opts.lineage] : undefined;
  if (file) {
    // arte ainda baixando: espera um pouco, para a faixa não entrar vazia
    await preloadCutins([opts.lineage!]);
    await Promise.race([prontas.get(opts.lineage!)?.decode().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
  }
  const art = file
    ? `<img class="cutin-img" src="/cutins/${file}" alt="" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.fallback))" data-fallback='${silhouette(opts.color).replace(/'/g, "&#39;")}'>`
    : silhouette(opts.color);
  root.className = `cutin show${file ? " olhar" : ""}${opts.awakening ? " awaken" : ""}${opts.static ? " static" : ""}`;
  root.style.setProperty("--team", opts.color);
  root.innerHTML = `
    <div class="cutin-band">
      <div class="cutin-lines"></div>
      <div class="cutin-art">${art}</div>
      <div class="cutin-text">
        ${opts.awakening ? '<div class="cutin-tag"><img class="ico big" src="/icons/despertar.webp" alt="" onerror="this.remove()"> DESPERTAR</div>' : ""}
        <div class="cutin-name">${escapeHtml(opts.tech)}</div>
        <div class="cutin-player">${escapeHtml(opts.player)}</div>
      </div>
    </div>`;
  const ms = opts.awakening ? AWAKEN_MS : CUTIN_MS;
  await new Promise((r) => setTimeout(r, ms - 150));
  root.className = "cutin";
  await new Promise((r) => setTimeout(r, 150));
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
