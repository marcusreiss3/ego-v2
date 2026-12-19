// corepack pnpm test:postgres — os testes do banco em cima de um Postgres embutido (PGlite), o mesmo da hospedagem.
// Rode antes de subir SQL novo. Poucos por vez: cada banco é um servidor inteiro na memória.
import { spawnSync } from 'node:child_process';

const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--root', 'packages/db', '--maxWorkers=2', '--minWorkers=1', '--testTimeout=60000'], { stdio: 'inherit', env: { ...process.env, EGO_TEST_PG: '1' } });
process.exit(r.status ?? 1);
