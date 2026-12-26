// A chance mostrada na tela tem que ser a da rolagem: passivas, traços, equipamento, técnicas, apoio e Fluxo contam.
import { getTechnique, TRAITS } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { applyTurn, atRoll, botTurn, createMatch, dribbleChance, getPlayer, passChance, quickSetup, sanitizeTurn, shotChance, tackleChance, techDribble, type PlayerState } from '../src/index';

const lerGoleiro = (k: PlayerState, p: PlayerState) => Math.max(0.2, Math.min(0.5, 0.33 + (k.attrs.reflexo - p.attrs.finalizacao) * 0.02));

describe('chance na tela', () => {
  it('é a mesma da rolagem em partidas inteiras de bots com linhagem, traço e equipamento', () => {
    const soma = { chute: { n: 0, previsto: 0, certo: 0 }, passe: { n: 0, previsto: 0, certo: 0 } };
    let duelos = 0, tecnicas = 0;
    for (let i = 0; i < 40; i++) {
      const s = createMatch(quickSetup((['5v5', '6v6'] as const)[i % 2], { seed: `chance${i}`, level: 35, rarity: (['epica', 'lendaria', 'mitica'] as const)[i % 3] }));
      s.players.forEach((p, k) => {
        p.traits = [TRAITS[(i + k) % TRAITS.length].id, TRAITS[(i * 3 + k * 7) % TRAITS.length].id];
        p.gear = { drible: k % 3, defesa: (k + 1) % 3, finalizacao: 1, passe: 1 };
      });
      while (!s.finished) {
        const input = sanitizeTurn(s, botTurn(s));
        const a = input.action;
        const def = a.kind === 'tecnica' ? getTechnique(a.tech)! : null;
        const jogada = a.kind === 'tecnica' ? def!.base : a.kind;
        const alvo = 'target' in a && a.target ? getPlayer(s, a.target) : null;
        const tech = a.kind === 'tecnica' ? { id: a.tech, target: a.target, cell: a.cell } : undefined;
        const { s: c, p } = atRoll(s, input, tech);
        let chance: number | null = null;
        const goleiro = c.players.find((x) => x.keeper && x.team !== p.team)!;
        if (alvo && jogada === 'drible') chance = dribbleChance(c, p, alvo.id, a.kind === 'drible' ? a.type : techDribble(c, p, getPlayer(c, alvo.id))!);
        if (alvo && jogada === 'desarme') chance = tackleChance(c, p, alvo.id);
        if (jogada === 'chute') chance = shotChance(c, p, (a as { zone: 1 }).zone ?? 1, false, lerGoleiro(goleiro, p));
        if (alvo && jogada === 'passe' && !(a.kind === 'passe' && a.style === 'alto')) { const r = getPlayer(c, alvo.id); chance = passChance(c, p, r.pos, 'rasteiro', r); }
        // reação armada é segredo do adversário: a tela não conta com ela
        const surpresa = c.players.some((x) => x.team !== p.team && x.armed);
        const gols = s.score[p.team], certos = getPlayer(s, p.id).stats.passesOk;
        const r = applyTurn(s, input);
        if (chance === null || surpresa) continue;
        if (def) tecnicas++;
        if (jogada === 'chute') { soma.chute.n++; soma.chute.previsto += chance; soma.chute.certo += s.score[p.team] - gols; }
        else if (jogada === 'passe') { soma.passe.n++; soma.passe.previsto += chance; soma.passe.certo += getPlayer(s, p.id).stats.passesOk - certos; }
        else {
          const roll = r.events.find((e) => e.t === 'roll' && e.roll.who === p.id);
          if (roll?.t !== 'roll') throw new Error('sem rolagem');
          duelos++;
          // com rerrolagem a tela conta a segunda tentativa; a rolagem mostra só a primeira
          expect(chance, JSON.stringify(input)).toBeGreaterThanOrEqual(roll.roll.chance - 1e-9);
          expect(chance, JSON.stringify(input)).toBeLessThanOrEqual(roll.roll.chance * 1.0976 + 1e-9);
        }
      }
    }
    expect(duelos).toBeGreaterThan(100);
    expect(tecnicas).toBeGreaterThan(100);
    for (const [nome, x] of Object.entries(soma)) {
      expect(x.n, nome).toBeGreaterThan(80);
      // média prevista dentro de ~3,5 desvios da taxa real
      const p = x.previsto / x.n;
      expect(Math.abs(p - x.certo / x.n), `${nome}: previsto ${p.toFixed(3)}, real ${(x.certo / x.n).toFixed(3)} em ${x.n}`).toBeLessThan(3.5 * Math.sqrt((p * (1 - p)) / x.n));
      if (process.env.VER) console.log(nome, x.n, p.toFixed(3), (x.certo / x.n).toFixed(3));
    }
  }, 40_000);
});
