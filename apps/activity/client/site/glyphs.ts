// Ícones vetoriais do portal (desenho original, traço grosso no estilo dos ícones do EGO). Cor por `currentColor`
// com um realce em `--g2` (segunda cor). Uso: glyph("finalizacao", "gl md").

const P: Record<string, string> = {
  // ---------- atributos ----------
  /** Finalização: bola com rastro de chute. */
  finalizacao: `<path d="M2 9h6M1 13h6M3 17h5" stroke-linecap="round"/><circle cx="15" cy="12" r="7"/><path class="f2" d="M15 8.6l2.6 1.9-1 3h-3.2l-1-3z"/><path d="M15 5v3.6M17.6 10.5l3.2-1.2M16.6 13.5l2 2.8M13.4 13.5l-2 2.8M12.4 10.5l-3.1-1.1" stroke-linecap="round"/>`,
  /** Passe: arco pontilhado de um pé ao outro com a bola no ar. */
  passe: `<path d="M3 18c3-10 12-12 18-6" stroke-dasharray="2.2 2.4" stroke-linecap="round"/><path d="M18.5 9.3l2.8 2.9-3.9.9" stroke-linecap="round" stroke-linejoin="round"/><circle class="f2" cx="9.5" cy="9" r="3"/><circle cx="3.5" cy="19" r="1.6"/>`,
  /** Drible: zigue-zague em volta de um cone. */
  drible: `<path d="M3 20c4 0 2-6 6-6s1 6 5 6 2-8 7-8" stroke-linecap="round"/><path class="f2" d="M11 3l3 8H8z" stroke-linejoin="round"/><circle cx="20.5" cy="9" r="2.2"/>`,
  /** Velocidade: raio com linhas de velocidade. */
  velocidade: `<path class="f2" d="M14 2L6 13.5h5.5L9.5 22 18 9.8h-5.6z" stroke-linejoin="round"/><path d="M1.5 8h3M1 12h2.5M2 16h3M19.5 15h3M20 19h2" stroke-linecap="round"/>`,
  /** Defesa: escudo com faixa. */
  defesa: `<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" stroke-linejoin="round"/><path class="f2" d="M12 6.2l4.6 1.7v3.7c0 2.9-1.9 5.1-4.6 6z" stroke-linejoin="round"/>`,
  /** Físico: tronco com ombros largos e ondas de impacto. */
  fisico: `<path d="M7 7.5c1.4-1.5 3-2 5-2s3.6.5 5 2l2.6 3.2-2.2 1.6-1.4-1.6V20H8v-9.3L6.6 12.3 4.4 10.7z" stroke-linejoin="round"/><path class="f2" d="M10 5.7a2 2 0 104 0" /><path d="M1.5 14c1 1.5 1 3 0 4.5M22.5 14c-1 1.5-1 3 0 4.5" stroke-linecap="round"/>`,
  /** Reflexo: luva de goleiro espalmando. */
  reflexo: `<path d="M7 21v-4.5L4.2 12a1.6 1.6 0 012.7-1.7L8.5 12V4.8a1.5 1.5 0 013 0V10V3.6a1.5 1.5 0 013 0V10V4.8a1.5 1.5 0 013 0V11V7.3a1.5 1.5 0 013 0v7.2c0 3.5-2.2 6.5-5.5 6.5z" stroke-linejoin="round"/><path class="f2" d="M8 17.5h9v3.5H8z"/>`,

  // ---------- sistemas ----------
  /** Traço: gema lapidada com brilho. */
  traco: `<path d="M6 3h12l4 6-10 12L2 9z" stroke-linejoin="round"/><path class="f2" d="M2 9h20M9 3l3 18M15 3l-3 18M6 3l3 6M18 3l-3 6" stroke-linejoin="round"/>`,
  /** Flow: chama azul em espiral. */
  flow: `<path d="M12 22c-4.4 0-7.5-3-7.5-7 0-3.4 2.4-5.4 3.6-8 .8 2 2 2.6 3 2.6C11 6.4 12.6 3.5 15.6 2c-.6 3 1 5 2.3 7 1 1.6 1.6 3.4 1.6 5.4 0 4.4-3.1 7.6-7.5 7.6z" stroke-linejoin="round"/><path class="f2" d="M12 19.5c-2 0-3.4-1.4-3.4-3.3 0-1.6 1.2-2.6 2-4 .5 1.2 1.3 1.6 2 1.6.2-1 .8-2 1.9-2.6.2 1.4.9 2.3 1.3 3.2.3.6.4 1.2.4 1.9 0 1.9-1.5 3.2-4.2 3.2z"/>`,
  /** Fôlego: pulmões. */
  folego: `<path d="M12 3v8M12 11c-1.5 0-2.5 1-3.4 1.8M12 11c1.5 0 2.5 1 3.4 1.8" stroke-linecap="round"/><path d="M8.5 6.5C5 7 3 11 3 15.5 3 19 4.4 21 7 21c2 0 3-1.4 3-3.6V9.5c0-1.8-.4-3.2-1.5-3z" stroke-linejoin="round"/><path class="f2" d="M15.5 6.5C19 7 21 11 21 15.5c0 3.5-1.4 5.5-4 5.5-2 0-3-1.4-3-3.6V9.5c0-1.8.4-3.2 1.5-3z" stroke-linejoin="round"/>`,
  /** Ego Shard: cristal. */
  shard: `<path d="M12 1.5l5 6-5 15-5-15z" stroke-linejoin="round"/><path class="f2" d="M12 1.5l5 6H7z" stroke-linejoin="round"/><path d="M4 11l3 3-2.2 4.5L2.5 14zM20 11l-3 3 2.2 4.5 2.3-4.5z" stroke-linejoin="round"/>`,
  /** Giro: cartas em leque com estrela. */
  giro: `<rect x="3" y="5" width="10" height="15" rx="2" transform="rotate(-12 8 12.5)"/><rect class="f2" x="11" y="4" width="10" height="15" rx="2" transform="rotate(10 16 11.5)"/><path d="M16.2 8.5l.9 2 2.1.2-1.6 1.4.5 2.1-1.9-1.1-1.8 1.1.4-2.1-1.6-1.4 2.1-.2z" stroke-width="1.2" stroke-linejoin="round"/>`,
  /** Cadeado. */
  cadeado: `<rect x="4.5" y="10.5" width="15" height="11" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/><path class="f2" d="M12 14.5v3" stroke-linecap="round"/>`,
  /** Mais (espaço vazio). */
  mais: `<path d="M12 5v14M5 12h14" stroke-linecap="round"/>`,
  /** Nível: divisas. */
  nivel: `<path d="M5 13l7-6 7 6" stroke-linecap="round" stroke-linejoin="round"/><path class="f2" d="M5 19l7-6 7 6" stroke-linecap="round" stroke-linejoin="round"/>`,
  /** Olho (mítico/escolha). */
  olho: `<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" stroke-linejoin="round"/><circle class="f2" cx="12" cy="12" r="3.4"/><path d="M12 1.5v2M4 3.5l1.3 1.6M20 3.5l-1.3 1.6" stroke-linecap="round"/>`,
  /** Alvo (condição de ativação). */
  alvo: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="f2" cx="12" cy="12" r="1.8"/>`,
  /** Coroa (passe de batalha). */
  coroa: `<path d="M3 18L2 7l5.5 4.5L12 4l4.5 7.5L22 7l-1 11z" stroke-linejoin="round"/><path class="f2" d="M3 18h18v3H3z"/>`,
  /** Árvore de técnicas: nós ligados. */
  arvore: `<path d="M12 6v5M12 11l-6 4M12 11l6 4" stroke-linecap="round"/><rect x="9" y="2" width="6" height="5" rx="1.2"/><rect class="f2" x="3" y="15" width="6" height="5" rx="1.2"/><rect class="f2" x="15" y="15" width="6" height="5" rx="1.2"/>`,
  /** Montagem: espaços de técnica. */
  montagem: `<rect x="2.5" y="4" width="8" height="7" rx="1.5"/><rect class="f2" x="13.5" y="4" width="8" height="7" rx="1.5"/><rect x="2.5" y="13" width="8" height="7" rx="1.5"/><rect x="13.5" y="13" width="8" height="7" rx="1.5" stroke-dasharray="2 2"/>`,
  /** Linhagens: hélice. */
  linhagem: `<path d="M7 2c0 5 10 5 10 10S7 17 7 22M17 2c0 5-10 5-10 10s10 5 10 10" stroke-linecap="round"/><path class="f2" d="M8.5 6h7M8.5 18h7M10 12h4" stroke-linecap="round"/>`,
  /** Mochila. */
  mochila: `<path d="M6 8a6 6 0 0112 0v11a2 2 0 01-2 2H8a2 2 0 01-2-2z" stroke-linejoin="round"/><path d="M9 8V5.5a3 3 0 016 0V8"/><path class="f2" d="M8.5 13h7v4h-7z"/>`,
  /** Guia: livro aberto com marcador. */
  guia: `<path d="M4 4.5A2.5 2.5 0 016.5 2H20v15.5H6.5A2.5 2.5 0 004 20z" stroke-linejoin="round"/><path d="M4 20a2.5 2.5 0 002.5 2.5H20v-5" stroke-linejoin="round"/><path class="f2" d="M8.5 6.5h7M8.5 10h5" stroke-linecap="round"/>`,
  /** Lupa (busca). */
  busca: `<circle cx="10.5" cy="10.5" r="6.5"/><path class="f2" d="M15.5 15.5l6 6" stroke-linecap="round"/>`,
  /** Bola. */
  bola: `<circle cx="12" cy="12" r="9.5"/><path class="f2" d="M12 7.8l3.6 2.6-1.4 4.2H9.8L8.4 10.4z"/><path d="M12 2.5v5.3M15.6 10.4l5-1.8M14.2 14.6l3 4.4M9.8 14.6l-3 4.4M8.4 10.4l-5-1.8" stroke-linecap="round"/>`,
};

export function glyph(name: string, cls = "gl"): string {
  const d = P[name];
  if (!d) return "";
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">${d}</svg>`;
}

/** Ícone de cada atributo. */
export const ATTR_GLYPH: Record<string, string> = { finalizacao: "finalizacao", passe: "passe", drible: "drible", velocidade: "velocidade", defesa: "defesa", fisico: "fisico", reflexo: "reflexo" };
/** Cor de cada atributo (para chips e barras). */
export const ATTR_COLOR: Record<string, string> = { finalizacao: "#ff6b6b", passe: "#38bdf8", drible: "#c084fc", velocidade: "#facc15", defesa: "#4ade80", fisico: "#fb923c", reflexo: "#22d3ee" };
