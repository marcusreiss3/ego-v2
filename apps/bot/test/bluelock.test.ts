import { openDb, type Repo } from '@ego/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
import { capaDoDia } from '../src/bluelock-art';
import { inicioPadrao, lerDia, setupBlueLock } from '../src/bluelock';

const JORNAL = '1511387438105235607';
const HORA = 3_600_000;
const client = { channels: { fetch: async () => null }, user: { id: 'bot' } } as never;

/** Um Regionais inteiro simulado, com `n` inscritos. */
function regionais(repo: Repo, channelId: string) {
  const ev = repo.events.create({ channelId });
  if (!ev.ok) throw new Error(ev.error);
  const id = ev.event.id;
  repo.events.close(id);
  for (let k = 0; k < 6 && repo.events.active(); k++) {
    for (const m of repo.events.dueForSim(id, 'todas')) {
      repo.events.claim(m.id);
      repo.events.finish(m.id, { scoreHome: 2, scoreAway: 1, pens: null, lines: [], simulated: true });
    }
    repo.events.advance(id);
  }
  expect(repo.events.get(id)!.status).toBe('encerrado');
  return id;
}
afterEach(() => vi.useRealTimers());
const em = (iso: string) => (vi.useFakeTimers({ toFake: ['Date'] }), vi.setSystemTime(new Date(iso)));

describe('Blue Lock no bot', () => {
  it('toda capa do Codex vira imagem na largura certa', async () => {
    const artes = readdirSync(new URL('../assets/art/', import.meta.url)).filter((f) => f.startsWith('bl-')).map((f) => f.slice(0, -5));
    expect(artes).toHaveLength(7);
    for (const a of artes) {
      const partes = await capaDoDia(a, { titulo: 'Teste de Entrada', rotulo: 'Dia 1 de 7', icone: 'bola' });
      expect((await sharp(partes[0]).metadata()).width).toBeGreaterThanOrEqual(1000);
    }
  }, 60_000);

  it('datas: DD/MM vira o próximo dia; a primeira edição espera uma semana sem ensaio', () => {
    expect(lerDia('04/01', '2026-12-26')).toBe('2027-01-04');
    expect(lerDia('28/12', '2026-12-26')).toBe('2026-12-28');
    expect(lerDia('31/02', '2026-12-26')).toBeNull();
    expect(lerDia('amanhã', '2026-12-26')).toBeNull();
    const sabado = Date.parse('2026-12-26T23:30:00Z');
    expect(inicioPadrao(sabado, true)).toBe('2026-12-28');
    expect(inicioPadrao(sabado, false)).toBe('2027-01-04');
  });

  it('fim do Regionais abre uma edição só, no canal de eventos; Regionais de antes da estreia não contam', async () => {
    em('2026-12-20T15:00:00Z');
    const repo = openDb(':memory:');
    regionais(repo, '1');
    vi.setSystemTime(Date.now() + 30 * HORA);
    const bl = setupBlueLock(repo, client);
    await bl.tick();
    expect(repo.bluelock.active()).toBeNull();
    regionais(repo, JORNAL);
    vi.setSystemTime(new Date('2026-12-26T23:30:00Z'));
    await bl.tick();
    const ed = repo.bluelock.active()!;
    expect(ed.status).toBe('inscricoes');
    expect(ed.channelId).not.toBe(JORNAL);
    await bl.tick();
    expect(repo.bluelock.active()!.id).toBe(ed.id);
  });

  it('com uma edição no meio da semana, o convite seguinte espera', async () => {
    em('2026-12-20T15:00:00Z');
    const repo = openDb(':memory:');
    const bl = setupBlueLock(repo, client);
    await bl.tick();
    const cur = repo.bluelock.create({ channelId: null });
    if (!cur.ok) throw new Error(cur.error);
    repo.bluelock.advance(cur.edition.id, { force: true });
    regionais(repo, '1');
    vi.setSystemTime(Date.now() + 30 * HORA);
    await bl.tick();
    expect(repo.events.awaitingInvite()).toHaveLength(1);
    for (let k = 0; k < 40 && !repo.bluelock.get(cur.edition.id)!.endedAt; k++) repo.bluelock.forceNext(cur.edition.id);
    await bl.tick();
    expect(repo.events.awaitingInvite()).toHaveLength(0);
    expect(repo.bluelock.active()!.id).not.toBe(cur.edition.id);
  });

  it('cargos: bloco e time na 1ª Seleção, limpeza no fim, ensaio sem o cargo Blue Lock, falha tenta de novo', async () => {
    em('2027-01-08T15:00:00Z');
    const repo = openDb(':memory:');
    const agora = new Map<string, string>();
    let fora = true;
    const cargos = { blueLock: async (uid: string, time: string | undefined, etapa: string) => (fora ? 'falhou' : (agora.set(uid, `${etapa}:${time ?? ''}`), 'ok')) } as never;
    const bl = setupBlueLock(repo, client, cargos);
    const volta = async (min = 6) => (vi.setSystemTime(Date.now() + min * 60_000), await bl.tick(), await new Promise((ok) => setTimeout(ok, 20)));
    const nova = (test: boolean) => {
      const r = repo.bluelock.create({ channelId: null, test });
      if (!r.ok) throw new Error(r.error);
      for (const u of ['a', 'b']) repo.bluelock.join(r.edition.id, u, '1');
      return r.edition.id;
    };
    for (const u of ['a', 'b']) (repo.createCharacter({ discordId: u, name: u, lineage: 'isagi' }), repo.setArea(u, 'bluelock'));

    const id = nova(false);
    await volta();
    expect(agora.size).toBe(0); // inscrição ainda não dá cargo
    repo.bluelock.forceNext(id);
    await volta();
    expect(agora.size).toBe(0); // Discord fora do ar
    fora = false;
    await volta();
    expect([...agora.values()]).toEqual(['dar:', 'dar:']);
    for (let k = 0; k < 10 && repo.bluelock.get(id)!.status !== 's1'; k++) repo.bluelock.forceNext(id);
    await volta();
    expect(agora.get('a')).toBe(`dar:${repo.bluelock.players(id).find((p) => p.discordId === 'a')!.data.team}`);
    expect(agora.get('a')).toMatch(/^dar:[V-Z]$/);
    for (let k = 0; k < 40 && !repo.bluelock.get(id)!.endedAt; k++) repo.bluelock.forceNext(id);
    await volta();
    expect([...agora.values()]).toEqual(['dar:', 'dar:']); // terminou: fica o Blue Lock, saem bloco e time
    expect(repo.getSetting('bluelock_cargos')).toBe('');

    const ensaio = nova(true);
    for (let k = 0; k < 10 && repo.bluelock.get(ensaio)!.status !== 's1'; k++) repo.bluelock.forceNext(ensaio);
    await volta();
    expect(agora.get('a')).toMatch(/^manter:[V-Z]$/);
    repo.bluelock.cancel(ensaio);
    await volta();
    expect([...agora.values()]).toEqual(['manter:', 'manter:']);
  });
});
