import { openDb } from '@ego/db';
import { ChannelType, Events } from 'discord.js';
import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { FORUM_ACADEMIAS, setupAcademias, textos, tituloAcademia } from '../src/academias';
import { CARGO_ESCOLA } from '../src/cargos';

afterEach(() => vi.useRealTimers());

it('o elenco do tópico segue o cargo: entra, sai e não edita à toa', async () => {
  vi.useFakeTimers();
  const pessoa = (id: string, ...cargos: string[]) => ({ id, user: { bot: false }, roles: { cache: new Map(cargos.map((c) => [c, {}])) } });
  const membros = new Map([['100000000000000001', pessoa('100000000000000001', CARGO_ESCOLA.akudo)]]);
  const roles = { cache: { get: (r: string) => ({ members: new Map([...membros].filter(([, m]) => m.roles.cache.has(r))) }) } };
  const edits: { components: { toJSON(): unknown }[]; attachments?: unknown }[] = [];
  let atual: { toJSON(): unknown }[] = [];
  const topico = {
    parentId: FORUM_ACADEMIAS, ownerId: 'bot', name: tituloAcademia('akudo'), archived: true,
    setArchived: vi.fn(async (v: boolean) => void (topico.archived = v)),
    fetchStarterMessage: async () => ({ components: atual, edit: async (o: (typeof edits)[number]) => (edits.push(o), (atual = o.components)) }),
  };
  // a primeira busca é recusada (limite do Discord): o bot espera e tenta de novo
  const fetch = vi.fn().mockRejectedValueOnce(new Error('rate limited')).mockResolvedValue(membros);
  const vazio = { threads: new Map() };
  const forum = { id: FORUM_ACADEMIAS, type: ChannelType.GuildForum, guild: { roles, memberCount: 1, members: { cache: new Map(), fetch } }, threads: { fetchActive: async () => vazio, fetchArchived: async () => ({ threads: new Map([['t', topico]]) }) } };
  const client = Object.assign(new EventEmitter(), { user: { id: 'bot' }, channels: { fetch: async () => forum } });
  const repo = openDb(':memory:');
  repo.createCharacter({ discordId: '100000000000000001', name: 'Kenji Mori', lineage: 'isagi' });
  const passar = () => vi.advanceTimersByTimeAsync(11_000);
  const texto = () => textos(edits.at(-1)!.components.map((c) => c.toJSON()));

  await setupAcademias(repo, client as never).start();
  await passar();
  expect(edits).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(40_000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(topico.setArchived).toHaveBeenCalledWith(false, expect.anything());
  expect(texto()).toContain('<@100000000000000001> · Kenji Mori');
  expect(texto()).toContain(`<@&${CARGO_ESCOLA.akudo}>`);
  expect(edits[0]).not.toHaveProperty('attachments'); // as imagens publicadas ficam

  const antes = pessoa('100000000000000002'), depois = pessoa('100000000000000002', CARGO_ESCOLA.akudo);
  membros.set(depois.id, depois);
  client.emit(Events.GuildMemberUpdate, antes, depois);
  await passar();
  expect(texto()).toContain('2 membros');

  client.emit(Events.GuildMemberUpdate, pessoa('9'), pessoa('9', 'outro-cargo'));
  await passar();
  expect(edits).toHaveLength(2);

  membros.delete(depois.id);
  client.emit(Events.GuildMemberRemove, depois);
  await passar();
  expect(texto()).not.toContain('100000000000000002');
});
