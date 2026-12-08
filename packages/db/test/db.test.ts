import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addXp, getLineage, matchXp, rollLineage, rollRarity, xpToNext } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb, totalPoints } from '../src/index';

describe('ficha no banco', () => {
  it('cria, lê e persiste entre aberturas do arquivo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-db-'));
    const file = join(dir, 'ego.db');
    try {
      const a = openDb(file);
      const c = a.createCharacter({ discordId: 'u1', name: 'Marcus', lineage: 'isagi' });
      expect(c.lineages).toEqual(['isagi']);
      expect(c.level).toBe(1);
      expect(c.loadout.length).toBe(1);
      a.close();
      const b = openDb(file);
      const again = b.getCharacter('u1');
      expect(again?.name).toBe('Marcus');
      expect(again?.lineages).toEqual(['isagi']);
      b.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('criar de novo devolve a mesma ficha', () => {
    const db = openDb(':memory:');
    const a = db.createCharacter({ discordId: 'u2', name: 'A', lineage: 'bachira' });
    const b = db.createCharacter({ discordId: 'u2', name: 'B', lineage: 'nagi' });
    expect(b.lineages).toEqual(a.lineages);
    db.close();
  });

  it('sem linhagem escolhida, sorteia uma da posição', () => {
    const db = openDb(':memory:');
    const c = db.createCharacter({ discordId: 'g1', name: 'Gol', position: 'goleiro' });
    expect(getLineage(c.lineages[0])?.position).toBe('goleiro');
    db.close();
  });

  it('XP sobe de nível, libera pontos e técnicas, respeitando os tetos', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'u3', name: 'X', lineage: 'chigiri' });
    const r = db.grantXp('u3', 20000)!;
    expect(r.after.level).toBeGreaterThan(10);
    expect(r.levelsUp).toBe(r.after.level - 1);
    const caps = getLineage('chigiri')!.caps;
    for (const k of Object.keys(caps) as (keyof typeof caps)[]) expect(r.after.attrs[k]).toBeLessThanOrEqual(Math.max(3, caps[k]));
    // pontos gastos + livres = total disponível no nível
    const spent = Object.entries(r.after.attrs).reduce((s, [, v]) => s + (v - 3), 0);
    expect(spent + r.after.freePoints).toBe(totalPoints(r.after));
    expect(r.after.loadout.length).toBeGreaterThan(1);
    db.close();
  });

  it('registra partidas e lista o histórico do jogador', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'u4', name: 'Y', lineage: 'kuon' });
    db.recordMatch({ mode: '5v5', scoreA: 2, scoreB: 1, winner: 'A', players: [{ discordId: 'u4', team: 'A', stats: { goals: 1 }, xp: 120 }] });
    const h = db.matchesOf('u4');
    expect(h.length).toBe(1);
    expect(h[0].xp).toBe(120);
    db.close();
  });
});

describe('progressão e giro', () => {
  it('curva de XP e subida de nível', () => {
    expect(xpToNext(1)).toBe(400);
    expect(xpToNext(2)).toBe(480);
    const r = addXp(1, 0, 900);
    expect(r.level).toBe(3);
    expect(r.xp).toBe(900 - 400 - 480);
  });

  it('XP da partida premia resultado e jogadas', () => {
    const base = { goals: 0, assists: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 };
    expect(matchXp(base, 'win')).toBeGreaterThan(matchXp(base, 'loss'));
    expect(matchXp({ ...base, goals: 2 }, 'loss')).toBeGreaterThan(matchXp(base, 'loss'));
  });

  it('giro respeita as chances (mítica rara) e a garantia', () => {
    let s = 7;
    const rng = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    const count: Record<string, number> = {};
    for (let i = 0; i < 20000; i++) {
      const r = rollRarity(rng, { sinceLegendary: 0, sinceMythic: 0 });
      count[r] = (count[r] ?? 0) + 1;
    }
    expect(count.comum / 20000).toBeGreaterThan(0.45);
    expect((count.mitica ?? 0) / 20000).toBeLessThan(0.01);
    expect(rollRarity(rng, { sinceLegendary: 59, sinceMythic: 0 })).toMatch(/lendaria|mitica/);
    expect(rollRarity(rng, { sinceLegendary: 0, sinceMythic: 199 })).toBe('mitica');
  });

  it('goleiro nunca recebe linhagem de linha', () => {
    let s = 3;
    const rng = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = 0; i < 300; i++) expect(rollLineage(rng, 'goleiro').lineage.position).toBe('goleiro');
  });
});
