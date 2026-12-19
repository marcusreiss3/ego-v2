// Onde os dados ficam: Postgres na hospedagem (EGO_PG_URL), SQLite num arquivo no PC, memória nos testes.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { abrirPostgres, conexaoDoAmbiente } from './postgres';

/** Testes no Postgres embutido (EGO_TEST_PG=1): cada banco é um servidor inteiro na memória, então só os últimos ficam. */
const embutidos: DatabaseSync[] = [];
function postgresDeTeste(): DatabaseSync {
  const db = abrirPostgres('pglite');
  embutidos.push(db);
  if (embutidos.length > 3) embutidos.shift()!.close();
  return db;
}

export function abrirBanco(file: string): DatabaseSync {
  if (file === ':memory:') return process.env.EGO_TEST_PG === '1' ? postgresDeTeste() : new DatabaseSync(file);
  const pg = conexaoDoAmbiente();
  if (pg) return abrirPostgres(pg);
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  // a Activity e o bot abrem o mesmo arquivo
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

/** Para o log de início: onde os dados estão, sem senha. */
export function nomeDoBanco(file: string): string {
  const pg = conexaoDoAmbiente();
  return pg ? `Postgres (${new URL(pg.url).host})` : file;
}
