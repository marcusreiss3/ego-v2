// A thread que conversa com o Postgres para o index.ts desta pasta. Uma conexao so', um pedido
// por vez, na ordem: e' o que da' ao jogo a mesma garantia do SQLite (nada acontece no meio
// de uma transacao). `tipo: "pglite"` e' o Postgres embutido dos testes.
import { workerData } from "node:worker_threads";

const { tipo, conexao, sinal, porta } = workerData;
const aviso = new Int32Array(sinal);

// COUNT e SUM voltam como texto (cabem mais digitos que um number), e verdadeiro/falso no SQLite e' 1/0.
const LEITORES = { 16: (v) => (v === "t" || v === "true" ? 1 : 0), 20: Number, 1700: Number };

let cliente = null;
/** A conexao caiu no meio de uma transacao: o servidor ja' desfez tudo, e o COMMIT nao pode fingir que deu certo. */
let transacaoPerdida = false;
let emTransacao = false;
/** Um comando da transacao falhou: o Postgres ja' vai desfazer tudo, e um COMMIT nao pode fingir que gravou. */
let falhouNaTransacao = false;
let naoTentarAte = 0;

/**
 * Bot e Activity são dois processos com uma conexão cada. No SQLite, BEGIN IMMEDIATE deixa um por vez ler-alterar-gravar;
 * aqui a mesma garantia vem desta trava, que vale até o COMMIT ou o ROLLBACK.
 */
const ABRIR = "BEGIN; SELECT pg_advisory_xact_lock(3605)";

async function conectar() {
  if (tipo === "pglite") {
    const { PGlite } = await import("@electric-sql/pglite");
    const banco = await PGlite.create({ parsers: LEITORES });
    return {
      async consultar(texto, valores) {
        if (!valores) {
          const r = await banco.exec(texto);
          return { campos: [], linhas: [], mudancas: r.at(-1)?.affectedRows ?? 0 };
        }
        const r = await banco.query(texto, valores, { rowMode: "array" });
        return { campos: r.fields.map((f) => f.name), linhas: r.rows, mudancas: r.affectedRows ?? 0 };
      },
    };
  }
  const { default: pg } = await import("pg");
  const c = new pg.Client({
    connectionString: conexao.url,
    ssl: conexao.ssl ?? undefined,
    application_name: "ego",
    keepAlive: true,
    connectionTimeoutMillis: 8_000,
    statement_timeout: 20_000,
    query_timeout: 22_000,
    types: { getTypeParser: (oid, formato) => LEITORES[oid] ?? pg.types.getTypeParser(oid, formato) },
  });
  const ligado = { vivo: true };
  const caiu = () => {
    ligado.vivo = false;
    if (cliente === conexaoNova) {
      cliente = null;
      if (emTransacao) transacaoPerdida = true;
    }
  };
  c.on("error", caiu);
  c.on("end", caiu);
  const conexaoNova = {
    async consultar(texto, valores) {
      const r = await c.query(valores ? { text: texto, values: valores, rowMode: "array" } : texto);
      const ultimo = Array.isArray(r) ? r.at(-1) : r;
      return { campos: ultimo?.fields?.map((f) => f.name) ?? [], linhas: valores ? ultimo.rows : [], mudancas: ultimo?.rowCount ?? 0 };
    },
    vivo: () => ligado.vivo,
    fechar: () => c.end().catch(() => undefined),
  };
  await c.connect();
  return conexaoNova;
}

async function garantirConexao() {
  if (cliente) return;
  // Banco fora do ar: cada tentativa segura o bot. Falha na hora durante alguns segundos entre elas.
  if (Date.now() < naoTentarAte) throw new Error("O banco está fora do ar.");
  try {
    cliente = await conectar();
    naoTentarAte = 0;
  } catch (erro) {
    naoTentarAte = Date.now() + 5_000;
    throw erro;
  }
}

async function atender({ texto, valores, leitura }) {
  const controle = valores ? null : /^\s*(BEGIN|COMMIT|ROLLBACK)\s*$/i.exec(texto)?.[1].toUpperCase();
  if (transacaoPerdida) {
    if (controle !== "ROLLBACK") throw new Error("A conexão com o banco caiu no meio da transação; nada foi gravado.");
    transacaoPerdida = false;
    emTransacao = false;
    return { campos: [], linhas: [], mudancas: 0 };
  }
  if (controle === "ROLLBACK" && !cliente) {
    emTransacao = false;
    return { campos: [], linhas: [], mudancas: 0 };
  }
  if (controle) {
    const falhou = falhouNaTransacao;
    falhouNaTransacao = false;
    if (controle === "COMMIT" && falhou) {
      await cliente?.consultar("ROLLBACK", null);
      emTransacao = false;
      throw new Error("O banco desfez a transação: um comando dela tinha falhado.");
    }
  }
  for (let tentativa = 1; ; tentativa++) {
    await garantirConexao();
    const atual = cliente;
    try {
      if (controle === "BEGIN") emTransacao = true;
      const r = await atual.consultar(controle === "BEGIN" ? ABRIR : texto, valores);
      if (controle === "COMMIT" || controle === "ROLLBACK") emTransacao = false;
      return r;
    } catch (erro) {
      // Sem codigo do Postgres (5 letras), o problema e' a conexao ou o prazo: ela nao serve mais.
      const daConexao = tipo !== "pglite" && (!/^[0-9A-Z]{5}$/.test(erro.code ?? "") || /^(57P|08)/.test(erro.code));
      if (!daConexao) {
        if (controle === "BEGIN") {
          // a transação abriu e a trava não veio: fecha, para a conexão voltar limpa
          emTransacao = false;
          await atual.consultar("ROLLBACK", null).catch(() => undefined);
        } else if (emTransacao) falhouNaTransacao = true;
        throw erro;
      }
      const perdeu = emTransacao && controle !== "BEGIN";
      if (cliente === atual) cliente = null;
      void atual.fechar?.();
      transacaoPerdida = perdeu && controle !== "ROLLBACK" && controle !== "COMMIT";
      if (!perdeu || controle === "ROLLBACK" || controle === "COMMIT") emTransacao = false;
      if (controle === "ROLLBACK") return { campos: [], linhas: [], mudancas: 0 };
      // So' repete o que com certeza nao grava duas vezes.
      if (perdeu || tentativa > 1 || !(leitura || controle === "BEGIN")) throw erro;
    }
  }
}

porta.on("message", async (pedido) => {
  let resposta;
  try {
    resposta = { id: pedido.id, ...(await atender(pedido)) };
  } catch (erro) {
    resposta = { id: pedido.id, erro: { mensagem: erro.message, codigo: erro.code ?? null } };
  }
  porta.postMessage(resposta);
  Atomics.add(aviso, 0, 1);
  Atomics.notify(aviso, 0);
});
