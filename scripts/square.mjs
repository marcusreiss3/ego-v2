// Hospedagem na Square Cloud pela API (docs/hospedagem.md). Quem envia no dia a dia é o GitHub: cada push na main roda isto
// (.github/workflows/square.yml). No PC, lê o .env.producao (fora do git); no GitHub, o segredo SQUARECLOUD_API_KEY.
//
// Envia a pasta montada por scripts/montar.mjs (output/square). Veio do Poke Project.
//
//   corepack pnpm square                 envia o que mudou desde o último envio e reinicia o bot
//   corepack pnpm square -- --dry        só mostra o que enviaria
//   corepack pnpm square -- --tudo       reenvia tudo, até o que não mudou
//   corepack pnpm square -- --criar      cria o banco e o app (uma vez só) e grava os ids no .env.producao
//   corepack pnpm square -- --env        manda as variáveis do .env.producao para o app (reinicie depois)
//   corepack pnpm square -- --estado     situação do app e do banco · --log: o log · --reiniciar · --parar · --ligar
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseEnv } from 'node:util';
import { crc32, deflateRawSync } from 'node:zlib';

const ENV = '.env.producao';
const PASTA = 'output/square';
const ENVIADO = '/.enviado.json'; // na hospedagem: caminho -> sha1 do que está lá (vale para o PC e para o GitHub)
const MAX_ZIP = 90 * 1024 * 1024; // a Square aceita 100 MB por envio
const tem = (op) => process.argv.includes(`--${op}`);
const env = existsSync(ENV) ? parseEnv(readFileSync(ENV, 'utf8')) : {};
for (const k of ['SQUARECLOUD_API_KEY', 'SQUARE_APP_ID']) env[k] ||= process.env[k];
const KEY = env.SQUARECLOUD_API_KEY;
if (!KEY) throw new Error(`Falta SQUARECLOUD_API_KEY (no ${ENV} ou, no GitHub, em Settings > Secrets and variables > Actions).`);
const APP = env.SQUARE_APP_ID;
/** Só do PC: não vão para o app. */
const SO_DAQUI = new Set(['SQUARECLOUD_API_KEY', 'SQUARE_APP_ID', 'SQUARE_DB_ID', 'SQUARE_DB_SENHA']);
const dormir = (ms) => new Promise((s) => setTimeout(s, ms));
const guardar = (k, v) => { appendFileSync(ENV, `${k}=${v}\n`); env[k] = v; };

async function api(method, caminho, { json, form } = {}) {
  // criar banco ou app não se repete sozinho (nasceriam dois); o resto pode ser refeito sem problema
  const repete = !(method === 'POST' && ['/databases', '/apps'].includes(caminho));
  for (let tentativa = 1; ; tentativa += 1) {
    const ultima = tentativa >= 5;
    let r;
    try {
      r = await fetch(`https://api.squarecloud.app/v2${caminho}`, {
        method, headers: { Authorization: KEY, ...(json ? { 'content-type': 'application/json' } : {}) }, body: form ?? (json ? JSON.stringify(json) : undefined),
      });
    } catch (e) {
      if (!repete || ultima) throw new Error(`${method} ${caminho}: ${e.cause?.code ?? e.message}`);
    }
    if (r) {
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.status !== 'error') return d.response;
      if (ultima || !(r.status === 429 || (repete && r.status >= 502))) throw new Error(`${method} ${caminho}: ${r.status} ${d.code ?? ''} ${d.message ?? ''}`);
    }
    await dormir(8000 * tentativa);
  }
}

// ───────────── o que vai para a hospedagem ─────────────

/** Tudo que o montar.mjs deixou na pasta. */
const lista = () => readdirSync(PASTA, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(PASTA, join(e.parentPath, e.name)).replace(/\\/g, '/'));

/** Divide em zips de até MAX_ZIP (as imagens não comprimem: vale o tamanho do arquivo). */
function partes(arquivos) {
  const r = [[]];
  let soma = 0;
  for (const f of arquivos) {
    const t = statSync(join(PASTA, f)).size + 300;
    if (soma + t > MAX_ZIP && r.at(-1).length) { r.push([]); soma = 0; }
    r.at(-1).push(f); soma += t;
  }
  return r;
}
/**
 * O arquivo como vai para a hospedagem: texto sem o \r do Windows. Com ele, o START do squarecloud.app vira "src/index.js\r" e o bot não abre.
 * Também faz o mesmo arquivo dar o mesmo hash no PC e no GitHub.
 */
const BINARIO = /\.(png|gif|webp|jpe?g|ttf|mp[34])$/;
const conteudo = (f) => (BINARIO.test(f) ? readFileSync(join(PASTA, f)) : Buffer.from(readFileSync(join(PASTA, f), 'latin1').replace(/\r\n/g, '\n'), 'latin1'));

/** Zip montado na memória (igual no PC e no GitHub, sem arquivo temporário), com as pastas e as permissões de Linux. */
function zipar(arquivos) {
  const pastas = new Set(arquivos.flatMap((f) => f.split('/').slice(0, -1).map((_, k, p) => `${p.slice(0, k + 1).join('/')}/`)));
  const corpo = [];
  const indice = [];
  let pos = 0;
  for (const nome of [...[...pastas].sort(), ...arquivos]) {
    const pasta = nome.endsWith('/');
    const dados = pasta ? Buffer.alloc(0) : conteudo(nome);
    const imagem = /\.(png|gif|webp|jpe?g|mp[34])$/.test(nome); // já comprimida
    const z = pasta || imagem ? dados : deflateRawSync(dados);
    const n = Buffer.from(nome);
    const comum = Buffer.alloc(26);
    comum.writeUInt16LE(20, 0); comum.writeUInt16LE(0x800, 2); comum.writeUInt16LE(z === dados ? 0 : 8, 4);
    comum.writeUInt16LE(0x21, 8); // 01/01/1980
    comum.writeUInt32LE(crc32(dados), 10); comum.writeUInt32LE(z.length, 14); comum.writeUInt32LE(dados.length, 18); comum.writeUInt16LE(n.length, 22);
    corpo.push(Buffer.from('PK\x03\x04', 'latin1'), comum, n, z);
    const fim = Buffer.alloc(14);
    fim.writeUInt32LE((((pasta ? 0o40755 : 0o100644) << 16) >>> 0) + (pasta ? 0x10 : 0), 6); fim.writeUInt32LE(pos, 10);
    indice.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 3]), comum, fim.subarray(0, 14), n); // 3 = feito em Unix: vale a permissão
    pos += 30 + n.length + z.length;
  }
  const tam = indice.reduce((x, b) => x + b.length, 0);
  const total = pastas.size + arquivos.length;
  const cauda = Buffer.alloc(22);
  cauda.write('PK\x05\x06', 0, 'latin1'); cauda.writeUInt16LE(total, 8); cauda.writeUInt16LE(total, 10); cauda.writeUInt32LE(tam, 12); cauda.writeUInt32LE(pos, 16);
  const form = new FormData();
  form.append('file', new Blob([...corpo, ...indice, cauda], { type: 'application/zip' }), 'ego-project.zip');
  return form;
}

const hashDe = (f) => createHash('sha1').update(conteudo(f)).digest('hex');
const gravarEnviado = (id, m) => api('PUT', `/apps/${id}/files`, { json: { path: ENVIADO, content: { type: 'Buffer', data: [...Buffer.from(JSON.stringify(m))] } } });
async function lerEnviado() {
  // só "não existe" quer dizer tudo de novo; outro erro para o envio
  const r = await api('GET', `/apps/${APP}/files/content?path=${encodeURIComponent(ENVIADO)}`).catch((e) => { if (/ 404 |NOT_FOUND/.test(e.message)) return null; throw e; });
  return r?.data ? JSON.parse(Buffer.from(r.data).toString('utf8')) : {};
}
const montar = () => execFileSync(process.execPath, ['scripts/montar.mjs'], { stdio: 'inherit' });

async function criarBanco() {
  if (env.SQUARE_DB_ID) return console.log('[square] banco já existe:', env.SQUARE_DB_ID);
  const d = await api('POST', '/databases', { json: { name: 'ego-project', memory: 1024, type: 'postgres', version: '18' } });
  // a senha só aparece agora: grava antes de qualquer outra coisa
  appendFileSync(ENV, `SQUARE_DB_ID=${d.id}\nSQUARE_DB_SENHA=${d.password}\n`);
  env.SQUARE_DB_ID = d.id;
  const url = new URL(d.connection_url);
  if (!url.password || url.password !== encodeURIComponent(d.password)) url.password = d.password;
  if (!url.username) url.username = 'squarecloud';
  if (url.pathname.length < 2) url.pathname = '/squarecloud';
  url.search = '';
  guardar('EGO_PG_URL', url.toString());
  let cert = d.certificate;
  for (let k = 0; !cert && k < 12; k += 1) { await dormir(5000); cert = await api('GET', `/databases/${d.id}/credentials/certificate`).then((r) => r.certificate, () => null); }
  if (!cert) throw new Error('Banco criado, mas sem o certificado: pegue no painel e ponha em PG_SSL_*_B64.');
  guardarCertificado(cert);
  return console.log(`[square] banco criado: ${d.id} (${d.memory} MB, ${url.host})`);
}
/** O PEM traz a chave e o certificado juntos; a conexão pede separados, e o certificado é também a autoridade. */
function guardarCertificado(b64) {
  const pem = Buffer.from(b64, 'base64').toString('utf8');
  const certs = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  const chave = pem.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/)?.[0];
  if (!certs.length || !chave) throw new Error('Certificado em formato inesperado.');
  const g = (k, v) => guardar(k, Buffer.from(`${v}\n`).toString('base64'));
  g('PG_SSL_CA_B64', certs.at(-1)); g('PG_SSL_CERT_B64', certs[0]); g('PG_SSL_KEY_B64', chave);
}

/** O app nasce com o 1º zip (que leva o código e o squarecloud.app); o resto vai por commit. */
async function criarApp() {
  if (APP) return console.log('[square] app já existe:', APP);
  montar();
  const pesado = (f) => /^(assets|apps)\//.test(f);
  const todos = lista().sort((a, b) => pesado(a) - pesado(b));
  const ps = partes(todos);
  const d = await api('POST', '/apps', { form: zipar(ps[0]) });
  guardar('SQUARE_APP_ID', d.id);
  console.log(`[square] app criado: ${d.id} (${d.domain ?? 'sem endereço'}, ${d.ram} MB)`);
  const mapa = Object.fromEntries(ps[0].map((f) => [f, hashDe(f)]));
  for (const [n, p] of ps.slice(1).entries()) {
    await dormir(6000);
    await api('POST', `/apps/${d.id}/commit`, { form: zipar(p) });
    for (const f of p) mapa[f] = hashDe(f);
    console.log(`[square] parte ${n + 2}/${ps.length} enviada (${p.length} arquivos)`);
  }
  await gravarEnviado(d.id, mapa);
}

async function mandarEnv() {
  const envs = Object.fromEntries(Object.entries(env).filter(([k, v]) => v && !SO_DAQUI.has(k)));
  for (const [k, v] of Object.entries(envs)) if (v.length > 4096) throw new Error(`${k} passa de 4096 letras.`);
  await api('POST', `/apps/${env.SQUARE_APP_ID}/envs`, { json: { envs } });
  console.log('[square] variáveis enviadas:', Object.keys(envs).join(', '));
}

async function enviar() {
  if (!APP) throw new Error('Ainda não há app: corepack pnpm square -- --criar');
  montar();
  const antes = tem('tudo') ? {} : await lerEnviado();
  const agora = Object.fromEntries(lista().map((f) => [f, hashDe(f)]));
  const mudou = Object.keys(agora).filter((f) => agora[f] !== antes[f]);
  const sumiu = Object.keys(antes).filter((f) => !(f in agora));
  console.log(`[square] ${mudou.length} arquivo(s) a enviar, ${sumiu.length} a apagar.`);
  if (tem('dry')) return console.log([...mudou, ...sumiu.map((f) => `- ${f}`)].join('\n'));
  if (!mudou.length && !sumiu.length) return undefined;
  for (const [n, p] of partes(mudou).entries()) {
    if (!p.length) continue;
    if (n) await dormir(6000);
    await api('POST', `/apps/${APP}/commit`, { form: zipar(p) });
    for (const f of p) antes[f] = agora[f];
  }
  for (const f of sumiu) {
    await api('DELETE', `/apps/${APP}/files`, { json: { path: `/${f}` } }).catch((e) => console.warn('[square]', e.message));
    delete antes[f];
  }
  await gravarEnviado(APP, antes);
  await api('POST', `/apps/${APP}/restart`);
  return console.log('[square] enviado e reiniciado.');
}

async function estado() {
  for (const [nome, id, tipo] of [['app', env.SQUARE_APP_ID, 'apps'], ['banco', env.SQUARE_DB_ID, 'databases']]) {
    if (!id) { console.log(`${nome}: não existe`); continue; }
    console.log(nome, id, JSON.stringify(await api('GET', `/${tipo}/${id}/status`).catch((e) => e.message)));
  }
}

if (tem('criar-banco')) await criarBanco();
else if (tem('criar')) { await criarBanco(); await criarApp(); } else if (tem('env')) await mandarEnv();
else if (tem('estado')) await estado();
else if (tem('log')) console.log((await api('GET', `/apps/${APP}/logs`)).logs);
else if (tem('reiniciar')) await api('POST', `/apps/${APP}/restart`);
else if (tem('parar')) await api('POST', `/apps/${APP}/stop`);
else if (tem('ligar')) await api('POST', `/apps/${APP}/start`);
else await enviar();
