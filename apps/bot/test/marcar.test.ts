import { openDb } from '@ego/db';
import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { CARGO_ESCOLA } from '../src/cargos';
import { setupEvents } from '../src/events';

function preparar() {
  const repo = openDb(':memory:');
  for (const id of ['cap', 'colega', 'outro']) repo.createCharacter({ discordId: id, name: id, position: 'linha', lineage: 'isagi' });
  const events = setupEvents(repo, { channels: { fetch: async () => null } } as never, {} as never);
  const abrir = () => {
    const r = repo.events.create({ channelId: null });
    if (!r.ok) throw new Error(r.error);
    return r.event.id;
  };
  const marcar = async (uid: string, o: { mensagem?: string; perms?: bigint; falha?: boolean } = {}) => {
    const send = vi.fn(async (_: any) => {
      if (o.falha) throw new Error('sem permissão');
      return {};
    });
    await events.onCommand({
      commandName: 'marcar',
      user: { id: uid },
      channelId: 'c',
      channel: { isThread: () => false, isSendable: () => true, send },
      memberPermissions: new PermissionsBitField(o.perms ?? PermissionFlagsBits.SendMessages),
      options: { getString: () => o.mensagem ?? null },
      reply: async () => {},
      deferReply: async () => {},
      editReply: async () => {},
    } as never);
    return send;
  };
  return { repo, abrir, marcar };
}

describe('/marcar', () => {
  it('o capitão marca só o cargo da própria escola; os outros não marcam', async () => {
    const { repo, abrir, marcar } = preparar();
    expect(await marcar('cap')).not.toHaveBeenCalled(); // sem evento
    const id = abrir();
    repo.events.join(id, 'cap', 'akudo');
    repo.events.join(id, 'colega', 'akudo');
    expect(await marcar('colega')).not.toHaveBeenCalled();
    expect(await marcar('outro')).not.toHaveBeenCalled();
    expect(await marcar('cap', { perms: 0n })).not.toHaveBeenCalled(); // canal em que ele não escreve
    const send = await marcar('cap', { mensagem: 'Treino agora @everyone' });
    expect(send).toHaveBeenCalledOnce();
    const msg = send.mock.calls[0][0];
    expect(msg.allowedMentions).toEqual({ roles: [CARGO_ESCOLA.akudo] });
    const corpo = JSON.stringify(msg.components);
    expect(corpo).toContain('Treino agora');
    expect(corpo).toContain(`<@&${CARGO_ESCOLA.akudo}>`);
    expect(await marcar('cap')).not.toHaveBeenCalled(); // espera entre marcações
  });

  it('envio que falhou não gasta a espera; vale na edição seguinte, para o capitão dela', async () => {
    const { repo, abrir, marcar } = preparar();
    const um = abrir();
    repo.events.join(um, 'cap', 'akudo');
    await marcar('cap', { falha: true });
    expect(await marcar('cap')).toHaveBeenCalledOnce();
    repo.events.cancel(um);
    const dois = abrir();
    repo.events.join(dois, 'outro', 'akudo');
    repo.events.join(dois, 'cap', 'akudo');
    expect(await marcar('cap')).not.toHaveBeenCalled();
    repo.events.close(dois);
    expect(await marcar('outro')).toHaveBeenCalledOnce();
  });
});
