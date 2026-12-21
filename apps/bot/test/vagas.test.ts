import { expect, it, vi } from 'vitest';
import { STAFF_ROLE } from '../src/staff';
import { VAGAS, setupVagas } from '../src/vagas';

const ALVO = '100000000000000001';

async function decidir(acao: 'ok' | 'nao', vaga: keyof typeof VAGAS, opts: { cargosFalham?: boolean } = {}) {
  const send = vi.fn(async (_: any) => {});
  const add = vi.fn(async (_: string[]) => { if (opts.cargosFalham) throw new Error('Missing Permissions'); });
  const client = {
    guilds: { fetch: async () => ({ members: { fetch: async () => ({ roles: { add } }) } }) },
    users: { fetch: async () => ({ send }) },
  };
  const i = {
    customId: `vaga|${acao}|${vaga}|${ALVO}`,
    user: { id: VAGAS[vaga].dono, username: 'dono' },
    memberPermissions: null,
    message: { components: [] },
    deferUpdate: async () => {},
    reply: vi.fn(),
    followUp: vi.fn(),
  };
  await setupVagas(client as never).onDecision(i as never);
  const m = send.mock.calls[0]?.[0];
  return { add, i, send, m, corpo: m ? JSON.stringify(m.components.map((c: any) => c.toJSON())) : '' };
}

it('aceitar manda na DM a faixa e o tutorial dos canais do cargo', async () => {
  const a = await decidir('ok', 'ajudante');
  expect(a.add.mock.calls[0][0]).toEqual([STAFF_ROLE, VAGAS.ajudante.cargo]);
  expect(a.m.files).toHaveLength(1);
  expect(a.corpo).toContain('/1511385368375726110)'); // chat da staff
  expect(a.corpo).toContain('/1518675451017429113)'); // denúncias: trabalho do Ajudante
  expect(a.corpo).not.toContain('<#'); // na DM a menção mostra o nome do servidor inteiro
  const d = await decidir('ok', 'divulgador');
  expect(d.corpo).toContain('/1511161138073698364)'); // parcerias: trabalho do Divulgador
  expect(d.corpo).not.toContain('/1518675451017429113)');
}, 30_000);

it('recusar, ou falhar ao dar os cargos, não manda o tutorial', async () => {
  const r = await decidir('nao', 'ajudante');
  expect(r.corpo).toContain('não aceita');
  expect(r.corpo).not.toContain('discord.com/channels');
  const f = await decidir('ok', 'ajudante', { cargosFalham: true });
  expect(f.send).not.toHaveBeenCalled();
  expect(f.i.followUp).toHaveBeenCalled();
});
