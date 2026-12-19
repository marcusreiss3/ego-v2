import { openDb } from '@ego/db';
import { expect, it } from 'vitest';
import { CARGO_LUGAR, setupCargos } from '../src/cargos';
import { ESTACOES, VIAGEM_MS, setupMetro } from '../src/metro';

const UID = '100000000000000001';

function mundo() {
  const repo = openDb(':memory:');
  const roles = new Set<string>([CARGO_LUGAR.tokyo]);
  const avisos: string[] = [];
  const apagados: string[] = [];
  const edicoes: string[] = [];
  const estado = { falha: false };
  const member = {
    id: UID,
    guild: null as unknown,
    roles: {
      cache: roles,
      add: async (r: string) => {
        if (estado.falha) throw new Error('Discord fora do ar');
        roles.add(r);
      },
      remove: async (r: string) => void roles.delete(r),
    },
  };
  const guild = { id: 'g', roles: { cache: { has: () => true } }, members: { fetch: async () => member } };
  member.guild = guild;
  const client = {
    channels: { fetch: async (id: string) => ({ id, guild, isSendable: () => true, isTextBased: () => true, messages: { edit: async (_: string, x: unknown) => void edicoes.push(JSON.stringify(x)), delete: async (m: string) => void apagados.push(m) }, send: async () => (avisos.push(id), { id: 'aviso', delete: async () => {} }) }) },
  } as never;
  const novo = () => setupMetro(repo, client, setupCargos(repo, client, 'fichas'));
  const clique = (channelId: string) => {
    const respostas: string[] = [];
    const nop = async (x?: unknown) => void respostas.push(JSON.stringify(x));
    return { i: { channelId, user: { id: UID }, member: { roles: [...roles] }, reply: nop, editReply: nop, deferReply: async () => {} } as never, respostas };
  };
  return { roles, avisos, apagados, edicoes, estado, novo, clique };
}

it('embarca, viaja 5 minutos e chega mesmo com o bot reiniciado no meio', async () => {
  const { roles, avisos, apagados, novo, clique } = mundo();
  const metro = novo();
  await metro.onButton(clique(ESTACOES.tokyo.canal).i);
  expect([...roles]).toEqual([CARGO_LUGAR.caminhoKyoto]);
  expect(avisos).toEqual([ESTACOES.kyoto.trem]);

  const depois = novo();
  await depois.desembarcar(Date.now() + VIAGEM_MS - 10_000);
  expect([...roles]).toEqual([CARGO_LUGAR.caminhoKyoto]);
  await depois.desembarcar(Date.now() + VIAGEM_MS);
  expect([...roles]).toEqual([CARGO_LUGAR.kyoto]);
  expect(apagados).toEqual(['aviso']);

  // e a volta
  await depois.onButton(clique(ESTACOES.kyoto.canal).i);
  expect([...roles]).toEqual([CARGO_LUGAR.caminhoTokyo]);
});

it('no canal do trem, o trem anda conforme o tempo passa', async () => {
  const { edicoes, novo, clique } = mundo();
  const metro = novo();
  const inicio = Date.now();
  await metro.onButton(clique(ESTACOES.tokyo.canal).i);
  await metro.andar(inicio + VIAGEM_MS / 2 + 5_000);
  await metro.andar(inicio + VIAGEM_MS / 2 + 10_000);
  expect(edicoes).toHaveLength(1);
  expect(edicoes[0]).toContain('**Tokyo** ▰▰▰▰▰🚄▱▱▱▱▱ **Kyoto**');
  await metro.andar(inicio + VIAGEM_MS * 2);
  expect(edicoes[1]).toContain('▰▰▰▰▰▰▰▰▰🚄▱ **Kyoto**');
});

it('/metro e o embarque só valem no canal da estação da cidade em que a pessoa está', async () => {
  const { roles, novo, clique } = mundo();
  const metro = novo();
  const fora = clique('123');
  await metro.onCommand(fora.i);
  expect(fora.respostas[0]).toContain('só funciona nos canais de metrô');
  await metro.onButton(clique('123').i);
  await metro.onButton(clique(ESTACOES.kyoto.canal).i);
  expect([...roles]).toEqual([CARGO_LUGAR.tokyo]);
});

it('falha do Discord: o embarque é desfeito e o desembarque tenta de novo', async () => {
  const { roles, estado, novo, clique } = mundo();
  const metro = novo();
  estado.falha = true;
  await metro.onButton(clique(ESTACOES.tokyo.canal).i);
  expect([...roles]).toEqual([CARGO_LUGAR.tokyo]);

  estado.falha = false;
  await metro.onButton(clique(ESTACOES.tokyo.canal).i);
  estado.falha = true;
  await metro.desembarcar(Date.now() + VIAGEM_MS);
  expect([...roles]).toEqual([CARGO_LUGAR.caminhoKyoto]);
  estado.falha = false;
  await metro.desembarcar(Date.now() + VIAGEM_MS);
  expect([...roles]).toEqual([CARGO_LUGAR.kyoto]);
});

it('quem a staff tirou da viagem não é levado para o destino', async () => {
  const { roles, novo, clique } = mundo();
  const metro = novo();
  await metro.onButton(clique(ESTACOES.tokyo.canal).i);
  roles.clear();
  roles.add(CARGO_LUGAR.complexo);
  await metro.desembarcar(Date.now() + VIAGEM_MS);
  expect([...roles]).toEqual([CARGO_LUGAR.complexo]);
});
