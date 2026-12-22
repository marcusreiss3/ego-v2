// Medidas do Blue Lock: pega-pega e Prova dos 100 por função, e a tabela de desempenho por função em cada campo
// (BL_NOTE_BASE em packages/content/src/bluelock.ts). Uso: node --import tsx scripts/sim-bluelock.ts [partidas]
import { BL_FORMAT, blBotIds, fitLineup, getBlBot, lineMode, performanceScore, PROVA_DRILLS, slotAs6v6, type BlRole } from '@ego/content';
import { createPega, createProva, pegaPlaces, pegaRanking, provaAuto, provaScore, rosterSetup, schoolBotRoster, simulateFormat, simulatePega } from '../src/index';

const N = Number(process.argv[2] ?? 300);
const ROLES: BlRole[] = ['1', '2', '3', '4', '5', 'G'];
const pick = (r: BlRole, i: number) => getBlBot(blBotIds(r, 8, new Set())[i % 8])!;

const place: Record<string, number[]> = {};
const surv: Record<string, number> = {};
for (let k = 0; k < N; k++) {
  const lv = [5, 8, 12, 18][k % 4];
  const es = ROLES.flatMap((r) => [0, 1].map((j) => ({ id: `${r}-${j}`, name: r, attrs: schoolBotRoster(pick(r, k + j * 3), lv).attrs })));
  pegaPlaces(simulatePega(createPega('tempo', es, `a${k}`))).forEach(({ p, place: n }) => (place[p.name] ??= []).push(n));
  const w = pegaRanking(simulatePega(createPega('sobrevive', es, `b${k}`)))[0];
  surv[w.name] = (surv[w.name] ?? 0) + 1;
}
console.log('pega, colocação média:', Object.fromEntries(ROLES.map((r) => [r, (place[r].reduce((a, b) => a + b, 0) / place[r].length).toFixed(1)])), 'vence a sobrevivência:', Object.fromEntries(ROLES.map((r) => [r, `${Math.round(((surv[r] ?? 0) / N) * 100)}%`])));

for (const lv of [5, 10, 15, 25]) {
  const row = ROLES.map((r) => PROVA_DRILLS[r].map((d) => {
    const xs = Array.from({ length: 80 }, (_, k) => provaAuto(createProva(d, schoolBotRoster(pick(r, k), lv).attrs, {}, undefined, `p${k}${d}`)));
    const done = xs.filter((x) => x.points >= 100);
    return `${d} ${Math.round((done.length / xs.length) * 100)}% em ${done.length ? Math.round(done.reduce((n, x) => n + x.attempt, 0) / done.length) : '-'} (nota ${Math.round(xs.reduce((n, x) => n + provaScore({ points: x.points, attempts: x.attempt }), 0) / xs.length)})`;
  }).join(' / '));
  console.log(`prova nível ${lv}:`, row.join(' | '));
}

const base: Record<string, Record<string, number[]>> = {};
let ties = 0, games = 0;
const run = (key: string, size: number, f: keyof typeof BL_FORMAT) => {
  const t: Record<string, number[]> = {};
  for (let k = 0; k < N; k++) {
    const lv = [6, 9, 13, 18][k % 4];
    const side = (o: number) => {
      const roles: BlRole[] = size === 5 ? ['1', '2', '3', '4', '5'] : (['1', '2', '3', '4', '5'] as BlRole[]).sort((a, b) => Math.sin(k * 7 + o + a.charCodeAt(0)) - Math.sin(k * 7 + o + b.charCodeAt(0))).slice(0, size);
      const line = fitLineup(roles.map((role, i) => ({ role, bot: pick(role, k + i + o) })));
      return { level: lv, slots: { G: schoolBotRoster(pick('G', k + o), lv), ...Object.fromEntries(Object.entries(line).map(([s, x]) => [s, schoolBotRoster(x.bot, lv)])) } };
    };
    const s = simulateFormat(rosterSetup(lineMode(size), { seed: `${key}${k}`, home: side(0), away: side(3) }), BL_FORMAT[f]);
    games++;
    if (s.score.A === s.score.B) ties++;
    for (const p of s.players) (t[slotAs6v6(size, p.id.slice(1))] ??= []).push(performanceScore(p.stats as never));
  }
  base[key] = Object.fromEntries(Object.entries(t).map(([r, xs]) => {
    xs.sort((a, b) => a - b);
    return [r, Array.from({ length: 10 }, (_, i) => Math.round(xs[Math.floor(((i + 0.5) / 10) * xs.length)] * 10) / 10)];
  }));
  console.log(key, `empates ${Math.round((ties / games) * 100)}%`);
  ties = games = 0;
};
run('curta5', 5, 's1');
run('curta3', 3, 's3');
for (const n of [2, 3, 4]) run(`rivais${n}`, n, 'rivais');
console.log(JSON.stringify(base));
