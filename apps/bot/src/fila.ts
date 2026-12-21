// Fila e memória dos desenhos: um pico de telas não atrasa todas juntas, e o que já foi feito não é refeito.

import { availableParallelism } from "node:os";

/** Fila com `limite` tarefas ao mesmo tempo, na ordem de chegada. */
export function criarFila(limite: number) {
  let rodando = 0;
  const espera: (() => void)[] = [];
  return async <T>(tarefa: () => Promise<T>): Promise<T> => {
    // quem sai passa a vaga direto para o próximo: ninguém fura a fila
    if (rodando >= limite) await new Promise<void>((ok) => espera.push(ok));
    else rodando++;
    try {
      return await tarefa();
    } finally {
      const proximo = espera.shift();
      if (proximo) proximo();
      else rodando--;
    }
  };
}

/** Fila única dos desenhos do bot. Não chame de dentro de outro desenho: um esperaria o outro. */
export const naFila = criarFila(Math.max(1, Math.floor(availableParallelism() / 2)));

/**
 * Memória com no máximo `max` valores (sai o usado há mais tempo) por `ttl` ms. Pedidos iguais ao mesmo tempo dividem
 * o mesmo trabalho; erro não fica guardado.
 */
export function criarMemoria<T>(max: number, ttl = Infinity) {
  const m = new Map<string, { v: Promise<T>; ate: number }>();
  return (chave: string, fazer: () => Promise<T>): Promise<T> => {
    const tem = m.get(chave);
    m.delete(chave);
    if (tem && tem.ate > Date.now()) {
      m.set(chave, tem);
      return tem.v;
    }
    const novo = { v: fazer(), ate: Date.now() + ttl };
    m.set(chave, novo);
    novo.v.catch(() => m.get(chave) === novo && m.delete(chave));
    if (m.size > max) m.delete(m.keys().next().value!);
    return novo.v;
  };
}
