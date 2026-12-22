import { openDb } from '@ego/db';
import { PermissionsBitField } from 'discord.js';
import { afterEach, expect, it, vi } from 'vitest';
import { FICHA_CFG } from '../src/ficha';
import { setupPersonagem } from '../src/personagem';
import { STAFF_ROLE } from '../src/staff';

const UID = '100000000000000001';
afterEach(() => vi.unstubAllGlobals());

function mundo() {
  const repo = openDb(':memory:');
  const d = repo.fichas.createDraft(UID);
  Object.assign(d, { name: 'Kenji Mori', age: 15, sex: 'masculino', lineage: 'isagi', trait: 'artilheiro', appearance: { character: 'Itoshi Rin', work: 'Blue Lock' }, appearanceConfirmed: true, step: 'revisao', reviewing: true });
  repo.fichas.saveDraft(d);
  repo.fichas.setDraftImage(UID, { data: new Uint8Array([1]), name: 'aparencia.png' });
  const s = repo.fichas.submit(UID);
  if (s.ok) repo.fichas.approve(s.ficha.id, 'staff');
  const log: string[] = [];
  const client = {
    channels: { fetch: async (id: string) => ({ id, isSendable: () => true, isTextBased: () => true, messages: { edit: async () => log.push('editou análise') }, send: async () => (log.push(id), { id: 'm1' }) }) },
    users: { fetch: async () => ({ send: async () => log.push('dm') }) },
  } as never;
  const i = (customId: string, id: string, papeis: string[] = [], campos: Record<string, string> = {}, img?: object) =>
    ({
      customId, user: { id }, member: { roles: papeis }, memberPermissions: new PermissionsBitField(0n),
      reply: async () => log.push('resposta'), followUp: async () => log.push('aviso'), editReply: async () => {}, update: async () => log.push('painel'), deferUpdate: async () => {}, showModal: async () => log.push('modal'),
      fields: { getTextInputValue: (k: string) => campos[k], getUploadedFiles: () => ({ first: () => img }) },
    }) as never;
  return { repo, log, i, p: setupPersonagem(repo, client) };
}

it('nome e aparência: pedido vai para a staff e só muda quando ela aprova', async () => {
  const { repo, log, i, p } = mundo();
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array([7, 7])));
  await p.onButton(i(`ps|${UID}|ambos`, '2'));
  await p.onButton(i(`ps|${UID}|ambos`, UID));
  expect(log.splice(0)).toEqual(['resposta', 'modal']);

  await p.onModal(i(`psm|${UID}|ambos`, UID, [], { name: 'Ryo Tanaka', char: 'Kaiser', work: 'Blue Lock' }, { contentType: 'image/png', size: 2, url: 'https://x/y.png' }));
  expect(log.splice(0)).toEqual([FICHA_CFG.review]);
  const s = repo.fichas.lastSwap(UID)!;
  expect(s.reviewMessage).toBe('m1');

  await p.onReviewButton(i(`pr|${s.id}|aprovar`, UID));
  expect(repo.getCharacter(UID)!.name).toBe('Kenji Mori');
  expect(log.splice(0)).toEqual(['resposta']);

  await p.onReviewButton(i(`pr|${s.id}|aprovar`, '3', [STAFF_ROLE]));
  expect(repo.getCharacter(UID)).toMatchObject({ name: 'Ryo Tanaka', profile: { appearance: { character: 'Kaiser' } } });
  expect([...repo.fichas.image(repo.fichas.approvedOf(UID)!.id)!.data]).toEqual([7, 7]);
  expect(log.splice(0)).toEqual(['dm']);

  // painel antigo, dentro dos 14 dias: atualiza em vez de abrir o formulário
  await p.onButton(i(`ps|${UID}|nome`, UID));
  expect(log).toEqual(['painel']);
});

it('recusa avisa com motivo, e cancelar fecha a mensagem da staff', async () => {
  const { repo, log, i, p } = mundo();
  await p.onModal(i(`psm|${UID}|nome`, UID, [], { name: 'Ryo Tanaka' }));
  const a = repo.fichas.lastSwap(UID)!;
  await p.onReviewModal(i(`prm|${a.id}`, '3', [STAFF_ROLE], { reason: 'nome repetido' }));
  expect(repo.fichas.getSwap(a.id)).toMatchObject({ status: 'recusada', reason: 'nome repetido' });
  await p.onModal(i(`psm|${UID}|nome`, UID, [], { name: 'Ken Sato' }));
  const b = repo.fichas.lastSwap(UID)!;
  await p.onButton(i(`ps|${UID}|cancelar|${b.id}`, UID));
  expect(repo.fichas.getSwap(b.id)!.status).toBe('cancelada');
  expect(log).toEqual([FICHA_CFG.review, 'dm', FICHA_CFG.review, 'editou análise']);
  expect(repo.getCharacter(UID)!.name).toBe('Kenji Mori');
});
