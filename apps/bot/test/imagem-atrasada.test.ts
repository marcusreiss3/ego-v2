import { createRequire } from 'node:module';
import { ContainerBuilder } from 'discord.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openDb } from '@ego/db';
import { criarFila, criarMemoria } from '../src/fila';
import { comArte, responder, text } from '../src/ui';

// a conversão que o discord.js faz nas mensagens recebidas (não é exportada)
const { createComponent } = createRequire(createRequire(import.meta.url).resolve('discord.js'))('./util/Components.js');

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('fila respeita o limite e a ordem, mesmo com erro no meio', async () => {
  const fila = criarFila(2);
  let agora = 0, pico = 0;
  const ordem: number[] = [];
  const r = await Promise.allSettled([0, 1, 2, 3, 4].map((n) => fila(async () => {
    ordem.push(n);
    pico = Math.max(pico, ++agora);
    await espera(5);
    agora--;
    if (n === 1) throw new Error('x');
  })));
  expect(pico).toBe(2);
  expect(ordem).toEqual([0, 1, 2, 3, 4]);
  expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled', 'fulfilled']);
});

it('memória divide o trabalho, vence, descarta o mais antigo e não guarda erro', async () => {
  vi.useFakeTimers();
  const mem = criarMemoria<number>(2, 1000);
  const fazer = vi.fn(async () => 1);
  await Promise.all([mem('a', fazer), mem('a', fazer)]);
  expect(fazer).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1001);
  await mem('a', fazer);
  expect(fazer).toHaveBeenCalledTimes(2);
  await mem('b', fazer);
  await mem('a', fazer);
  await mem('c', fazer); // tira o b
  await mem('a', fazer);
  expect(fazer).toHaveBeenCalledTimes(4);
  await mem('b', fazer);
  expect(fazer).toHaveBeenCalledTimes(5);
  await expect(mem('e', async () => { throw new Error('x'); })).rejects.toThrow();
  expect(await mem('e', async () => 7)).toBe(7);
});

/** Interação de mentira: guarda a mensagem como o Discord devolveria. */
function interacao() {
  const edicoes: { files: unknown[] }[] = [];
  let atual: unknown;
  const msg = (c: ContainerBuilder[]) => ({ components: c.map((x) => createComponent(x.toJSON())) });
  return {
    edicoes,
    outraTela: () => (atual = msg([new ContainerBuilder().addTextDisplayComponents(text('outra tela'))])),
    i: {
      editReply: async (o: { components: ContainerBuilder[]; files: unknown[] }) => (edicoes.push(o), (atual = msg(o.components))),
      fetchReply: async () => atual,
    } as never,
  };
}

async function atrasada() {
  vi.useFakeTimers();
  let pronto!: (b: Buffer) => void;
  const cena = comArte('x', 'alt', () => new Promise<Buffer>((ok) => (pronto = ok)), (art) => (art ? [art] : [text('em texto')]));
  await vi.advanceTimersByTimeAsync(9000);
  return { cena: await cena, terminar: () => (pronto(Buffer.from('img')), vi.advanceTimersByTimeAsync(1)) };
}

it('imagem atrasada entra no lugar do texto', async () => {
  const { cena, terminar } = await atrasada();
  const m = interacao();
  await responder(m.i, 0, cena);
  expect(m.edicoes.map((e) => e.files.length)).toEqual([0]);
  await terminar();
  expect(m.edicoes.map((e) => e.files.length)).toEqual([0, 1]);
});

it('imagem atrasada não atropela a tela que o jogador abriu depois', async () => {
  const { cena, terminar } = await atrasada();
  const m = interacao();
  await responder(m.i, 0, cena);
  m.outraTela();
  await terminar();
  expect(m.edicoes).toHaveLength(1);
});

it('ranking igual reaproveita a imagem; mudou, desenha de novo', async () => {
  const { rankingScene } = await import('../src/cenas');
  const repo = openDb(':memory:');
  repo.createCharacter({ discordId: '100000000000000001', name: 'Teste', lineage: 'isagi' });
  const img = async (quem: string) => (await rankingScene(repo, 'nivel', quem)).files[0].attachment;
  const a = await img('1');
  expect(await img('2')).toBe(a);
  expect(await img('100000000000000001')).not.toBe(a);
  repo.createCharacter({ discordId: '100000000000000002', name: 'Outro', lineage: 'isagi' });
  expect(await img('1')).not.toBe(a);
}, 60_000);
