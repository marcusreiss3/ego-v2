// Quem vira o melhor em campo, antes (só a nota por posição) e agora (MVP_POINTS), em partidas oficiais simuladas com os
// bots das escolas. 1/3 dos jogos tem um atacante bem mais forte, como um jogador humano; metade é mais longa.
// Uso: node --import tsx scripts/sim-mvp.ts [segundos=30] [semente=0]
import { EVENT_RULES, matchNote, mvpScore, performanceScore, SCHOOL_BOTS, type EventStatLine } from '@ego/content';
import { rosterSetup, schoolBotRoster, simulateMatch } from '../src/index';

const SEC = Number(process.argv[2] ?? 30), SEED = Number(process.argv[3] ?? 0);
const teams = [...new Set(SCHOOL_BOTS.map((b) => b.school))];
type P = { slot: string; stats: EventStatLine; res: 'win' | 'draw' | 'loss'; conceded: number; antes: number; agora: number };
type G = { craque: boolean; goals: number; ps: P[] };
const games: G[] = [];
const t0 = Date.now();
for (let k = 0; Date.now() - t0 < SEC * 1000; k++) {
  const craque = k % 3 === 1;
  const lv = [5, 9, 14, 20][Math.floor(k / 3) % 4];
  const h = teams[k % teams.length], a = teams[(k + 1 + (Math.floor(k / teams.length) % (teams.length - 1))) % teams.length];
  const side = (t: string, up: number) => ({ level: lv, slots: Object.fromEntries(SCHOOL_BOTS.filter((b) => b.school === t).map((b) => [b.slot, schoolBotRoster(b, b.slot === '1' ? lv + up : lv)])) });
  const s = simulateMatch(rosterSetup(EVENT_RULES.mode, { seed: `mvp${SEED}-${k}`, home: side(h, craque ? 25 : 0), away: side(a, 0), turnsPerHalf: k % 2 ? 50 : undefined }));
  games.push({ craque, goals: s.score.A + s.score.B, ps: s.players.map((p) => {
    const f = p.team === 'A' ? s.score.A : s.score.B, c = p.team === 'A' ? s.score.B : s.score.A;
    return { slot: p.id.slice(1), stats: p.stats, res: f === c ? 'draw' : f > c ? 'win' : 'loss', conceded: c, antes: 0, agora: 0 };
  }) });
}
// campeonatos de 15 jogos: cada um é comparado com quem jogou na mesma posição
for (let i = 0; i < games.length; i += 15) {
  const ps = games.slice(i, i + 15).flatMap((g) => g.ps);
  const peers: Record<string, number[]> = {};
  for (const p of ps) (peers[p.slot] ??= []).push(performanceScore(p.stats));
  for (const p of ps) p.agora = mvpScore((p.antes = matchNote(p.slot, p.stats, p.res, peers[p.slot])), p.slot, p.stats, p.conceded);
}
const show = (name: string, gs: G[]) => {
  console.log(`\n${name}: ${gs.length} jogos`);
  for (const k of ['antes', 'agora'] as const) {
    const n: Record<string, number> = {};
    const by = { 3: [0, 0], 4: [0, 0] };
    let gk = 0;
    for (const g of gs) {
      const top = g.ps.filter((p) => performanceScore(p.stats) > 0).sort((a, b) => b[k] - a[k])[0];
      if (!top) continue;
      n[top.slot] = (n[top.slot] ?? 0) + 1;
      const max = Math.max(...g.ps.map((p) => p.stats.goals));
      if (max >= 3) { const x = by[max >= 4 ? 4 : 3]; x[0]++; if (top.stats.goals === max) x[1]++; }
      if (top.slot === 'G' && top.conceded >= 3) gk++;
    }
    const pc = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
    console.log(k, ['1', '2', '3', '4', '5', 'G'].map((s) => `${s} ${pc(n[s] ?? 0, gs.length)}`).join(' · '), `| artilheiro do jogo é o MVP: 3 gols ${pc(by[3][1], by[3][0])} (${by[3][0]}), 4+ gols ${pc(by[4][1], by[4][0])} (${by[4][0]}) | goleiro que sofreu 3+: ${gk}`);
  }
};
show('Todos', games);
show('Times parelhos', games.filter((g) => !g.craque));
show('Com um craque no ataque', games.filter((g) => g.craque));
show('6 ou mais gols', games.filter((g) => g.goals >= 6));
