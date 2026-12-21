import { expect, it, vi } from 'vitest';
import { STAFF_ROLE } from '../src/staff';
import { VAGAS, botoes, setupVagas } from '../src/vagas';

const ALVO = '100000000000000001';

async function decidir(acao: 'ok' | 'nao', vaga: keyof typeof VAGAS, opts: { cargosFalham?: boolean } = {}) {
  const send = vi.fn(async (_: any) => {});
  const add = vi.fn(async (_: string[]) => { if (opts.cargosFalham) throw new Error('Missing Permissions'); });
  const client = {
    guilds: { fetch: async () => ({ members: { fetch: async () => ({ roles: { add } }) } }) },
    users: { fetch: async () => ({ send, createDM: async () => ({ messages: { fetch: async () => new Map() } }) }) },
  };
  const i = {
    customId: `vaga|${acao}|${vaga}|${ALVO}`,
    user: { id: VAGAS[vaga].donos[0], username: 'dono' },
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

const container = (vaga: keyof typeof VAGAS, alvo: string) => [
  { toJSON: () => ({ type: 17, components: [{ type: 10, content: 'Candidatura' }, botoes(vaga, alvo).toJSON()] }) },
];

it.each(['divulgador', 'ajudante'])('candidatura de %s chega nas duas DMs', async (cargo) => {
  const para: string[] = [];
  const client = { users: { fetch: async (id: string) => ({ send: async () => void para.push(id) }) } };
  const i = {
    user: { id: ALVO, username: 'candidato' },
    fields: { getStringSelectValues: () => [cargo], getTextInputValue: () => 'resposta' },
    deferReply: async () => {},
    editReply: vi.fn(),
  };
  await setupVagas(client as never).onModal(i as never);
  expect(para.sort()).toEqual(['935974318523961354', '994267309264871564']);
});

it('a decisão de um fecha só a mesma candidatura na DM do outro', async () => {
  const [hiroki, abe] = VAGAS.divulgador.donos;
  const msg = (id: string, alvo: string) => ({ id, author: { id: 'bot' }, components: container('divulgador', alvo), edit: vi.fn(async (_: any) => {}) });
  const clicada = msg('1', ALVO), copia = msg('2', ALVO), outra = msg('3', '100000000000000002');
  const dms: Record<string, ReturnType<typeof msg>[]> = { [hiroki]: [copia, outra], [abe]: [clicada] };
  const client = {
    user: { id: 'bot' },
    users: { fetch: async (id: string) => ({ send: async () => {}, createDM: async () => ({ messages: { fetch: async () => new Map((dms[id] ?? []).map((m) => [m.id, m])) } }) }) },
  };
  const i = { customId: `vaga|nao|divulgador|${ALVO}`, user: { id: abe, username: 'abe' }, memberPermissions: null, message: clicada, deferUpdate: async () => {}, reply: vi.fn(), editReply: vi.fn(async (_: any) => {}) };
  await setupVagas(client as never).onDecision(i as never);
  for (const corpo of [JSON.stringify(i.editReply.mock.calls[0][0]), JSON.stringify(copia.edit.mock.calls[0][0])]) {
    expect(corpo).toContain('Recusada');
    expect(corpo).not.toContain('vaga|ok');
  }
  expect(clicada.edit).not.toHaveBeenCalled();
  expect(outra.edit).not.toHaveBeenCalled();
});
