import { EVENT_RULES, acceptStatus, REGIONAL_TEAMS } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, atHourOn, emptyLine, localClock, nextMonday, openDb, opensWeekly, type EventMatch, type PlayerLine, type Repo } from '../src/index';

function setup() {
  let t = 1_000_000;
  const clock = { now: () => t, advance: (ms: number) => (t += ms) };
  const repo = openDb(':memory:', { now: clock.now });
  const char = (id: string, position: 'linha' | 'goleiro' = 'linha') => repo.createCharacter({ discordId: id, name: id.toUpperCase(), position, lineage: position === 'goleiro' ? undefined : 'isagi' });
  return { repo, clock, char };
}

/** Resultado de mentira: o mandante vence por 2×0 com gol de quem estiver no lugar 1. */
function homeWins(repo: Repo, m: EventMatch, scorer?: string): PlayerLine[] {
  const own = repo.events.slotOwners(m);
  const line = (team: string, slot: string, id: string | null, goals = 0): PlayerLine => ({ discordId: id, name: id ?? 'Bot', team, slot, stats: { ...emptyLine(), goals, tacklesOk: goals ? 0 : 1 } });
  return [line(m.home, '1', scorer ?? own.A['1'], 2), line(m.away, '1', own.B['1'])];
}

describe('eventos: Jogos Regionais', () => {
  it('inscrição: capitão é o primeiro, troca de equipe, saída passa a capitania', () => {
    const { repo, char } = setup();
    for (const id of ['a', 'b', 'c']) char(id);
    const ev = repo.events.create({ channelId: 'canal', registrationMin: 60 });
    expect(ev.ok).toBe(true);
    const id = ev.ok ? ev.event.id : 0;
    // só um evento ativo por vez
    expect(repo.events.create({ channelId: 'canal', registrationMin: 60 }).ok).toBe(false);

    const j1 = repo.events.join(id, 'a', 'akudo');
    expect(j1.ok && j1.captain).toBe(true);
    const j2 = repo.events.join(id, 'b', 'akudo');
    expect(j2.ok && !j2.captain).toBe(true);
    expect(repo.events.join(id, 'a', 'akudo').ok).toBe(false); // já está
    expect(repo.events.join(id, 'semficha', 'akudo').ok).toBe(false);

    // o capitão troca de equipe: o próximo inscrito assume
    const sw = repo.events.join(id, 'a', 'kanau');
    expect(sw.ok && sw.from).toBe('akudo');
    const akudo = repo.events.teams(id).find((t) => t.team.id === 'akudo')!;
    expect(akudo.captain?.discordId).toBe('b');
    expect(repo.events.entries(id)).toHaveLength(2);

    const out = repo.events.leave(id, 'b');
    expect(out.ok && out.newCaptain).toBeNull();
  });

  it('equipe cheia e trava de balanceamento', () => {
    const { repo, char } = setup();
    for (let i = 0; i < 8; i++) char(`p${i}`);
    const ev = repo.events.create({ channelId: null, registrationMin: 60, maxDiff: 2 });
    const id = ev.ok ? ev.event.id : 0;
    expect(repo.events.join(id, 'p0', 'akudo').ok).toBe(true);
    expect(repo.events.join(id, 'p1', 'akudo').ok).toBe(true);
    // diferença 2 entre a mais cheia e a mais vazia: Akudo trava
    const lock = repo.events.join(id, 'p2', 'akudo');
    expect(lock.ok).toBe(false);
    expect(repo.events.teams(id).find((t) => t.team.id === 'akudo')!.locked).toBe(true);

    // sem trava (padrão 0), o limite é o teto da equipe
    const { repo: r2, char: c2 } = setup();
    for (let i = 0; i < 7; i++) c2(`q${i}`);
    const e2 = r2.events.create({ channelId: null, registrationMin: 60 });
    const id2 = e2.ok ? e2.event.id : 0;
    for (let i = 0; i < EVENT_RULES.lineMax; i++) expect(r2.events.join(id2, `q${i}`, 'daruma').ok).toBe(true);
    // 5 na linha: a 6ª vaga é só de goleiro
    const sexto = r2.events.join(id2, 'q5', 'daruma');
    expect(sexto.ok).toBe(false);
    expect(!sexto.ok && sexto.error).toContain('só de goleiro');
    c2('gk1', 'goleiro');
    c2('gk2', 'goleiro');
    expect(r2.events.join(id2, 'gk1', 'daruma').ok).toBe(true);
    const daruma = r2.events.teams(id2).find((t) => t.team.id === 'daruma')!;
    expect([daruma.members.length, daruma.line, daruma.keepers, daruma.full]).toEqual([EVENT_RULES.teamMax, 5, 1, true]);
    expect(r2.events.join(id2, 'gk2', 'daruma').ok).toBe(false);
  });

  it('vaga de goleiro: um por escola, e não conta nas 5 de linha', () => {
    const { repo, char } = setup();
    char('gk1', 'goleiro');
    char('gk2', 'goleiro');
    char('l1');
    const ev = repo.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    expect(repo.events.join(id, 'gk1', 'akudo').ok).toBe(true);
    const r = repo.events.join(id, 'gk2', 'akudo');
    expect(!r.ok && r.error).toContain('já tem goleiro');
    expect(repo.events.join(id, 'gk2', 'aomori').ok).toBe(true);
    expect(repo.events.join(id, 'l1', 'akudo').ok).toBe(true);
    const t = repo.events.teams(id).find((x) => x.team.id === 'akudo')!;
    expect([t.line, t.keepers, t.lineFull, t.keeperFull, t.full]).toEqual([1, 1, false, true, false]);
  });

  it('inscrição fecha no horário e o sorteio monta 2 grupos, 12 jogos e escalações', () => {
    const { repo, clock, char } = setup();
    char('gk', 'goleiro');
    char('l1');
    char('l2');
    const ev = repo.events.create({ channelId: null, registrationMin: 10, firstMatchMin: 30, roundGapMin: 30 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.join(id, 'l1', 'hakuho');
    repo.events.join(id, 'gk', 'hakuho');
    repo.events.join(id, 'l2', 'hakuho');
    clock.advance(11 * 60_000);
    expect(repo.events.join(id, 'l1', 'aomori').ok).toBe(false);

    const c = repo.events.close(id, () => 0.3);
    expect(c.ok).toBe(true);
    const e = repo.events.get(id)!;
    expect(e.status).toBe('grupos');
    expect(new Set([...e.data.groups!.A, ...e.data.groups!.B]).size).toBe(8);
    const ms = repo.events.matches(id);
    expect(ms).toHaveLength(12);
    // 3 rodadas de 30 em 30 minutos; ninguém joga duas vezes na mesma rodada
    const times = [...new Set(ms.map((m) => m.scheduledAt))];
    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBe(30 * 60_000);
    for (const at of times) {
      const teams = ms.filter((m) => m.scheduledAt === at).flatMap((m) => [m.home, m.away]);
      expect(new Set(teams).size).toBe(8);
    }
    // goleiro no gol, linha pela ordem de inscrição
    const l = repo.events.lineupOf(id, 'hakuho');
    expect(l.G).toBe('gk');
    expect(l['1']).toBe('l1');
    expect(l['2']).toBe('l2');
  });

  it('escalação: só o capitão, goleiro só no gol, troca de posição', () => {
    const { repo, char } = setup();
    char('cap');
    char('x');
    char('gk', 'goleiro');
    const ev = repo.events.create({ channelId: null, registrationMin: 10 });
    const id = ev.ok ? ev.event.id : 0;
    for (const p of ['cap', 'x', 'gk']) repo.events.join(id, p, 'kanau');
    expect(repo.events.setLineup(id, 'kanau', '1', 'x', 'cap').ok).toBe(false); // ainda nas inscrições
    repo.events.close(id);
    expect(repo.events.setLineup(id, 'kanau', '1', 'x', 'x').ok).toBe(false); // não é capitão
    expect(repo.events.setLineup(id, 'kanau', 'G', 'x', 'cap').ok).toBe(false); // linha no gol
    expect(repo.events.setLineup(id, 'kanau', '3', 'gk', 'cap').ok).toBe(false); // goleiro na linha
    const r = repo.events.setLineup(id, 'kanau', '1', 'x', 'cap');
    expect(r.ok).toBe(true);
    const l = repo.events.lineupOf(id, 'kanau');
    // cap estava no 1 e x no 2: trocaram
    expect(l['1']).toBe('x');
    expect(l['2']).toBe('cap');
    expect(repo.events.setLineup(id, 'kanau', '4', null, 'cap').ok).toBe(true);
  });

  it('posições iniciais: só o capitão, só com o time fora de campo, e chegam na partida', () => {
    const { repo, char } = setup();
    char('cap');
    char('x');
    const ev = repo.events.create({ channelId: null, registrationMin: 10 });
    const id = ev.ok ? ev.event.id : 0;
    for (const p of ['cap', 'x']) repo.events.join(id, p, 'kanau');
    expect(repo.events.setSpot(id, 'kanau', '5', { x: 2, y: 3 }, 'cap').ok).toBe(false); // ainda nas inscrições
    repo.events.close(id);
    expect(repo.events.setSpot(id, 'kanau', '5', { x: 2, y: 3 }, 'x').ok).toBe(false);
    expect(repo.events.setSpotPreset(id, 'kanau', 'retranca', 'x').ok).toBe(false);
    expect(repo.events.setSpotPreset(id, 'kanau', 'nada', 'cap').ok).toBe(false);
    expect(repo.events.setSpot(id, 'kanau', '5', { x: 2, y: 3 }, 'cap').ok).toBe(true);
    // mexer na escalação não apaga as posições
    expect(repo.events.setLineup(id, 'kanau', '1', 'x', 'cap').ok).toBe(true);
    expect(repo.events.spotsOf(id, 'kanau')['5']).toEqual({ x: 2, y: 3 });
    const m = repo.events.matches(id).find((x) => x.home === 'kanau' || x.away === 'kanau')!;
    const sides = repo.events.sides(m);
    expect((m.home === 'kanau' ? sides.home : sides.away).spots?.['5']).toEqual({ x: 2, y: 3 });
    expect((m.home === 'kanau' ? sides.away : sides.home).spots?.['5']).toEqual({ x: 3, y: 6 });
    repo.events.claim(m.id);
    expect(repo.events.setSpot(id, 'kanau', '5', { x: 1, y: 3 }, 'cap').ok).toBe(false); // em campo
    repo.events.finish(m.id, { scoreHome: 1, scoreAway: 0, lines: [], simulated: true });
    expect(repo.events.setSpotPreset(id, 'kanau', 'padrao', 'cap').ok).toBe(true);
    expect(repo.events.spotsOf(id, 'kanau')['5']).toEqual({ x: 3, y: 6 });
  });

  it('reivindicação da partida: só um processo fica com ela; simulação por ausência', () => {
    const { repo, clock, char } = setup();
    char('a');
    const ev = repo.events.create({ channelId: null, registrationMin: 1, firstMatchMin: 10 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.join(id, 'a', 'akudo');
    repo.events.close(id);
    const first = repo.events.matches(id)[0];
    // jogos só de bots entram na fila de simulação no horário; com humano, só depois da tolerância
    clock.advance(10 * 60_000);
    const due = repo.events.dueForSim(id);
    const akudoMatch = repo.events.matches(id).find((m) => m.scheduledAt === first.scheduledAt && (m.home === 'akudo' || m.away === 'akudo'))!;
    expect(due.some((m) => m.id === akudoMatch.id)).toBe(false);
    expect(due.length).toBe(3);
    clock.advance(EVENT_RULES.noShowGraceMs);
    expect(repo.events.dueForSim(id).some((m) => m.id === akudoMatch.id)).toBe(true);

    expect(repo.events.claim(akudoMatch.id)).toBe(true);
    expect(repo.events.claim(akudoMatch.id)).toBe(false);
    expect(repo.events.finish(akudoMatch.id, { scoreHome: 1, scoreAway: 1, lines: [], simulated: false }).ok).toBe(true);
    expect(repo.events.finish(akudoMatch.id, { scoreHome: 3, scoreAway: 1, lines: [], simulated: false }).ok).toBe(false);
  });

  it('tabela com desempate e evento completo: semis, final, prêmios, convite', () => {
    const { repo, clock, char } = setup();
    const players = REGIONAL_TEAMS.map((t) => t.id);
    players.forEach((team) => char(`j-${team}`));
    const ev = repo.events.create({ channelId: null, registrationMin: 5, firstMatchMin: 5, roundGapMin: 20 });
    const id = ev.ok ? ev.event.id : 0;
    players.forEach((team) => repo.events.join(id, `j-${team}`, team));
    repo.events.close(id, () => 0.5);
    const groups = repo.events.get(id)!.data.groups!;

    // grupos: o mandante sempre vence
    for (const m of repo.events.matches(id)) {
      expect(repo.events.claim(m.id)).toBe(true);
      expect(repo.events.finish(m.id, { scoreHome: 2, scoreAway: 0, lines: homeWins(repo, m), simulated: true }).ok).toBe(true);
    }
    const A = repo.events.standings(id, 'A');
    expect(A).toHaveLength(4);
    expect(A[0].pts).toBeGreaterThanOrEqual(A[1].pts);
    expect(A.reduce((n, r) => n + r.played, 0)).toBe(12);

    clock.advance(60_000);
    expect(repo.events.advance(id).step).toBe('semis');
    expect(repo.events.get(id)!.status).toBe('mata');
    const semis = repo.events.matches(id).filter((m) => m.stage === 'semi');
    expect(semis).toHaveLength(2);
    const B = repo.events.standings(id, 'B');
    expect([semis[0].home, semis[0].away]).toEqual([A[0].team, B[1].team]);
    expect([semis[1].home, semis[1].away]).toEqual([B[0].team, A[1].team]);
    expect(groups.A).toContain(A[0].team);

    // semi empatada sem pênaltis é recusada
    expect(repo.events.finish(semis[0].id, { scoreHome: 1, scoreAway: 1, lines: [], simulated: true }).ok).toBe(false);
    const p = repo.events.finish(semis[0].id, { scoreHome: 1, scoreAway: 1, pens: { home: 3, away: 4 }, lines: [], simulated: true });
    expect(p.ok && p.match.winner).toBe(semis[0].away);
    repo.events.finish(semis[1].id, { scoreHome: 2, scoreAway: 0, lines: homeWins(repo, semis[1]), simulated: true });
    expect(repo.events.advance(id).step).toBe('final');
    const final = repo.events.matches(id).find((m) => m.stage === 'final')!;
    expect([final.home, final.away]).toEqual([semis[0].away, semis[1].home]);

    const coinsBefore = repo.getCharacter(`j-${final.home}`)!.coins;
    repo.events.finish(final.id, { scoreHome: 3, scoreAway: 0, lines: homeWins(repo, final), simulated: false });
    const end = repo.events.advance(id);
    expect(end.step).toBe('encerrado');
    expect(end.payout).toHaveLength(8);
    // quem disputou o Regional até o fim chega à área do Blue Lock, campeão ou não
    expect(players.map((t) => repo.getCharacter(`j-${t}`)!.area)).toEqual(players.map(() => 'bluelock'));
    const champ = end.payout!.find((l) => l.team === final.home)!;
    expect(champ.placement).toBe('campeao');
    expect(champ.awards).toContain('campeao');
    expect(repo.getCharacter(`j-${final.home}`)!.coins).toBeGreaterThan(coinsBefore);
    expect(repo.events.awardsOf(`j-${final.home}`).some((a) => a.award === 'campeao')).toBe(true);
    // artilheiro existe (gols nas linhas)
    expect(repo.events.computeAwards(id).some((a) => a.award === 'artilheiro')).toBe(true);
    const e = repo.events.get(id)!;
    expect(e.status).toBe('encerrado');
    expect(e.data.champion).toBe(final.home);
    expect(e.data.nextAt).toBeGreaterThan(clock.now());
    // paga uma vez só
    expect(repo.events.advance(id).step).toBeNull();
    // um evento novo pode começar
    expect(repo.events.create({ channelId: null, registrationMin: 5 }).ok).toBe(true);
  });

  it('forçar continuação: fecha inscrições, antecipa a rodada e mantém o intervalo', () => {
    const { repo, clock } = setup();
    const ev = repo.events.create({ channelId: null, registrationMin: 600, firstMatchMin: 60, roundGapMin: 30 });
    const id = ev.ok ? ev.event.id : 0;
    expect(repo.events.forceNext(id).what).toBe('fechou');
    const before = repo.events.matches(id).map((m) => m.scheduledAt);
    const r = repo.events.forceNext(id);
    expect(r.what).toBe('antecipou');
    const after = repo.events.matches(id).map((m) => m.scheduledAt);
    expect(after[0]).toBe(clock.now() + 60_000);
    expect(after[after.length - 1] - after[0]).toBe(before[before.length - 1] - before[0]);
    // simular a rodada: pega as 4 primeiras
    expect(repo.events.dueForSim(id, 'rodada')).toHaveLength(4);
    expect(repo.events.dueForSim(id, 'todas')).toHaveLength(12);
  });

  it('bots da escola: completam a escalação, o capitão escolhe quem joga onde, regras do gol valem', () => {
    const { repo, char } = setup();
    char('cap');
    const ev = repo.events.create({ channelId: null, registrationMin: 10 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.join(id, 'cap', 'akudo');
    repo.events.close(id);
    const l = repo.events.lineupOf(id, 'akudo');
    // capitão no lugar 1; as outras 5 vagas com os bots da Akudo (goleiro no gol)
    expect(l['1']).toBe('cap');
    expect(l.G).toBe('bot:akudo-6');
    expect(l['5']).toBe('bot:akudo-5');
    expect(new Set(Object.values(l)).size).toBe(6);
    // escola sem ninguém: 6 bots próprios
    const empty = repo.events.lineupOf(id, 'kanau');
    expect(Object.values(empty).every((v) => v?.startsWith('bot:kanau-'))).toBe(true);
    // o capitão põe o centroavante da escola na ponta: ele troca de lugar com quem estava lá
    expect(repo.events.setLineup(id, 'akudo', '2', 'bot:akudo-1', 'cap').ok).toBe(true);
    const l2 = repo.events.lineupOf(id, 'akudo');
    expect(l2['2']).toBe('bot:akudo-1');
    expect(new Set(Object.values(l2)).size).toBe(6);
    // bot de outra escola, goleiro na linha e linha no gol: recusados
    expect(repo.events.setLineup(id, 'akudo', '3', 'bot:kanau-1', 'cap').ok).toBe(false);
    expect(repo.events.setLineup(id, 'akudo', '3', 'bot:akudo-6', 'cap').ok).toBe(false);
    expect(repo.events.setLineup(id, 'akudo', 'G', 'bot:akudo-2', 'cap').ok).toBe(false);
    // bots não contam como humanos (vestiário, estatísticas)
    const m = repo.events.matches(id).find((x) => x.home === 'akudo' || x.away === 'akudo')!;
    const own = repo.events.slotOwners(m);
    const mine = m.home === 'akudo' ? own.A : own.B;
    expect(Object.values(mine).filter(Boolean)).toEqual(['cap']);
    // o motor recebe a ficha do bot com nome e retrato
    const sides = repo.events.sides(m);
    const side = m.home === 'akudo' ? sides.home : sides.away;
    expect(side.slots['2']?.name).toBe('Hiroki - ATA (BOT)');
    expect(side.slots['2']?.portrait).toBe('/bots/akudo-1.webp');
    expect(side.slots.G?.lineages).toEqual(['fukaku']);
  });

  it('agenda: semifinais e final aparecem desde o sorteio e viram partidas reais', () => {
    const { repo, clock } = setup();
    const ev = repo.events.create({ channelId: null, registrationMin: 10, firstMatchMin: 30, roundGapMin: 30 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.close(id);
    const ko = repo.events.plannedKnockout(id);
    expect(ko.map((k) => k.stage)).toEqual(['semi', 'semi', 'final']);
    const groupsLast = Math.max(...repo.events.matches(id).map((m) => m.scheduledAt));
    expect(ko[0].at).toBe(groupsLast + 30 * 60_000);
    expect(ko[2].at).toBe(groupsLast + 60 * 60_000);
    expect(ko[0].home).toEqual({ team: null, label: '1º do Grupo A' });
    // termina os grupos: as semis viram reais com as equipes
    clock.advance(EVENT_RULES.roomOpensMs);
    for (const m of repo.events.dueForSim(id, 'todas')) {
      repo.events.claim(m.id);
      repo.events.finish(m.id, { scoreHome: 1, scoreAway: 0, lines: [], simulated: true });
    }
    expect(repo.events.advance(id).step).toBe('semis');
    const ko2 = repo.events.plannedKnockout(id);
    expect(ko2[0].real).not.toBeNull();
    expect(ko2[0].home.team).toBe(ko2[0].real!.home);
    expect(ko2[2].real).toBeNull();
  });

  it('janela padrão: uma rodada por dia das 15h às 20h, de segunda a domingo', () => {
    const { repo, clock, char } = setup();
    clock.advance(Date.parse('2026-12-14T20:30:00-03:00') - clock.now()); // segunda
    char('a');
    const ev = repo.events.create({ channelId: null, registrationMin: EVENT_RULES.defaults.registrationMin });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.join(id, 'a', 'akudo');
    const first = Date.parse('2026-12-16T15:00:00-03:00'); // quarta
    expect(repo.events.firstRoundAt(repo.events.get(id)!)).toBe(first);
    clock.advance(24 * 3600_000 + 8_000); // o bot fecha com alguns segundos de atraso
    repo.events.close(id);
    const days = [...new Set([...repo.events.matches(id).map((m) => m.scheduledAt), ...repo.events.plannedKnockout(id).map((k) => k.at)])];
    expect(days).toEqual([0, 1, 2, 3, 4].map((d) => first + d * 86_400_000)); // quarta a domingo
    const m = repo.events.matches(id).find((x) => x.home === 'akudo' || x.away === 'akudo')!;
    expect(repo.events.timing(m)).toEqual({ window: true, opensAt: first, deadline: first + 5 * 3600_000 });
    // só bots: simula na abertura; com gente: só depois do limite
    clock.advance(first - clock.now());
    expect(repo.events.dueForSim(id)).toHaveLength(3);
    clock.advance(5 * 3600_000);
    expect(repo.events.dueForSim(id).some((x) => x.id === m.id)).toBe(false);
    clock.advance(EVENT_RULES.noShowGraceMs);
    expect(repo.events.dueForSim(id).some((x) => x.id === m.id)).toBe(true);
  });

  it('janela: antecipar uma rodada não tira as outras das 15h; hora inválida é recusada', () => {
    const { repo, clock } = setup();
    expect(repo.events.create({ channelId: null, registrationMin: 10, startHour: 20, endHour: 15 }).ok).toBe(false);
    expect(repo.events.create({ channelId: null, registrationMin: 10, startHour: 15, roundGapMin: 30 }).ok).toBe(false);
    const ev = repo.events.create({ channelId: null, registrationMin: 10 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.close(id);
    const before = repo.events.matches(id).map((m) => m.scheduledAt);
    expect(repo.events.forceNext(id).what).toBe('antecipou');
    const after = repo.events.matches(id).map((m) => m.scheduledAt);
    expect(after.slice(0, 4)).toEqual(Array(4).fill(clock.now() + 60_000));
    expect(after.slice(4)).toEqual(before.slice(4));
  });

  it('calendário padrão: anúncio na segunda, grupos de terça a quinta, semis na sexta e final no sábado', () => {
    const { repo, clock } = setup();
    clock.advance(Date.parse('2026-12-14T10:00:00-03:00') - clock.now()); // segunda 10h
    const ev = repo.events.create({ channelId: null });
    const id = ev.ok ? ev.event.id : 0;
    const terca = Date.parse('2026-12-15T15:00:00-03:00');
    expect(repo.events.get(id)!.closesAt).toBe(Date.parse('2026-12-15T12:00:00-03:00'));
    expect(repo.events.firstRoundAt(repo.events.get(id)!)).toBe(terca);
    clock.advance(repo.events.get(id)!.closesAt - clock.now() + 8_000);
    repo.events.close(id);
    const days = [...new Set([...repo.events.matches(id).map((m) => m.scheduledAt), ...repo.events.plannedKnockout(id).map((k) => k.at)])];
    expect(days).toEqual([0, 1, 2, 3, 4].map((d) => terca + d * 86_400_000));
    // anunciado de noite: continua no dia seguinte
    const r2 = setup();
    r2.clock.advance(Date.parse('2026-12-14T23:30:00-03:00') - r2.clock.now());
    const e2 = r2.repo.events.create({ channelId: null });
    expect(r2.repo.events.firstRoundAt(e2.ok ? e2.event : null!)).toBe(terca);
  });

  it('mudar a 1ª rodada: com inscrições abertas e depois do sorteio', () => {
    const { repo, clock } = setup();
    clock.advance(Date.parse('2026-12-21T09:00:00-03:00') - clock.now());
    const ev = repo.events.create({ channelId: null, registrationMin: EVENT_RULES.defaults.registrationMin });
    const id = ev.ok ? ev.event.id : 0;
    expect(repo.events.firstRoundAt(repo.events.get(id)!)).toBe(Date.parse('2026-12-23T15:00:00-03:00')); // quarta (tempos próprios)
    const terca = atHourOn('2026-12-22', 15);
    expect(terca).toBe(Date.parse('2026-12-22T15:00:00-03:00'));
    const r = repo.events.reschedule(id, terca);
    expect(r.ok).toBe(true);
    expect(repo.events.get(id)!.closesAt).toBe(Date.parse('2026-12-22T12:00:00-03:00'));
    expect(repo.events.firstRoundAt(repo.events.get(id)!)).toBe(terca);
    expect(repo.events.reschedule(id, clock.now() + 60_000).ok).toBe(false);
    // depois do sorteio: as três rodadas andam juntas e a hora nova vira a abertura da janela
    repo.events.close(id);
    const quarta16 = atHourOn('2026-12-23', 16);
    const r2 = repo.events.reschedule(id, quarta16);
    expect(r2.ok && r2.times).toEqual([0, 3, 4].map((d) => quarta16 + d * 86_400_000)); // pula a véspera e o Natal
    expect(repo.events.get(id)!.cfg.startHour).toBe(16);
    expect(repo.events.plannedKnockout(id)[0].at).toBe(quarta16 + 5 * 86_400_000);
    expect(repo.events.reschedule(id, atHourOn('2026-12-23', 22)).ok).toBe(false); // janela passaria da meia-noite
  });

  it('hiato de Natal: sem jogo em 24 e 25/12; 3ª rodada em 26, semis em 27 e final em 28', () => {
    const { repo, clock } = setup();
    clock.advance(Date.parse('2026-12-21T10:00:00-03:00') - clock.now()); // segunda 10h
    const ev = repo.events.create({ channelId: null });
    const id = ev.ok ? ev.event.id : 0;
    clock.advance(repo.events.get(id)!.closesAt - clock.now() + 8_000);
    repo.events.close(id);
    const dias = ['2026-12-22', '2026-12-23', '2026-12-26', '2026-12-27', '2026-12-28'].map((d) => atHourOn(d, 15));
    expect([...new Set([...repo.events.matches(id).map((m) => m.scheduledAt), ...repo.events.plannedKnockout(id).map((k) => k.at)])]).toEqual(dias);
    // joga cada rodada no limite (20h): as fases criadas de verdade caem nos dias previstos
    for (const at of dias) {
      clock.advance(at + 5 * 3_600_000 - clock.now());
      const rodada = repo.events.matches(id).filter((m) => m.status === 'agendada' && m.scheduledAt <= clock.now());
      expect(rodada.map((m) => m.scheduledAt)).toEqual(rodada.map(() => at));
      expect(rodada.length).toBeGreaterThan(0);
      rodada.forEach((m) => { repo.events.claim(m.id); repo.events.finish(m.id, { scoreHome: 1, scoreAway: 0, simulated: true, lines: [] }); });
      repo.events.advance(id);
    }
    expect(repo.events.get(id)!.status).toBe('encerrado');
    // os próximos abrem depois da final: Blue Lock em 4/1 e Regionais em 29/12, com jogos de 2 a 6/1
    expect(nextMonday(clock.now())).toBe('2027-01-04');
    clock.advance(Date.parse('2026-12-29T10:00:00-03:00') - clock.now());
    const prox = repo.events.create({ channelId: null });
    expect(prox.ok && [prox.event.closesAt, repo.events.firstRoundAt(prox.event)]).toEqual([atHourOn('2027-01-02', 12), atHourOn('2027-01-02', 15)]);
  });

  it('abertura semanal: toda segunda, e a de 28/12 fica para 29/12', () => {
    const abre = (d: string) => opensWeekly(atHourOn(d, 10));
    expect(['2026-12-21', '2026-12-29', '2027-01-04', '2027-01-11'].map(abre)).toEqual([true, true, true, true]);
    expect(['2026-12-22', '2026-12-28', '2026-12-30', '2027-01-05'].map(abre)).toEqual([false, false, false, false]);
  });

  it('lançamento da véspera: a 3ª rodada já gravada em 24/12 vai para 26/12, e o resto não muda', () => {
    const { repo, clock } = setup();
    clock.advance(Date.parse('2026-12-21T10:00:00-03:00') - clock.now());
    const ev = repo.events.create({ channelId: null });
    const id = ev.ok ? ev.event.id : 0;
    clock.advance(repo.events.get(id)!.closesAt - clock.now() + 8_000);
    // sorteio como foi no ar, antes de a véspera virar pausa: a 3ª rodada em 24/12
    const pausas = EVENT_RULES.pauses as string[];
    expect(pausas.shift()).toBe('2026-12-24');
    try {
      repo.events.close(id);
    } finally {
      pausas.unshift('2026-12-24');
    }
    expect(repo.events.matches(id).at(-1)!.scheduledAt).toBe(atHourOn('2026-12-24', 15));
    clock.advance(atHourOn('2026-12-23', 10) - clock.now());
    for (const m of repo.events.matches(id).filter((x) => x.round === 1)) (repo.events.claim(m.id), repo.events.finish(m.id, { scoreHome: 1, scoreAway: 0, simulated: true, lines: [] }));
    expect(aplicarLancamentos(repo).join()).toContain('hiato-vespera-de-natal: 4 partida(s)');
    const dias = (r: number) => [...new Set(repo.events.matches(id).filter((m) => m.round === r).map((m) => m.scheduledAt))];
    expect([1, 2, 3].map(dias)).toEqual(['2026-12-22', '2026-12-23', '2026-12-26'].map((d) => [atHourOn(d, 15)]));
    expect([...new Set(repo.events.plannedKnockout(id).map((k) => k.at))]).toEqual(['2026-12-27', '2026-12-28'].map((d) => atHourOn(d, 15)));
    expect(repo.events.skipPauses(id)).toBe(0);
  });

  it('pausa de fim de ano: nenhuma rodada de 30/12 a 1/1; o resto volta no dia seguinte', () => {
    const { repo, clock } = setup();
    clock.advance(Date.parse('2026-12-28T10:00:00-03:00') - clock.now()); // segunda 10h
    const ev = repo.events.create({ channelId: null });
    const id = ev.ok ? ev.event.id : 0;
    clock.advance(repo.events.get(id)!.closesAt - clock.now() + 8_000);
    repo.events.close(id);
    const days = [...new Set([...repo.events.matches(id).map((m) => m.scheduledAt), ...repo.events.plannedKnockout(id).map((k) => k.at)])];
    expect(days).toEqual(['2026-12-29', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'].map((d) => atHourOn(d, 15)));
    // anúncio na véspera da pausa: a 1ª rodada e o fim das inscrições também pulam
    const r2 = setup();
    r2.clock.advance(Date.parse('2026-12-29T12:00:00-03:00') - r2.clock.now());
    const e2 = r2.repo.events.create({ channelId: null });
    expect(e2.ok && [e2.event.closesAt, r2.repo.events.firstRoundAt(e2.event)]).toEqual([atHourOn('2027-01-02', 12), atHourOn('2027-01-02', 15)]);
  });

  it('MVP: compara com quem joga na mesma posição, não só gols', () => {
    const { repo, char } = setup();
    ['ata', 'zag'].forEach((x) => char(x));
    const ev = repo.events.create({ channelId: null, registrationMin: 5 });
    const id = ev.ok ? ev.event.id : 0;
    repo.events.close(id);
    const st = (o: object) => ({ ...emptyLine(), ...o });
    const [first, ...rest] = repo.events.matches(id);
    const bots = (m: EventMatch): PlayerLine[] => [m.home, m.away].flatMap((team) => [
      { discordId: null, name: 'ATA', team, slot: '1', stats: st({ goals: 2, shots: 4 }) },
      { discordId: null, name: 'ZAG', team, slot: '5', stats: st({ tacklesOk: 1 }) },
    ]);
    rest.forEach((m) => { repo.events.claim(m.id); repo.events.finish(m.id, { scoreHome: 2, scoreAway: 2, lines: bots(m), simulated: true }); });
    repo.events.claim(first.id);
    repo.events.finish(first.id, { scoreHome: 1, scoreAway: 1, simulated: true, lines: [
      { discordId: 'ata', name: 'ATA', team: first.home, slot: '1', stats: st({ goals: 1, shots: 3 }) }, // gol, mas abaixo dos outros atacantes
      { discordId: 'zag', name: 'ZAG', team: first.home, slot: '5', stats: st({ tacklesOk: 4, interceptions: 2 }) }, // muito acima dos zagueiros
    ] });
    expect(repo.events.computeAwards(id).find((a) => a.award === 'mvp')?.discordId).toBe('zag');
    expect(repo.events.computeAwards(id).find((a) => a.award === 'artilheiro')?.discordId).toBe('ata');
    expect(repo.events.bestOf(repo.events.matches(id).find((m) => m.id === first.id)!)?.discordId).toBe('zag');
  });

  it('melhor em campo: 6 gols vencem o goleiro que sofreu 5; sem gols, a defesa ganha; campeonato antigo mantém o prêmio', () => {
    for (const novo of [true, false]) {
      const { repo, char, clock } = setup();
      clock.advance(Date.parse(novo ? '2027-01-04T10:00:00-03:00' : '2026-12-21T10:00:00-03:00') - clock.now());
      ['ata', 'gol'].forEach((x) => char(x, x === 'gol' ? 'goleiro' : 'linha'));
      const ev = repo.events.create({ channelId: null, registrationMin: 5 });
      const id = ev.ok ? ev.event.id : 0;
      repo.events.close(id);
      const st = (o: object) => ({ ...emptyLine(), ...o });
      const [m, n] = repo.events.matches(id);
      repo.events.claim(m.id);
      repo.events.finish(m.id, { scoreHome: 6, scoreAway: 5, simulated: true, lines: [
        { discordId: 'ata', name: 'ATA', team: m.away, slot: '1', stats: st({ goals: 5, shots: 6 }) },
        { discordId: null, name: 'CRAQUE', team: m.away, slot: '1', stats: st({ goals: 6, shots: 9 }) },
        { discordId: 'gol', name: 'GOL', team: m.home, slot: 'G', stats: st({ saves: 9 }) },
      ] });
      const best = (x: number) => repo.events.bestOf(repo.events.matches(id).find((y) => y.id === x)!)?.name;
      expect(best(m.id)).toBe('CRAQUE');
      expect(repo.events.computeAwards(id).find((a) => a.award === 'mvp')?.discordId).toBe(novo ? 'ata' : 'gol');
      repo.events.claim(n.id);
      repo.events.finish(n.id, { scoreHome: 1, scoreAway: 0, simulated: true, lines: [
        { discordId: null, name: 'UM GOL', team: n.home, slot: '1', stats: st({ goals: 1, shots: 2 }) },
        { discordId: null, name: 'PAREDE', team: n.home, slot: 'G', stats: st({ saves: 7 }) },
      ] });
      expect(best(n.id)).toBe('PAREDE');
    }
  });

  it('lançamento Ajin × Donk: trocam de escola, de vaga e de lugar na escalação, uma vez só', () => {
    const { repo, char, clock } = setup();
    const [ajin, donk] = ['1213597280993677335', '435097463561519115'];
    for (const id of ['cap1', 'cap2', ajin, donk, 'gk']) char(id, id === 'gk' ? 'goleiro' : 'linha');
    const ev = repo.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    for (const [who, team] of [['cap1', 'ichigan'], [donk, 'ichigan'], ['cap2', 'ikarigaoka'], ['gk', 'ikarigaoka'], [ajin, 'ikarigaoka']]) {
      expect(repo.events.join(id, who, team).ok).toBe(true);
      clock.advance(1000);
    }
    expect(repo.events.swapPlayers(id, ajin, donk).ok).toBe(false); // ainda em inscrições
    repo.events.close(id);
    expect(repo.events.swapPlayers(id, 'gk', donk).ok).toBe(false); // goleiro só com goleiro
    const slotOf = (team: string, who: string) => Object.entries(repo.events.lineupOf(id, team)).find(([, v]) => v === who)?.[0];
    const [vagaAjin, vagaDonk] = [slotOf('ikarigaoka', ajin), slotOf('ichigan', donk)];
    expect(vagaAjin && vagaDonk).toBeTruthy();

    expect(aplicarLancamentos(repo).join('\n')).toContain('troca-regionais-ajin-donk: ' + `${ajin} na ichigan, ${donk} na ikarigaoka`);
    expect(slotOf('ikarigaoka', donk)).toBe(vagaAjin);
    expect(slotOf('ichigan', ajin)).toBe(vagaDonk);
    expect(slotOf('ichigan', donk)).toBeUndefined();
    const cap = (team: string) => repo.events.teams(id).find((t) => t.team.id === team)!.captain?.discordId;
    expect([cap('ichigan'), cap('ikarigaoka')]).toEqual(['cap1', 'cap2']);
    aplicarLancamentos(repo);
    expect(repo.events.entryOf(id, donk)?.team).toBe('ikarigaoka');
  });

  it('lançamento Amity: sai da Aomori, o próximo inscrito vira capitão e um bot cobre a vaga, uma vez só', () => {
    const { repo, char, clock } = setup();
    const amity = '1526021688838324360';
    for (const id of [amity, 'dois', 'tres']) char(id, 'linha');
    const ev = repo.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    for (const who of [amity, 'dois', 'tres']) {
      expect(repo.events.join(id, who, 'aomori').ok).toBe(true);
      clock.advance(1000);
    }
    expect(repo.events.removePlayer(id, amity).ok).toBe(false); // ainda em inscrições
    repo.events.close(id);
    const antes = repo.events.lineupOf(id, 'aomori');
    const vaga = Object.entries(antes).find(([, v]) => v === amity)![0];

    expect(aplicarLancamentos(repo).join('\n')).toContain('saida-regionais-amity: fora da aomori; capitania: DOIS');
    const t = repo.events.teams(id).find((x) => x.team.id === 'aomori')!;
    expect([t.captain?.discordId, t.members.length]).toEqual(['dois', 2]);
    const depois = repo.events.lineupOf(id, 'aomori');
    expect(depois[vaga as keyof typeof depois]).toMatch(/^bot:/);
    for (const [s, v] of Object.entries(antes)) if (v === 'dois' || v === 'tres') expect(depois[s as keyof typeof depois]).toBe(v);
    const vez = repo.events.teams(id).find((x) => x.team.id === 'aomori')!.captain?.discordId;
    aplicarLancamentos(repo);
    expect(repo.events.teams(id).find((x) => x.team.id === 'aomori')!.captain?.discordId).toBe(vez);
  });

  it('lançamento Luck → Amity: ela entra na vaga dele na Ichigan, sem herdar a capitania, uma vez só', () => {
    const { repo, char, clock } = setup();
    const [luck, amity] = ['1390600102850330666', '1526021688838324360'];
    for (const id of [luck, amity, 'dois', 'gk']) char(id, id === 'gk' ? 'goleiro' : 'linha');
    const ev = repo.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    for (const who of [luck, 'dois']) {
      expect(repo.events.join(id, who, 'ichigan').ok).toBe(true);
      clock.advance(1000);
    }
    expect(repo.events.replacePlayer(id, luck, amity).ok).toBe(false); // ainda em inscrições
    repo.events.close(id);
    expect(repo.events.replacePlayer(id, luck, 'gk').ok).toBe(false); // goleiro só com goleiro
    expect(repo.events.replacePlayer(id, luck, 'dois').ok).toBe(false); // já inscrito
    expect(repo.events.replacePlayer(id, luck, 'sem-ficha').ok).toBe(false);
    const antes = repo.events.lineupOf(id, 'ichigan');
    repo.setSetting('lancamento:copia-conta-amity', '1'); // depois a vaga passou para a conta nova dela (copia-conta.test.ts)

    expect(aplicarLancamentos(repo).join('\n')).toContain('troca-regionais-luck-amity: Amity na ichigan; capitania: DOIS');
    expect(repo.events.entryOf(id, luck)).toBeNull();
    expect(repo.events.entryOf(id, amity)?.team).toBe('ichigan');
    expect(repo.events.lineupOf(id, 'ichigan')).toEqual(Object.fromEntries(Object.entries(antes).map(([s, v]) => [s, v === luck ? amity : v])));
    expect(aplicarLancamentos(repo).join('\n')).not.toContain('luck-amity');
  });

  it('lançamento Hakuho: o Raul entra na vaga de quem saiu do servidor, uma vez só', () => {
    const { repo, char, clock } = setup();
    const [saiu, raul] = ['660995414429925396', '508702039107305492'];
    for (const id of [saiu, raul, 'dois']) char(id);
    const ev = repo.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    for (const who of ['dois', saiu]) {
      expect(repo.events.join(id, who, 'hakuho').ok).toBe(true);
      clock.advance(1000);
    }
    repo.events.close(id);
    const antes = repo.events.lineupOf(id, 'hakuho');

    expect(aplicarLancamentos(repo).join('\n')).toContain('troca-regionais-hakuho-raul: Raul na hakuho; capitania: DOIS');
    expect(repo.events.entryOf(id, saiu)).toBeNull();
    expect(repo.events.entryOf(id, raul)?.team).toBe('hakuho');
    expect(repo.events.lineupOf(id, 'hakuho')).toEqual(Object.fromEntries(Object.entries(antes).map(([s, v]) => [s, v === saiu ? raul : v])));
    expect(aplicarLancamentos(repo).join('\n')).not.toContain('hakuho-raul');
  });

  it('lançamento Donk: joga a 1ª rodada da Ikarigaoka sem estatística, e só ela', () => {
    for (const jaAcabou of [false, true]) {
      const { repo, char } = setup();
      const donk = '435097463561519115';
      char(donk);
      const ev = repo.events.create({ channelId: null, registrationMin: 60 });
      const id = ev.ok ? ev.event.id : 0;
      expect(repo.events.join(id, donk, 'ikarigaoka').ok).toBe(true);
      repo.events.close(id);
      const jogos = repo.events.matches(id).filter((m) => m.home === 'ikarigaoka' || m.away === 'ikarigaoka');
      const joga = (m: EventMatch) => {
        const own = repo.events.slotOwners(m);
        const t = m.home === 'ikarigaoka' ? 'A' : 'B';
        const slot = Object.entries(own[t]).find(([, v]) => v === donk)![0];
        const lines = repo.events.linesFrom(m, [{ id: t + slot, team: t, name: 'Donk', human: donk, stats: { ...emptyLine(), goals: 2 } }] as unknown as Parameters<typeof repo.events.linesFrom>[1], new Set([donk]));
        expect(repo.events.finish(m.id, { scoreHome: 2, scoreAway: 0, lines, simulated: false }).ok).toBe(true);
      };
      const gols = () => repo.events.playerTotals(id).find((p) => p.discordId === donk)?.stats.goals ?? 0;
      if (jaAcabou) joga(jogos[0]);
      expect(aplicarLancamentos(repo).join('\n')).toContain(`donk-sem-premio-1a-rodada: ${jaAcabou ? 'jogo já encerrado' : 'marcado antes'}`);
      expect(repo.events.unranked(jogos[0].id, donk)).toBe(true);
      expect(repo.events.unranked(jogos[1].id, donk)).toBe(false);
      if (!jaAcabou) joga(jogos[0]);
      expect(gols()).toBe(0);
      expect(repo.events.match(jogos[0].id)?.scoreHome).toBe(2);
      joga(jogos[1]);
      expect(gols()).toBe(2);
    }
  });

  it('relógio local: dia da semana e hora no fuso', () => {
    expect(localClock(Date.parse('2026-12-21T10:00:00-03:00'))).toEqual({ wd: 1, hour: 10 });
    expect(localClock(Date.parse('2026-12-21T01:30:00Z'))).toEqual({ wd: 0, hour: 22 });
  });

  it('aceite: maioria de cada escola; escola só de bots está pronta', () => {
    const on = (...ids: string[]) => (id: string) => ids.includes(id);
    expect(acceptStatus([], on()).ok).toBe(true);
    expect(acceptStatus(['a'], on()).ok).toBe(false);
    expect(acceptStatus(['a'], on('a')).ok).toBe(true);
    expect(acceptStatus(['a', 'b'], on('a')).ok).toBe(false);
    expect(acceptStatus(['a', 'b', 'c', 'd', 'e'], on('a', 'b', 'c'))).toEqual({ accepted: 3, need: 3, ok: true });
  });
});

it('reinício da Activity: partida "jogando" sem sala volta a abrir; a encerrada fica como está', () => {
  const { repo, clock, char } = setup();
  char('a');
  const ev = repo.events.create({ channelId: null, registrationMin: 60 });
  const id = ev.ok ? ev.event.id : 0;
  repo.events.join(id, 'a', 'akudo');
  repo.events.close(id);
  const [presa, feita] = repo.events.matches(id);
  clock.advance(1);
  repo.events.claim(presa.id);
  repo.events.claim(feita.id);
  repo.events.finish(feita.id, { scoreHome: 2, scoreAway: 0, lines: homeWins(repo, feita), simulated: false });
  expect(repo.events.releaseOrphans()).toBe(1);
  expect(repo.events.match(presa.id)).toMatchObject({ status: 'agendada', startedAt: null });
  expect(repo.events.match(feita.id)).toMatchObject({ status: 'encerrada', scoreHome: 2 });
  expect(repo.events.claim(presa.id)).toBe(true);
  expect(repo.events.releaseOrphans() + repo.bluelock.releaseOrphans()).toBe(1);
});
