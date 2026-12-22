import { openDb } from '@ego/db';
import { PermissionsBitField } from 'discord.js';
import { expect, it, vi } from 'vitest';
import { CARGOS, CARGO_ESCOLA, CARGO_LUGAR, CARGO_PAIS, SEM_CLUBE, setupCargos } from '../src/cargos';
import { FICHA_CFG, setupFicha } from '../src/ficha';
import { STAFF_ROLE } from '../src/staff';

vi.hoisted(() => {
  process.env.FICHA_CHANNEL = '1576076741531934807';
  delete process.env.FICHA_REVIEW_CHANNEL;
  delete process.env.FICHA_DONE_CHANNEL;
});

const UID = '100000000000000001';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function mundo() {
  const repo = openDb(':memory:');
  const roles = new Set<string>([CARGOS.semRegistro]);
  const enviados: string[] = [];
  const member = { id: UID, guild: null as unknown, roles: { cache: roles, add: async (r: string) => void roles.add(r), remove: async (r: string) => void roles.delete(r) } };
  const guild = { id: 'g', roles: { cache: { has: () => true } }, members: { fetch: async (o?: unknown) => (o ? member : new Map([[UID, member]])) } };
  member.guild = guild;
  const client = {
    channels: { fetch: async (id: string) => ({ id, guild, isSendable: () => true, isTextBased: () => true, messages: { delete: async () => {} }, send: async () => (enviados.push(id), { id: 'm1' }) }) },
    users: { fetch: async () => ({ send: async () => enviados.push('dm') }) },
  } as never;
  const cargos = setupCargos(repo, client, FICHA_CFG.channel);
  const ficha = setupFicha(repo, client, cargos);
  const botao = (customId: string, id: string, papeis: string[]) => {
    const respostas: unknown[] = [];
    const nop = async (x?: unknown) => void respostas.push(x);
    return { customId, user: { id }, member: { roles: papeis }, memberPermissions: new PermissionsBitField(0n), reply: nop, followUp: nop, editReply: nop, deferUpdate: nop, respostas } as never;
  };
  return { repo, roles, enviados, cargos, ficha, botao };
}

it('ficha enviada cai no canal da staff; aprovada sai no público, com Registrado e os cargos iniciais', async () => {
  const { repo, roles, enviados, cargos, ficha, botao } = mundo();
  const d = repo.fichas.createDraft(UID);
  Object.assign(d, { name: 'Kenji Mori', age: 15, sex: 'masculino', lineage: 'isagi', trait: 'artilheiro', appearance: { character: 'Itoshi Rin', work: 'Blue Lock' }, appearanceConfirmed: true, step: 'revisao', reviewing: true });
  repo.fichas.saveDraft(d);
  repo.fichas.setDraftImage(UID, { data: new Uint8Array(PNG), name: 'aparencia.png' });

  await ficha.onComponent(botao(`fc|${UID}|enviar`, UID, []));
  expect(enviados).toEqual([FICHA_CFG.review]);
  const f = repo.fichas.pendingOf(UID)!;

  // jogador comum não aprova
  await ficha.onReviewButton(botao(`fr|${f.id}|aprovar`, '2', []));
  expect(repo.fichas.get(f.id)!.status).toBe('pendente');

  await ficha.onReviewButton(botao(`fr|${f.id}|aprovar`, '3', [STAFF_ROLE]));
  expect(repo.fichas.get(f.id)!.status).toBe('aprovada');
  expect(enviados).toEqual([FICHA_CFG.review, FICHA_CFG.done, 'dm']);
  expect([...roles]).toEqual([CARGOS.registrado, CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones]);

  // entrar, trocar e sair sem esperar: vale a última
  void cargos.escola(UID, 'akudo');
  await cargos.escola(UID, 'kanau');
  expect([...roles]).toEqual([CARGOS.registrado, CARGO_LUGAR.tokyo, CARGO_PAIS.japones, CARGO_ESCOLA.kanau]);
  await cargos.escola(UID, null);
  const semEscola = [CARGOS.registrado, CARGO_LUGAR.tokyo, CARGO_PAIS.japones, SEM_CLUBE];
  expect([...roles]).toEqual(semEscola);

  // academia dada e tirada à mão pela staff
  const foto = () => ({ id: UID, guild: { id: 'g' }, roles: { cache: new Set(roles) } }) as never;
  let antes = foto();
  roles.add(CARGO_ESCOLA.akudo);
  await cargos.mudou(antes, foto());
  expect(roles.has(SEM_CLUBE)).toBe(false);
  await cargos.conferir();
  expect(roles.has(SEM_CLUBE)).toBe(false);
  antes = foto();
  roles.delete(CARGO_ESCOLA.akudo);
  await cargos.mudou(antes, foto());
  expect([...roles]).toEqual(semEscola);

  // conferência do início repõe o que faltou
  roles.clear();
  await cargos.conferir();
  expect([...roles]).toEqual([CARGOS.registrado, CARGO_LUGAR.tokyo, SEM_CLUBE, CARGO_PAIS.japones]);

  await ficha.reset(UID);
  expect([...roles]).toEqual([CARGOS.semRegistro]);
}, 60_000);

it('giro inicial: lag e clique repetido não gastam giro a mais', async () => {
  const { repo, ficha, botao } = mundo();
  const d = repo.fichas.createDraft(UID);
  d.step = 'linhagem';
  repo.fichas.saveDraft(d);
  const id = (usados: number) => `fc|${UID}|girar|linha|${usados}`;
  const clique = (usados: number) => ficha.onComponent(botao(id(usados), UID, []));

  // o Discord recusou o clique (passou de 3 s): nada é gasto
  const falho = { ...(botao(id(0), UID, []) as object), deferUpdate: async () => { throw new Error('Unknown interaction'); } } as never;
  await expect(ficha.onComponent(falho)).rejects.toThrow('Unknown interaction');
  expect(repo.fichas.rollsLeft(UID)).toBe(3);

  // dois cliques juntos, e outro atrasado do mesmo painel: um giro só
  await Promise.all([clique(0), clique(0)]);
  expect(repo.fichas.rollsLeft(UID)).toBe(2);
  await clique(0);
  expect(repo.fichas.rollsLeft(UID)).toBe(2);

  // o painel novo gira normalmente
  await clique(1);
  expect(repo.fichas.rollsLeft(UID)).toBe(1);
}, 60_000);
