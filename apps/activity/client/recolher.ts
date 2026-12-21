// Blocos do HUD que o jogador abre e fecha com um toque. No celular começam fechados; a escolha fica salva no aparelho.

const chave = (id: string) => `ego.hud.${id}`;

function lido(id: string): string | null {
  // dentro do Discord o navegador pode negar o armazenamento
  try { return localStorage.getItem(chave(id)); } catch { return null; }
}

/** Liga o cabeçalho `botao` ao bloco `id`: fechado = classe "fechado" no bloco. */
export function recolhivel(id: string, botao: string) {
  const bloco = document.getElementById(id)!, b = document.getElementById(botao)!;
  const celular = matchMedia("(pointer: coarse), (max-width: 640px) and (orientation: portrait)").matches;
  const aplicar = (fechado: boolean) => {
    bloco.classList.toggle("fechado", fechado);
    b.setAttribute("aria-expanded", String(!fechado));
    b.title = fechado ? "Mostrar" : "Ocultar";
  };
  aplicar((lido(id) ?? (celular ? "fechado" : "aberto")) === "fechado");
  b.addEventListener("click", () => {
    const fechado = !bloco.classList.contains("fechado");
    aplicar(fechado);
    try { localStorage.setItem(chave(id), fechado ? "fechado" : "aberto"); } catch { /* vale só nesta sessão */ }
  });
}
