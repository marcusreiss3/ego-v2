// Leitura em lote. No Postgres cada consulta para o processo até o banco responder: uma tela montada para várias pessoas
// repetia a mesma consulta centenas de vezes. Dentro de `leitura(fn)`, consulta igual vai ao banco uma vez só.

import type { DatabaseSync } from 'node:sqlite';

type Linha = Record<string, unknown>;

export function comLeitura(db: DatabaseSync): { db: DatabaseSync; leitura: <T>(fn: () => T) => T } {
  let guardadas: Map<string, { sql: string; valor: unknown }> | null = null;

  /** Gravou: o que foi lido daquela tabela não vale mais (sem saber a tabela, nada vale). */
  function gravou(sql: string) {
    if (!guardadas?.size) return;
    const tabela = /^\s*(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE|DELETE\s+FROM)\s+(\w+)/i.exec(sql)?.[1];
    if (!tabela) return guardadas.clear();
    const cita = new RegExp(`\\b${tabela}\\b`, 'i');
    for (const [k, g] of guardadas) if (cita.test(g.sql)) guardadas.delete(k);
  }

  const novo = {
    close: () => db.close(),
    get isTransaction() {
      return (db as unknown as { isTransaction?: boolean }).isTransaction;
    },
    exec(sql: string) {
      gravou(sql);
      db.exec(sql);
    },
    prepare(sql: string) {
      const st = db.prepare(sql) as unknown as Record<'get' | 'all' | 'run', (...v: unknown[]) => unknown>;
      const le = /^\s*SELECT\b/i.test(sql);
      const ler = (como: 'get' | 'all', v: unknown[]) => {
        if (!le) {
          gravou(sql);
          return st[como](...v);
        }
        if (!guardadas) return st[como](...v);
        const k = `${como}|${sql}|${JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? `${x}n` : x))}`;
        let g = guardadas.get(k);
        if (!g) guardadas.set(k, (g = { sql, valor: st[como](...v) }));
        // cópia: quem mexe na linha não muda a de quem lê depois
        return como === 'all' ? (g.valor as Linha[]).map((l) => ({ ...l })) : g.valor && { ...(g.valor as Linha) };
      };
      return {
        get: (...v: unknown[]) => ler('get', v),
        all: (...v: unknown[]) => ler('all', v),
        run: (...v: unknown[]) => {
          gravou(sql);
          return st.run(...v);
        },
      };
    },
  };

  return {
    db: novo as unknown as DatabaseSync,
    leitura(fn) {
      if (guardadas) return fn();
      guardadas = new Map();
      try {
        return fn();
      } finally {
        guardadas = null;
      }
    },
  };
}
