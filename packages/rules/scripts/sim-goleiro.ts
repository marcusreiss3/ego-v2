// Os bots chutam contra um goleiro forte? `node --import tsx scripts/sim-goleiro.ts [partidas] [modo]` (em packages/rules).
// O time A ataca o goleiro B com o reflexo dado; mede só os turnos do portador A em posição de chute.

import { getTechnique, type ModeId } from '@ego/content';
import { applyTurn, botTurn, createMatch, getPlayer, goalDistance, modeOf, quickSetup, type Difficulty } from '../src/index';

const n = Number(process.argv[2] ?? 60);
for (const mode of ['3v3', '5v5', '6v6'] as ModeId[])
  for (const difficulty of ['facil', 'normal', 'infernal'] as Difficulty[])
    for (const reflexo of [0, 14, 18, 24]) {
      let near = 0, nearShots = 0, far = 0, farShots = 0, goals = 0, shots = 0;
      for (let i = 0; i < n; i++) {
        const s = createMatch(quickSetup(mode, { seed: `gk-${mode}-${i}`, difficulty }));
        const k = s.players.find((p) => p.keeper && p.team === 'B')!;
        if (reflexo) k.attrs.reflexo = reflexo;
        for (let g = 0; g < 600 && !s.finished; g++) {
          const p = getPlayer(s, s.actor);
          const has = s.ball.holder === p.id && p.team === 'A' && !p.keeper;
          const d = goalDistance(p.pos, p.team, modeOf(s));
          const input = botTurn(s);
          if (has && d <= modeOf(s).shotMax) {
            const a = input.action;
            const shot = a.kind === 'chute' || (a.kind === 'tecnica' && getTechnique(a.tech)?.base === 'chute');
            if (d <= 3) (near++, (nearShots += +shot));
            else (far++, (farShots += +shot));
          }
          applyTurn(s, input);
        }
        goals += s.score.A;
        for (const p of s.players) if (p.team === 'A') shots += p.stats.shots;
      }
      const pct = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`.padStart(4);
      console.log(`${mode} ${difficulty.padEnd(8)} reflexo ${String(reflexo || 'bot').padEnd(3)} | perto (<=3): ${pct(nearShots, near)} de ${near} | longe: ${pct(farShots, far)} de ${far} | chutes/jogo ${(shots / n).toFixed(1)} | gols/jogo ${(goals / n).toFixed(2)}`);
    }
