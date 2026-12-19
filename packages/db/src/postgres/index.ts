// Postgres com a mesma cara do node:sqlite (síncrono): uma thread fala com o banco e quem chamou espera a resposta.
// Assim o resto do pacote continua com um código só para o PC (SQLite) e a hospedagem (Postgres). Veio do Poke Project.

import type { DatabaseSync } from 'node:sqlite';
import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import { comIdAutomatico, traduzir, traduzirScript } from './dialeto';

const PRAZO_MS = 45_000;

export interface ConexaoPg {
  url: string;
  ssl: { ca?: string; cert?: string; key?: string } | null;
}

/** EGO_PG_URL e, se houver, os certificados em base64 (a Square exige os três). Sem EGO_PG_URL: null (usa SQLite). */
export function conexaoDoAmbiente(env: NodeJS.ProcessEnv = process.env): ConexaoPg | null {
  const url = env.EGO_PG_URL?.trim();
  if (!url) return null;
  const ler = (k: string) => (env[k]?.trim() ? Buffer.from(env[k]!.trim(), 'base64').toString('utf8') : undefined);
  const ssl = { ca: ler('PG_SSL_CA_B64'), cert: ler('PG_SSL_CERT_B64'), key: ler('PG_SSL_KEY_B64') };
  return { url, ssl: ssl.ca || ssl.cert || ssl.key ? ssl : null };
}

type Valor = null | string | Uint8Array;
interface Resposta {
  id: number;
  campos: string[];
  linhas: unknown[][];
  mudancas: number;
  erro?: { mensagem: string; codigo: string | null };
}

function valorParaOBanco(v: unknown): Valor {
  if (v === null) return null;
  if (typeof v === 'number') return Number.isNaN(v) ? null : String(v);
  if (typeof v === 'bigint') return String(v);
  if (typeof v === 'string') return v.includes('\0') ? v.replaceAll('\0', '') : v;
  if (v instanceof Uint8Array) return v;
  throw new TypeError(`Valor que o banco não aceita: ${typeof v}`);
}

/** Quanto o banco está segurando o processo (quem lê, zera). */
const medida = { consultas: 0, ms: 0, pior: 0, piorSql: '' };
export function lerMedidaDoBanco() {
  const m = { ...medida };
  Object.assign(medida, { consultas: 0, ms: 0, pior: 0, piorSql: '' });
  return m;
}

export function abrirPostgres(alvo: ConexaoPg | 'pglite'): DatabaseSync {
  const sinal = new SharedArrayBuffer(4);
  const aviso = new Int32Array(sinal);
  const { port1, port2 } = new MessageChannel();
  const trabalhador = new Worker(new URL('./trabalhador.mjs', import.meta.url), {
    workerData: { tipo: alvo === 'pglite' ? 'pglite' : 'pg', conexao: alvo === 'pglite' ? null : alvo, sinal, porta: port2 },
    transferList: [port2],
    execArgv: [], // sem o tsx dentro da thread
  });
  // não segura o processo aberto: quem manda na vida dele é o Discord ou o servidor HTTP
  trabalhador.unref();
  port1.unref();
  let proximoId = 1;
  let emTransacao = false;

  function pedir(texto: string, valores: Valor[] | null, leitura: boolean): Resposta {
    const id = proximoId++;
    const inicio = performance.now();
    port1.postMessage({ id, texto, valores, leitura });
    for (;;) {
      const visto = Atomics.load(aviso, 0);
      const chegou = receiveMessageOnPort(port1) as { message: Resposta } | undefined;
      if (chegou) {
        if (chegou.message.id !== id) continue; // resposta atrasada de um pedido que estourou o prazo
        const ms = performance.now() - inicio;
        medida.consultas++;
        medida.ms += ms;
        if (ms > medida.pior) Object.assign(medida, { pior: ms, piorSql: texto.slice(0, 120) });
        const { erro } = chegou.message;
        if (erro) {
          // quem trata duplicado procura "UNIQUE", o texto do SQLite
          const mensagem = erro.codigo === '23505' ? `UNIQUE constraint failed: ${erro.mensagem}` : erro.mensagem;
          throw Object.assign(new Error(`${mensagem} [${texto.replace(/\s+/g, ' ').slice(0, 160)}]`), { code: erro.codigo });
        }
        return chegou.message;
      }
      const resta = PRAZO_MS - (performance.now() - inicio);
      if (resta <= 0) throw new Error('O banco não respondeu a tempo.');
      Atomics.wait(aviso, 0, visto, resta);
    }
  }

  const banco = {
    close: () => void trabalhador.terminate(),
    get isTransaction() {
      return emTransacao;
    },
    exec(sql: string) {
      const texto = traduzirScript(sql);
      if (!texto) return;
      const controle = /^(BEGIN|COMMIT|ROLLBACK)$/i.exec(texto)?.[1]?.toUpperCase();
      try {
        pedir(texto, null, false);
        if (controle) emTransacao = controle === 'BEGIN';
      } finally {
        // desfazer nunca deixa transação aberta: com a conexão perdida, o servidor já desfez
        if (controle === 'ROLLBACK') emTransacao = false;
      }
    },
    prepare(sql: string) {
      const t = traduzir(sql);
      const leitura = /^\s*SELECT\b/i.test(t.sql);
      // lastInsertRowid vem de graça no SQLite; aqui o INSERT devolve o `id` automático
      const alvoDoInsert = /^\s*INSERT\s+INTO\s+(\w+)/i.exec(t.sql)?.[1]?.toLowerCase();
      const comId = !!alvoDoInsert && comIdAutomatico.has(alvoDoInsert) && !/\bRETURNING\b/i.test(t.sql);
      const texto = comId ? `${t.sql} RETURNING id` : t.sql;
      const rodar = (valores: unknown[]) => pedir(texto, valores.map(valorParaOBanco), leitura);
      const linhas = (valores: unknown[]) => {
        const r = rodar(valores);
        return r.linhas.map((l) => {
          const linha = Object.create(null) as Record<string, unknown>;
          r.campos.forEach((c, k) => {
            if (c !== 'rowid' || t.pedeRowid) linha[c] = l[k];
          });
          return linha;
        });
      };
      return {
        all: (...valores: unknown[]) => linhas(valores),
        get: (...valores: unknown[]) => linhas(valores)[0],
        run: (...valores: unknown[]) => {
          const r = rodar(valores);
          return { changes: r.mudancas, lastInsertRowid: comId ? Number(r.linhas.at(-1)?.[0] ?? 0) : 0 };
        },
      };
    },
  };
  return banco as unknown as DatabaseSync;
}
