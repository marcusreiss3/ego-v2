import { openDb } from '@ego/db';
import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { setupEvents } from '../src/events';

const [ADM, SAI, ENTRA, OUTRO] = ['100000000000000001', '100000000000000002', '100000000000000003', '100000000000000004'];

function preparar() {
  const repo = openDb(':memory:');
  for (const id of [SAI, ENTRA, OUTRO]) repo.createCharacter({ discordId: id, name: id, position: 'linha', lineage: 'isagi' });
  const escola = vi.fn(async () => {});
  const events = setupEvents(repo, { channels: { fetch: async () => null } } as never, { escola } as never);
  const r = repo.events.create({ channelId: null });
  if (!r.ok) throw new Error(r.error);
  const id = r.event.id;
  repo.events.join(id, SAI, 'akudo');
  repo.events.join(id, OUTRO, 'akudo');
  const memberPermissions = new PermissionsBitField(PermissionFlagsBits.Administrator);
  /** Roda o comando e devolve o botão de confirmar (null = recusado). */
  const pedir = async (entra: string | null, perms = memberPermissions) => {
    const reply = vi.fn(async (_: any) => {});
    const quem: Record<string, string | null> = { sai: SAI, entra };
    await events.onCommand({ commandName: 'eventoadm', user: { id: ADM }, memberPermissions: perms, reply, options: { getSubcommand: () => 'jogador', getUser: (n: string) => (quem[n] ? { id: quem[n] } : null) } } as never);
    return /eva\|[^"]*jogador1[^"]*/.exec(JSON.stringify(reply.mock.calls[0][0].components))?.[0] ?? null;
  };
  const confirmar = (customId: string) => events.onComponent({ customId, user: { id: ADM }, memberPermissions, message: { flags: { has: () => true } }, update: async () => {}, reply: async () => {} } as never);
  return { repo, id, pedir, confirmar, escola };
}

describe('/eventoadm jogador', () => {
  it('só com o evento em andamento, só a staff, e nada muda antes de confirmar', async () => {
    const { repo, id, pedir, confirmar, escola } = preparar();
    expect(await pedir(null)).toBeNull(); // inscrições abertas
    repo.events.close(id);
    expect(await pedir(null, new PermissionsBitField(0n))).toBeNull();
    const botao = (await pedir(null))!;
    expect(botao.length).toBeLessThanOrEqual(100);
    expect(repo.events.entryOf(id, SAI)?.team).toBe('akudo');
    await confirmar(botao);
    expect(repo.events.entryOf(id, SAI)).toBeNull();
    expect(repo.events.teams(id).find((t) => t.team.id === 'akudo')!.captain?.discordId).toBe(OUTRO);
    expect(escola.mock.calls).toEqual([[SAI, null]]);
  });

  it('com substituto, ele fica com a vaga e o cargo da escola', async () => {
    const { repo, id, pedir, confirmar, escola } = preparar();
    repo.events.close(id);
    const lugar = Object.entries(repo.events.lineupOf(id, 'akudo')).find(([, v]) => v === SAI)![0];
    const botao = (await pedir(ENTRA))!;
    expect(botao.length).toBeLessThanOrEqual(100);
    await confirmar(botao);
    expect(repo.events.lineupOf(id, 'akudo')[lugar as '1']).toBe(ENTRA);
    expect(escola.mock.calls).toEqual([[SAI, null], [ENTRA, 'akudo']]);
  });

  it('escola em campo: recusa o pedido e também a confirmação feita antes do apito', async () => {
    const { repo, id, pedir, confirmar } = preparar();
    repo.events.close(id);
    const botao = (await pedir(null))!;
    const jogos = repo.events.matches(id);
    vi.spyOn(repo.events, 'matches').mockReturnValue(jogos.map((m) => (m.home === 'akudo' || m.away === 'akudo' ? { ...m, status: 'jogando' as const } : m)));
    expect(await pedir(null)).toBeNull();
    await confirmar(botao);
    expect(repo.events.entryOf(id, SAI)?.team).toBe('akudo');
  });
});
