/** Espera antes de cada nova tentativa. Com o prazo de cada pedido, cobre um reinício do servidor. */
const ESPERAS_MS = [2_000, 3_000, 5_000, 5_000, 8_000, 10_000];
const PRAZO_MS = 8_000;

type Opcoes = {
  /** Pede um código novo ao Discord: cada código só vale uma vez. */
  autorizar: () => Promise<string>;
  /** Avisa que vai tentar de novo. */
  aoEsperar: () => void;
  dormir?: (ms: number) => Promise<unknown>;
};

/**
 * Troca o código do Discord pelo token no nosso servidor. Com o servidor fora do ar, quem responde é a hospedagem
 * (503 sem `error`) ou ninguém: aí tenta de novo. Recusa do nosso servidor vem com `error` e não adianta repetir.
 */
export async function pedirToken({ autorizar, aoEsperar, dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)) }: Opcoes): Promise<string> {
  for (let i = 0; ; i++) {
    const code = await autorizar();
    let data: { access_token?: string; error?: string } | null = null;
    try {
      const res = await fetch("/api/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }), signal: AbortSignal.timeout(PRAZO_MS) });
      data = await res.json();
    } catch {
      /* sem resposta, ou página de erro da hospedagem */
    }
    if (data?.access_token) return data.access_token;
    if (data?.error) throw new Error(data.error);
    if (i >= ESPERAS_MS.length) throw new Error("o servidor não respondeu. Feche e abra a atividade daqui a pouco.");
    aoEsperar();
    await dormir(ESPERAS_MS[i]);
  }
}
