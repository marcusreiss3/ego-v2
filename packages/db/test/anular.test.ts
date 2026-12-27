import { expect, it } from 'vitest';
import { aplicarLancamentos, openDb } from '../src/index';

const brt = (s: string) => Date.parse(`${s}-03:00`);

it('semifinal anulada volta a ficar por jogar, com prazo até as 22h, e a final segue às 15h do dia seguinte', () => {
  let t = brt('2026-12-27T15:00:00');
  const repo = openDb(':memory:', { now: () => t });
  const criado = repo.events.create({ channelId: 'canal', registrationMin: 60 });
  if (!criado.ok) throw new Error(criado.error);
  const id = criado.event.id;
  repo.events.close(id);
  for (const m of repo.events.matches(id)) repo.events.finish(m.id, { scoreHome: 2, scoreAway: 0, lines: [], simulated: true });
  repo.events.advance(id);
  // o confronto e o dia de hoje, como no evento de verdade
  const semis = repo.events.matches(id).filter((m) => m.stage === 'semi');
  const [s1, s2] = semis.map((m) => m.id);
  const semi = (x: number) => repo.events.match(x)!;
  const janela = repo.events.timing(semi(s1)).deadline - semi(s1).scheduledAt;
  expect(janela).toBe(5 * 3_600_000);

  repo.events.finish(s2, { scoreHome: 3, scoreAway: 1, lines: [], simulated: false });
  repo.events.markAnnounced(s2);
  expect(repo.events.annul(s2).ok).toBe(true);
  expect(semi(s2)).toMatchObject({ status: 'agendada', scoreHome: null, winner: null, lines: [], announced: false });

  const ate = semi(s1).scheduledAt + janela + 2 * 3_600_000;
  for (const x of [s1, s2]) {
    expect(repo.events.extendUntil(x, ate)).toBe(true);
    expect(repo.events.extendUntil(x, ate)).toBe(false);
    expect(repo.events.timing(semi(x)).deadline).toBe(ate);
  }
  // no prazo antigo o bot não simula mais
  t = ate - 3_600_000;
  expect(repo.events.advance(id).step).toBeNull();

  for (const x of [s1, s2]) repo.events.finish(x, { scoreHome: 1, scoreAway: 0, lines: [], simulated: false });
  expect(repo.events.advance(id).step).toBe('final');
  const final = repo.events.matches(id).find((m) => m.stage === 'final')!;
  expect(final.scheduledAt - (ate - janela - 2 * 3_600_000)).toBe(24 * 3_600_000);
  // com a final criada, não dá mais para anular a semifinal
  expect(repo.events.annul(s2).ok).toBe(false);
  expect(aplicarLancamentos(repo).join('\n')).toContain('semis-27-12-ate-22h: ');
});
