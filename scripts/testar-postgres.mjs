// corepack pnpm test:postgres — os testes do banco em cima de um Postgres embutido (PGlite), o mesmo da hospedagem.
// Rode antes de subir SQL novo. Poucos por vez: cada banco é um servidor inteiro na memória.
import { spawnSync } from 'node:child_process';

// O Node 24 às vezes cai no meio ("Check failed: jit_page…" ou só "Channel closed"), com todos os testes passando: ao otimizar a
// ponte WebAssembly → JS, que as threads dividem, ele libera a mesma memória duas vezes (TierUpWasmToJSWrapper). O PGlite é
// WebAssembly; com o limite lá no alto essa otimização nunca acontece. Em threads, a opção vale para todas de uma vez.
const SEM_QUEDA = '--wasm-wrapper-tiering-budget=1000000000';

const r = spawnSync(process.execPath, [SEM_QUEDA, 'node_modules/vitest/vitest.mjs', 'run', '--root', 'packages/db', '--pool=threads', '--maxWorkers=2', '--minWorkers=1', '--testTimeout=60000'], { stdio: 'inherit', env: { ...process.env, EGO_TEST_PG: '1' } });
process.exit(r.status ?? 1);
