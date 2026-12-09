import { STAMINA, getMode, getSchoolBot, schoolBots, staminaRegen } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { applyTurn, botTurn, cheb, createMatch, folegoRegenOf, moveCells, quickSetup, schoolBotRoster } from '../src/index';

describe('fôlego: toda ação gasta, as simples recuperam', () => {
  const fresh = () => {
    const s = createMatch(quickSetup('5v5', { seed: 'folego', plain: true }));
    const p = s.players.find((x) => x.id === s.actor)!;
    p.folego = 50;
    return { s, p };
  };

  it('parado sem fazer nada descansa; marcar recupera um pouco', () => {
    const { s, p } = fresh();
    const regen = folegoRegenOf(p);
    applyTurn(s, { move: null, action: { kind: 'nada' } });
    expect(p.folego).toBe(50 + regen + STAMINA.restBonus);
  });

  it('andar custa por casa (a primeira é de graça)', () => {
    const { s, p } = fresh();
    const regen = folegoRegenOf(p);
    const far = moveCells(s, p.id).sort((a, b) => cheb(b, p.pos) - cheb(a, p.pos))[0];
    const cells = cheb(far, p.pos);
    applyTurn(s, { move: far, action: { kind: 'nada' } });
    expect(p.folego).toBe(50 + regen - Math.max(0, cells - STAMINA.freeCells));
  });

  it('o extra de recuperação (equipamento, talentos, traços) tem teto', () => {
    const s = createMatch(quickSetup('5v5', { seed: 'teto', plain: true }));
    const p = s.players[0];
    p.gearFx = { folegoRegen: 15 };
    expect(folegoRegenOf(p)).toBe(staminaRegen(p.attrs.fisico) + STAMINA.regenExtraCap);
  });
});

describe('IA: cada bot segura a própria posição', () => {
  it('o time fica espalhado e só um pressiona a bola', () => {
    let spread = 0;
    let near = 0;
    let n = 0;
    for (let i = 0; i < 6; i++) {
      const s = createMatch(quickSetup('6v6', { seed: `forma-${i}`, level: 20 }));
      for (let t = 0; t < 300 && !s.finished; t++) {
        applyTurn(s, botTurn(s));
        for (const team of ['A', 'B'] as const) {
          const ps = s.players.filter((p) => p.team === team && !p.keeper);
          let d = 0;
          let k = 0;
          for (const a of ps) for (const b of ps) if (a !== b) (d += cheb(a.pos, b.pos), k++);
          spread += d / k;
          near += ps.filter((p) => cheb(p.pos, s.ball.pos) <= 2).length;
          n++;
        }
      }
    }
    // antes do ajuste: distância média ~3,9 e ~1,7 jogador perto da bola por time
    expect(spread / n).toBeGreaterThan(4.3);
    expect(near / n).toBeLessThan(1.5);
  });

  it('zagueiro não passa do meio-campo e atacante não volta para a própria área', () => {
    const m = getMode('6v6');
    const s = createMatch(quickSetup('6v6', { seed: 'faixa', level: 20 }));
    let zagAhead = 0;
    let ataBack = 0;
    let n = 0;
    for (let t = 0; t < 400 && !s.finished; t++) {
      applyTurn(s, botTurn(s));
      for (const p of s.players) {
        const u = p.team === 'A' ? p.pos.x : m.width - 1 - p.pos.x;
        if (p.id.endsWith('5') && s.ball.holder !== p.id) (zagAhead += u > Math.floor(m.width / 2) + 2 ? 1 : 0), n++;
        if (p.id.endsWith('1') && s.ball.holder !== p.id) ataBack += u < 3 ? 1 : 0;
      }
    }
    expect(zagAhead / n).toBeLessThan(0.1);
    expect(ataBack / n).toBeLessThan(0.05);
  });
});

describe('bots das escolas', () => {
  it('6 por escola, um por posição, com ficha própria', () => {
    expect(schoolBots('akudo').map((b) => b.slot).sort()).toEqual(['1', '2', '3', '4', '5', 'G']);
    const r = schoolBotRoster(getSchoolBot('akudo-1')!, 20);
    expect(r.name).toBe('Hiroki - ATA (BOT)');
    expect(r.lineages).toEqual(['barou']);
    expect(r.traits).toEqual(['faro_de_gol']);
    expect(r.attrs.finalizacao).toBeGreaterThan(r.attrs.defesa);
    expect(schoolBotRoster(getSchoolBot('akudo-5')!, 20).attrs.defesa).toBeGreaterThan(schoolBotRoster(getSchoolBot('akudo-5')!, 20).attrs.finalizacao);
  });
});
