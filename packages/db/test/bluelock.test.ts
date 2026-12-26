import { BL_RULES, isBotRef, type BlRole } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { atHourOn, blTimes, dayKey, nextMonday, openDb, type BlMatch, type BlStep, type Repo } from '../src/index';

const ROLES: BlRole[] = ['1', '2', '3', '4', '5', 'G'];

function setup(start = '2027-01-08') {
  let t = atHourOn(start, 12);
  const clock = { now: () => t, set: (v: number) => (t = v), add: (ms: number) => (t += ms) };
  const repo = openDb(':memory:', { now: clock.now });
  return { repo, clock };
}
function enroll(repo: Repo, id: number, n: number, roleOf = (i: number): BlRole => ROLES[i % 6]) {
  for (let i = 0; i < n; i++) {
    const role = roleOf(i);
    const uid = `u${String(i).padStart(2, '0')}`;
    repo.createCharacter({ discordId: uid, name: `P${i}`, position: role === 'G' ? 'goleiro' : 'linha', lineage: role === 'G' ? undefined : 'isagi' });
    repo.setArea(uid, 'bluelock');
    const r = repo.bluelock.join(id, uid, role);
    if (!r.ok) throw new Error(r.error);
  }
}
/** Relógio andando de 10 em 10 minutos, como o bot faz; `play` decide se as partidas são ao vivo. */
function week(repo: Repo, clock: ReturnType<typeof setup>['clock'], id: number, live: 'ninguem' | 'todos') {
  const steps: { step: BlStep; at: number }[] = [];
  for (let i = 0; i < 6 * 24 * 14 && !repo.bluelock.get(id)!.endedAt; i++) {
    clock.add(10 * 60_000);
    if (live === 'todos') for (const m of repo.bluelock.matches(id)) if (m.status === 'agendada' && m.opensAt <= clock.now() && !repo.bluelock.waitingFor(m)) repo.bluelock.simulate(m, 'todos');
    for (const m of repo.bluelock.dueForSim(id)) repo.bluelock.simulate(m);
    const r = repo.bluelock.advance(id, { rng: () => 0.4 });
    if (r.step) steps.push({ step: r.step, at: clock.now() });
  }
  return steps;
}
const by = (ms: BlMatch[], phase: string) => ms.filter((m) => m.phase === phase);

describe('Blue Lock', () => {
  it('calendário: a primeira edição pula o fim de ano', () => {
    expect(nextMonday(atHourOn('2026-12-26', 21))).toBe('2026-12-28');
    const t = blTimes('2026-12-28');
    expect(Object.values(t).map((x) => dayKey(x.open))).toEqual(['2026-12-28', '2026-12-29', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06']);
  });

  it('quem entra: terminou um Regionais ou nível mínimo, uma competição por vez', () => {
    const { repo } = setup();
    const ed = repo.bluelock.create({ channelId: null });
    if (!ed.ok) throw new Error();
    const id = ed.edition.id;
    repo.createCharacter({ discordId: 'novo', name: 'Novo', lineage: 'isagi' });
    expect(repo.bluelock.join(id, 'novo', '1')).toMatchObject({ ok: false, error: expect.stringContaining('nível 10') });
    repo.grantXp('novo', 6480, { ref: 'x', reason: 'x', source: 'staff' } as never);
    expect(repo.getCharacter('novo')!.level).toBe(BL_RULES.minLevel);
    expect(repo.bluelock.join(id, 'novo', 'G').ok).toBe(false);
    expect(repo.bluelock.join(id, 'novo', '1').ok).toBe(true);
    expect(repo.bluelock.join(id, 'novo', '5')).toMatchObject({ ok: true, changed: true });
    // inscrito no Blue Lock não entra nos Regionais, e o contrário também
    const reg = repo.events.create({ channelId: null });
    if (!reg.ok) throw new Error();
    expect(repo.events.join(reg.event.id, 'novo', 'akudo').ok).toBe(false);
    repo.createCharacter({ discordId: 'reg', name: 'Reg', lineage: 'isagi' });
    repo.setArea('reg', 'bluelock');
    expect(repo.events.join(reg.event.id, 'reg', 'akudo').ok).toBe(true);
    expect(repo.bluelock.join(id, 'reg', '1')).toMatchObject({ ok: false, error: expect.stringContaining('Regionais') });
    expect(repo.bluelock.leave(id, 'novo').ok).toBe(true);
    expect(repo.events.join(reg.event.id, 'novo', 'akudo').ok).toBe(true);
  });

  for (const [n, live] of [[1, 'ninguem'], [7, 'todos'], [30, 'todos'], [44, 'todos'], [62, 'ninguem']] as const)
    it(`semana inteira com ${n} inscritos (${live})`, () => {
      const { repo, clock } = setup();
      const ed = repo.bluelock.create({ channelId: null });
      if (!ed.ok) throw new Error();
      const id = ed.edition.id;
      enroll(repo, id, n);
      const before = repo.getCharacter('u00')!.coins;
      const steps = week(repo, clock, id, live);
      const names = steps.map((s) => s.step);
      expect(names[0]).toBe('fechou');
      expect(names.filter((s) => s !== 'roubo' && s !== 'wild_final')).toEqual(['fechou', 'times', 'cortes', 'trios', 'rivais_fim', 's3_times', 'convocacao', 'encerrado']);
      // termina no domingo e cada publicação sai às 21h do dia certo
      expect(dayKey(steps.at(-1)!.at)).toBe('2027-01-17');
      const at = (s: BlStep) => dayKey(steps.find((x) => x.step === s)!.at);
      expect([at('times'), at('cortes'), at('trios'), at('rivais_fim'), at('convocacao')]).toEqual(['2027-01-11', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16']);

      const fim = repo.bluelock.get(id)!;
      const blocks = fim.data.blocks!;
      expect(blocks).toBe(n > 50 ? 3 : n > 30 ? 2 : 1);
      const ms = repo.bluelock.matches(id);
      expect(by(ms, 's1')).toHaveLength(10 * blocks);
      expect(by(ms, 'rivais')).toHaveLength(5 * blocks);
      expect(by(ms, 's3')).toHaveLength(3);
      expect(by(ms, 'final')).toHaveLength(1);
      expect(ms.every((m) => m.status === 'encerrada')).toBe(true);
      for (const m of ms.filter((m) => m.phase !== 'wild')) {
        const size = m.rosters.size + 1;
        for (const r of [m.rosters.home, m.rosters.away]) {
          expect(Object.keys(r)).toHaveLength(size);
          expect(new Set(Object.values(r)).size).toBe(size);
        }
        // ninguém dos dois lados
        const h = Object.values(m.rosters.home);
        if (m.phase !== 'final') expect(Object.values(m.rosters.away).some((r) => h.includes(r))).toBe(false);
      }
      expect(by(ms, 'rivais').filter((m) => m.room === 1).map((m) => m.rosters.size).sort()).toEqual([2, 3, 3, 3, 4]);

      const ps = repo.bluelock.players(id);
      const s1 = ps.filter((p) => p.data.reach !== 's1');
      expect(s1.length).toBeGreaterThanOrEqual(Math.min(n, 12 * blocks) - 12);
      expect(s1.filter((p) => p.role !== 'G').length).toBe(Math.min(ps.filter((p) => p.role !== 'G').length, 12 * blocks) + (ps.some((p) => p.data.wild && p.data.reach === 'convocado' && p.role !== 'G' && s1.filter((x) => x.role !== 'G').length > 12 * blocks) ? 1 : 0));
      // convocação: até 12, sempre com o Wild Card, e cada humano num tempo só (menos goleiro único)
      const sq = fim.data.squad!;
      expect(sq.ids.length).toBeLessThanOrEqual(12);
      if (n >= 44) expect(sq.ids).toHaveLength(12);
      if (fim.data.wildWinner) expect(sq.ids).toContain(fim.data.wildWinner);
      if (n >= 30) expect(fim.data.wildWinner).toBeTruthy();
      expect(new Set([...Object.values(sq.first), ...Object.values(sq.second)].filter((r) => !isBotRef(r)))).toEqual(new Set(sq.ids));
      const line = [...Object.entries(sq.first), ...Object.entries(sq.second)].filter(([s, r]) => s !== 'G' && !isBotRef(r)).map(([, r]) => r);
      expect(new Set(line).size).toBe(line.length);
      // a final tem estatística dos dois tempos
      expect(by(ms, 'final')[0].lines).toHaveLength(18);

      // todo mundo recebeu e chegou à próxima área
      expect(fim.data.ranking).toHaveLength(n);
      expect(fim.data.ranking!.slice(0, sq.ids.length).sort()).toEqual([...sq.ids].sort());
      for (const p of ps) expect(repo.getCharacter(p.discordId)!.area).toBe('liganeo');
      expect(repo.getCharacter('u00')!.coins).toBeGreaterThanOrEqual(before + 700);
      expect(repo.bluelock.awardsOf(fim.data.ranking![0]).map((a) => a.award)).toContain('bl_numero1');
      expect(repo.bluelock.finishers()).toHaveLength(n);
      expect(repo.bluelock.active()).toBeNull();
    }, 60_000);

  it('escolhas: teste, prova, trio mútuo, voto de roubo e dupla', () => {
    const { repo, clock } = setup();
    const ed = repo.bluelock.create({ channelId: null });
    if (!ed.ok) throw new Error();
    const id = ed.edition.id;
    enroll(repo, id, 30);
    const B = repo.bluelock;
    const T = B.get(id)!.data.times;
    clock.set(T.entrada.open);
    expect(B.pegaProblem(B.get(id), 'u00')).toBeTruthy();
    expect(B.advance(id).step).toBe('fechou');
    expect(B.pegaProblem(B.get(id), 'u00')).toBeNull();
    B.recordPega(id, B.players(id).map((p, i) => ({ discordId: p.discordId, place: i + 1, size: 30, live: true })));
    expect(B.ranking(id)[0].player.discordId).toBe('u00');
    B.forceNext(id);
    // o último da linha cai no Time Z
    expect(B.player(id, 'u28')!.data.team).toBe('Z');
    B.forceNext(id);
    expect(B.get(id)!.status).toBe('prova');

    clock.set(T.prova.open);
    const vivos = B.players(id).filter((p) => !p.data.out && p.role !== 'G');
    const [a, b, c] = [vivos[0], vivos[5], vivos[9]].map((p) => p.discordId);
    for (const [me, others] of [[a, [b, c]], [b, [a, c]], [c, [a, b]]] as const) expect(B.setPrefs(id, me, [...others]).ok).toBe(true);
    expect(B.setPrefs(id, a, [a, 'nada', b, c]).ok).toBe(true);
    expect(B.player(id, a)!.data.prefs).toEqual([b, c]);
    const drill = ({ '1': 'finalizacao', '2': 'circuito', '3': 'arrancada', '4': 'rondo', '5': 'muralha', G: 'reflexo' } as const)[vivos[0].role];
    expect(B.provaStart(a, 'reflexo').ok).toBe(false);
    expect(B.provaStart(a, drill).ok).toBe(true);
    for (let i = 0; i < 60; i++) if (!B.provaShot(a, 0).ok) break;
    expect(B.player(id, a)!.data.prova!.finished).toBe(true);
    // recomeçar devolve a mesma prova
    expect(B.provaStart(a, drill)).toMatchObject({ ok: true, state: { finished: true } });
    // quem caiu também faz a prova
    const caiu = B.players(id).find((p) => p.data.out && p.role === '1');
    if (caiu) expect(B.provaStart(caiu.discordId, 'finalizacao').ok).toBe(true);

    expect(B.forceNext(id).steps).toEqual(['trios']);
    const team = B.player(id, a)!.data.team!;
    expect(B.get(id)!.data.teams![team].line.map((m) => m.ref).sort()).toEqual([a, b, c].sort());

    // votação: só o vencedor vota; o mais votado troca de time
    for (const m of B.matches(id).filter((m) => m.phase === 'rivais')) B.simulate(m, 'todos');
    expect(B.advance(id).step).toBe('roubo');
    const v = B.get(id)!.data.votes![0];
    const winners = B.humansOf(B.get(id)!.data.teams![v.winner]);
    const losers = B.get(id)!.data.teams![v.loser].line.map((m) => m.ref);
    expect(B.vote(id, losers[0], v.matchId, losers[1], false).ok).toBe(false);
    for (const u of winners) expect(B.vote(id, u, v.matchId, losers[2], true).ok).toBe(true);
    const k = B.get(id)!.data.teams![v.loser].keeper;
    B.advance(id);
    const teams = B.get(id)!.data.teams!;
    expect(teams[v.winner].line.map((m) => m.ref)).toContain(losers[2]);
    expect(teams[v.winner].keeper).toBe(k);
    // sem voto, resolve sozinho no fim do prazo
    clock.add(BL_RULES.stealMs + 1000);
    B.advance(id);
    expect(B.get(id)!.data.rooms).toEqual([2]);
    for (let i = 0; i < 9 && B.get(id)!.status === 'rivais'; i++) B.forceNext(id);

    const now3 = B.get(id)!;
    expect(now3.status).toBe('s3');
    // o primeiro a escolher sempre acha vaga; os seguintes dependem de quantos seguiram vivos (as duplas enchem pela ordem do ranking)
    const solto = now3.data.s3!.line[6].ref;
    expect(B.canPickPair(now3, now3.data.s3!.line[0].ref)).toBe(false);
    expect(B.setPair(id, solto, 'D3').ok).toBe(true);
    B.forceNext(id);
    expect(B.player(id, solto)!.data.team).toBe('D3');
  });

  it('ensaio da staff: anda só com avançar, não paga e não muda a área', () => {
    const { repo } = setup('2026-12-22');
    const ed = repo.bluelock.create({ channelId: null, test: true });
    if (!ed.ok) throw new Error();
    repo.createCharacter({ discordId: 's', name: 'Staff', lineage: 'isagi' });
    expect(repo.bluelock.join(ed.edition.id, 's', '1').ok).toBe(true);
    // ensaio não tira ninguém dos Regionais
    expect(repo.bluelock.playing('s')).toBe(false);
    for (let i = 0; i < 25 && !repo.bluelock.get(ed.edition.id)!.endedAt; i++) repo.bluelock.forceNext(ed.edition.id);
    expect(repo.bluelock.get(ed.edition.id)!.status).toBe('encerrado');
    expect(repo.getCharacter('s')!.area).toBe('regional');
    expect(repo.bluelock.awardsOf('s')).toHaveLength(0);
    expect(repo.bluelock.finishers()).toHaveLength(0);
    expect(repo.bluelock.latest()).toBeNull();
    expect(repo.bluelock.create({ channelId: null }).ok).toBe(true);
  });
});
