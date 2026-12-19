// Monta em output/square/ o que roda na hospedagem: bot e Activity num arquivo cada, o cliente pronto e a arte.
// A Square instala com npm, que não entende o workspace do pnpm: por isso o package.json de lá é gerado aqui.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const sai = join(raiz, 'output/square');
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1554843097672974396'; // público: vai no cliente de qualquer jeito

rmSync(sai, { recursive: true, force: true });
mkdirSync(sai, { recursive: true });
execFileSync(process.execPath, ['--import', 'tsx', 'scripts/icons.ts'], { cwd: join(raiz, 'apps/activity'), stdio: 'inherit' });

// ---------- cliente da Activity e portal ----------
const daActivity = createRequire(join(raiz, 'apps/activity/package.json'));
const { build: vite } = await import(pathToFileURL(join(dirname(daActivity.resolve('vite/package.json')), 'dist/node/index.js')).href);
const cliente = join(raiz, 'apps/activity/client');
await vite({
  root: cliente, configFile: false, envDir: false, logLevel: 'warn',
  define: { __DISCORD_CLIENT_ID__: JSON.stringify(CLIENT_ID) },
  build: { outDir: join(sai, 'apps/activity/client-dist'), emptyOutDir: true, chunkSizeWarningLimit: 4000, rollupOptions: { input: [join(cliente, 'index.html'), join(cliente, 'site/index.html')] } },
});

// ---------- bot e servidor ----------
const FORA = ['discord.js', 'sharp', 'ws', 'pg', 'vite'];
/** Num arquivo só, import.meta.url deixaria de apontar para a pasta de cada módulo (arte, thread do banco). */
const lugarDeCadaUm = {
  name: 'lugar-de-cada-um',
  setup(b) {
    b.onLoad({ filter: /\.ts$/ }, (a) => {
      if (a.path.includes('node_modules')) return undefined;
      const rel = relative(raiz, a.path).replace(/\\/g, '/');
      return { loader: 'ts', contents: readFileSync(a.path, 'utf8').replaceAll('import.meta.url', `__lugar(${JSON.stringify(rel)})`) };
    });
  },
};
await esbuild({
  absWorkingDir: raiz,
  entryPoints: { bot: 'apps/bot/src/index.ts', activity: 'apps/activity/server/index.ts', 'importar-linhagens': 'packages/db/scripts/importar-linhagens.ts' },
  outdir: join(sai, 'dist'), outExtension: { '.js': '.mjs' },
  bundle: true, platform: 'node', format: 'esm', target: 'node22', charset: 'utf8', sourcemap: 'inline', sourcesContent: false,
  external: FORA, plugins: [lugarDeCadaUm],
  banner: { js: 'const __lugar = (p) => new URL(`../${p}`, import.meta.url).href;' },
});
mkdirSync(join(sai, 'packages/db/src/postgres'), { recursive: true });
cpSync(join(raiz, 'packages/db/src/postgres/trabalhador.mjs'), join(sai, 'packages/db/src/postgres/trabalhador.mjs'));
cpSync(join(raiz, 'scripts/iniciar.mjs'), join(sai, 'dist/iniciar.mjs'));

// ---------- arte ----------
cpSync(join(raiz, 'assets/icons'), join(sai, 'assets/icons'), { recursive: true });
cpSync(join(raiz, 'apps/bot/assets'), join(sai, 'apps/bot/assets'), { recursive: true });

// ---------- o que a Square lê ----------
const versoes = Object.assign({}, ...['apps/bot', 'apps/activity', 'packages/db'].map((p) => JSON.parse(readFileSync(join(raiz, p, 'package.json'), 'utf8')).dependencies));
const dependencies = Object.fromEntries(FORA.filter((d) => d !== 'vite').map((d) => {
  if (!versoes[d]) throw new Error(`Sem versão para ${d}`);
  return [d, versoes[d]];
}));
writeFileSync(join(sai, 'package.json'), `${JSON.stringify({ name: 'ego-project', private: true, type: 'module', main: 'dist/iniciar.mjs', dependencies }, null, 2)}\n`);
cpSync(join(raiz, 'squarecloud.app'), join(sai, 'squarecloud.app'));
console.log(`[montar] pronto em ${sai}`);
