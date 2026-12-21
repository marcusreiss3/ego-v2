// Usos dos materiais (lapidar, fundir, cristal), marcos de maestria, Ressonância e área.
import { applyPolish, canPolish, fuseInto, itemChanges, itemStats, MATERIAL_INFO, MATERIAL_LABEL, MAX_PLUS, MAX_RESONANCE, nextPolishGain, nextUpgradeGain, rollItem, upgradeHint, type Item } from '@ego/content';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, openDb } from '../src/index';

function setup() {
  const db = openDb(':memory:');
  db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
  return db;
}
const peca = (p: Partial<Item> = {}): Item => ({ ...rollItem(() => 0.5, 'faixa', 'rara'), quality: 0, secondaries: [{ k: 'folegoRegen', v: 1 }], plus: 0, fails: 0, ...p });
const match = (db: ReturnType<typeof setup>, ref: string, difficulty: 'normal' | 'dificil') =>
  db.progress.recordMatch({ matchRef: ref, discordId: 'u', lineage: 'isagi', raw: 100, result: 'win', vsBots: true, difficulty, stats: { goals: 0, assists: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 } });

describe('materiais', () => {
  it('todo material tem uso explicado', () => {
    for (const m of Object.keys(MATERIAL_LABEL) as (keyof typeof MATERIAL_INFO)[]) expect(MATERIAL_INFO[m].use.length).toBeGreaterThan(5);
  });

  it('lapidar gasta a essência da raridade; a mítica vai direto a 100%', () => {
    const db = setup();
    const it = peca();
    db.grant('u', { coins: 1000, materials: { essencia_rara: 1, essencia_epica: 9, essencia_mitica: 1 }, items: [it] }, 't');
    const r = db.polish('u', it.id);
    expect(r.ok && r.item!.quality).toBe(10);
    expect(db.getCharacter('u')!.coins).toBe(940);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(0);
    expect(db.polish('u', it.id).ok).toBe(false); // épica não serve em peça rara
    const m = db.polish('u', it.id, true);
    expect(m.ok && m.item!.quality).toBe(100);
    expect(db.polish('u', it.id, true).ok).toBe(false);
    db.close();
  });

  it('peça sem secundário que cresce não gasta essência à toa', () => {
    const db = setup();
    const it = peca({ secondaries: [{ k: 'attr', attr: 'passe', v: 1 }] });
    db.grant('u', { coins: 1000, materials: { essencia_rara: 3 }, items: [it] }, 't');
    expect(canPolish(it)).toBe(false);
    expect(db.polish('u', it.id).ok).toBe(false);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(3);
    db.close();
  });

  it('5 essências iguais viram 1 da seguinte; mítica e outros materiais não fundem', () => {
    const db = setup();
    db.grant('u', { materials: { essencia_lendaria: 6, travas: 50, essencia_mitica: 5 } }, 't');
    expect(db.fuseEssence('u', 'essencia_lendaria').ok).toBe(true);
    expect(db.getCharacter('u')!.materials).toMatchObject({ essencia_lendaria: 1, essencia_mitica: 6 });
    for (const m of ['essencia_lendaria', 'travas', 'essencia_mitica', 'constructor'] as const) expect(db.fuseEssence('u', m as never).ok).toBe(false);
    expect(fuseInto('essencia_comum')).toBe('essencia_rara');
    db.close();
  });

  it('cristal garante o nível que pode falhar e não é gasto no que já é garantido', () => {
    const db = setup();
    const it = peca({ plus: 4 });
    db.grant('u', { coins: 9999, materials: { tecido: 500, ascensao: 1 }, items: [it] }, 't');
    expect(db.upgrade('u', it.id, () => 0.99, true).ok).toBe(false);
    expect(db.upgrade('u', it.id, () => 0.99).ok).toBe(true);
    const r = db.upgrade('u', it.id, () => 0.999, true);
    expect(r.ok && r.success && r.item!.plus).toBe(6);
    expect(db.getCharacter('u')!.materials.ascensao).toBe(0);
    expect(db.upgrade('u', it.id, () => 0.99, true).ok).toBe(false);
    db.close();
  });

  it('a prévia do próximo ganho bate com a peça de verdade, em qualquer nível e qualidade', () => {
    for (const k of ['folegoRegen', 'fluxoGanho', 'sprintCusto'] as const)
      for (let plus = 0; plus < MAX_PLUS; plus++)
        for (let quality = 0; quality <= 100; quality += 5) {
          const it = peca({ plus, quality, secondaries: [{ k, v: k === 'sprintCusto' ? -1 : k === 'fluxoGanho' ? 5 : 1 }] });
          const g = nextUpgradeGain(it)!;
          expect(itemChanges(it, { ...it, plus: g.at })).toEqual(g.changes);
          if (g.at > plus + 1) expect(itemStats({ ...it, plus: g.at - 1 })).toEqual(itemStats(it));
          const p = nextPolishGain(it);
          if (p) expect(itemChanges(it, { ...it, quality: p.at })).toEqual(p.changes);
          else expect(itemChanges(it, applyPolish(it, true))).toEqual([]);
        }
    expect(upgradeHint(peca())).toContain('Próximo ganho no +5');
  });
});

describe('maestria, Ressonância e área', () => {
  it('banco antigo: ganha a coluna, o lançamento paga o marco de antes uma vez e abre a área de quem disputou Regionais', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'ego-')), 'a.db');
    let db = openDb(file);
    for (const id of ['u', 'v']) db.createCharacter({ discordId: id, name: id, lineage: 'isagi' });
    db.close();
    const raw = new DatabaseSync(file);
    raw.exec('ALTER TABLE mastery_reward DROP COLUMN paid_at');
    raw.exec("INSERT INTO mastery_reward (discord_id, lineage, reward_id, unlocked_at) VALUES ('u', 'isagi', 'm5_moldura', 1)");
    const cols = (raw.prepare('PRAGMA table_info(event)').all() as { name: string; type: string; notnull: number; dflt_value: unknown; pk: number }[]).filter((c) => c.notnull && c.dflt_value === null && !c.pk);
    const val = (c: { name: string; type: string }) => (c.name === 'status' ? "'encerrado'" : c.type === 'INTEGER' ? '1' : "'{}'");
    raw.exec(`INSERT INTO event (id, ${cols.map((c) => c.name).join(', ')}) VALUES (1, ${cols.map(val).join(', ')})`);
    raw.exec("INSERT INTO event_entry (event_id, discord_id, team, joined_at) VALUES (1, 'v', 'akudo', 1)");
    raw.close();
    db = openDb(file);
    expect(aplicarLancamentos(db).join()).toContain('1 marco(s) de maestria pagos, 1 jogador(es)');
    aplicarLancamentos(db);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(3);
    expect([db.getCharacter('u')!.area, db.getCharacter('v')!.area]).toEqual(['regional', 'bluelock']);
    db.close();
  });

  it('marco novo paga os materiais na hora e o lançamento não repete', () => {
    const db = setup();
    db.progress.mastery.award('u', 'isagi', 2000, 'match', 'a', 't');
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(3);
    expect(db.progress.mastery.payOldRewards()).toBe(0);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(3);
    aplicarLancamentos(db);
    aplicarLancamentos(db);
    expect(db.getCharacter('u')!.materials.essencia_rara).toBe(3);
    db.close();
  });

  it('repetida rende essência e acelera a maestria, sem passar do teto do dia', () => {
    const db = setup();
    db.grant('u', { coins: 100_000 }, 't');
    let essencias = 0;
    for (let i = 0; i < 20; i++) {
      const r = db.spin('u', 10);
      if (r.ok) essencias += r.results.filter((x) => x.essence).length;
    }
    const c = db.getCharacter('u')!;
    expect(essencias).toBeGreaterThan(0);
    expect(Object.values(c.materials).reduce((a, b) => a + b, 0)).toBe(essencias);
    c.owned.isagi = 1 + MAX_RESONANCE;
    db.saveCharacter(c);
    expect(db.progress.mastery.award('u', 'isagi', 100, 'match', 'r', 't').gain).toBe(125);
    expect(db.progress.mastery.award('u', 'isagi', 9000, 'match', 'r2', 't').gain).toBe(1375);
    db.close();
  });

  it('missão Competitiva: no Regional o Normal vale; no Blue Lock só o Difícil', () => {
    const semana = (db: ReturnType<typeof setup>) => db.progress.missions.view('u').weekly.missions.find((m) => m.missionId === 'w_competitiva')!.progress;
    const a = setup();
    match(a, '1', 'normal');
    expect(semana(a)).toBe(1);
    a.close();
    const b = setup();
    expect(b.reachArea('u', 'bluelock')).toBe(true);
    match(b, '1', 'normal');
    expect(semana(b)).toBe(0);
    match(b, '2', 'dificil');
    expect(semana(b)).toBe(1);
    b.close();
  });

  it('a área só sobe', () => {
    const db = setup();
    db.setArea('u', 'liganeo');
    expect(db.reachArea('u', 'bluelock')).toBe(false);
    expect(db.getCharacter('u')!.area).toBe('liganeo');
    db.close();
  });
});
