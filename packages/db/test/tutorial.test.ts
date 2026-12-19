import { describe, expect, it } from 'vitest';
import { TUTORIAL_REWARD_DEFAULT, TUTORIAL_REWARD_MAX, TUTORIAL_TARGET_LEVEL } from '@ego/content';
import { openDb } from '../src/index';

const UID = 'tut-1';

function fresh() {
  const db = openDb(':memory:');
  db.createCharacter({ discordId: UID, name: 'Kenji', lineage: 'isagi' });
  return db;
}

const doAll = (db: ReturnType<typeof openDb>, uid = UID) => {
  for (const c of ['aula', 'perfil', 'missoes', 'arvore'] as const) db.tutorial.mark(uid, c);
};

describe('tutorial', () => {
  it('guarda a etapa e os exercícios', () => {
    const db = fresh();
    expect(db.tutorial.view(UID)).toMatchObject({ step: 0, done: 0, ready: false, claimedAt: null });
    expect(db.tutorial.mark(UID, 'perfil')).toBe(true);
    expect(db.tutorial.mark(UID, 'perfil')).toBe(false);
    db.tutorial.setStep(UID, 3);
    const v = db.tutorial.view(UID);
    expect(v.step).toBe(3);
    expect(v.done).toBe(1);
    expect(db.tutorial.setStep(UID, 99).step).toBe(4);
  });

  it('sem ficha aprovada não marca nem resgata', () => {
    const db = openDb(':memory:');
    expect(db.tutorial.mark('ninguem', 'perfil')).toBe(false);
    expect(db.tutorial.claim('ninguem').ok).toBe(false);
  });

  it('só a aula da Activity libera a recompensa', () => {
    const db = fresh();
    for (const c of ['perfil', 'missoes', 'arvore'] as const) db.tutorial.mark(UID, c);
    const r = db.tutorial.claim(UID);
    expect(r.ok).toBe(false);
    expect(db.getCharacter(UID)!.coins).toBe(0);
    db.tutorial.mark(UID, 'aula');
    expect(db.tutorial.claim(UID).ok).toBe(true);
  });

  it('ficha nova termina o tutorial no nível 3, com moedas para um giro', () => {
    const db = fresh();
    db.tutorial.mark(UID, 'aula');
    db.tutorial.claim(UID);
    const c = db.getCharacter(UID)!;
    expect(c.level).toBe(TUTORIAL_TARGET_LEVEL);
    expect(c.coins).toBe(500);
  });

  it('sabe quem já jogou na Activity (treino focado ou partida)', () => {
    const db = fresh();
    expect(db.tutorial.played(UID)).toBe(false);
    db.progress.recordDrill({ drillRef: 'x', discordId: UID, lineage: 'isagi', drill: 'rondo', level: 1, raw: 30 });
    expect(db.tutorial.played(UID)).toBe(true);
    expect(db.tutorial.view(UID).ready).toBe(false);

    const db2 = openDb(':memory:');
    db2.createCharacter({ discordId: 'u2', name: 'Rui', lineage: 'isagi' });
    db2.progress.recordMatch({ matchRef: 'm', discordId: 'u2', lineage: 'isagi', raw: 50, result: 'win', vsBots: true, difficulty: 'facil', stats: { goals: 0, assists: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 } });
    expect(db2.tutorial.played('u2')).toBe(true);
  });

  it('paga uma vez por conta: clique repetido e ficha recriada não pagam de novo', () => {
    const db = fresh();
    doAll(db);
    const xp0 = db.getCharacter(UID)!.xpTotal;
    const r = db.tutorial.claim(UID);
    expect(r.ok).toBe(true);
    const c = db.getCharacter(UID)!;
    expect(c.coins).toBe(TUTORIAL_REWARD_DEFAULT.coins);
    expect(c.xpTotal).toBe(xp0 + TUTORIAL_REWARD_DEFAULT.xp);
    expect(db.tutorial.claim(UID).ok).toBe(false);
    expect(db.getCharacter(UID)!.coins).toBe(TUTORIAL_REWARD_DEFAULT.coins);

    // recria a ficha: o tutorial continua resgatado
    db.deleteCharacter(UID);
    db.createCharacter({ discordId: UID, name: 'Kenji 2', lineage: 'isagi' });
    doAll(db);
    const again = db.tutorial.claim(UID);
    expect(again.ok).toBe(false);
    const c2 = db.getCharacter(UID)!;
    expect(c2.coins).toBe(0);
    expect(c2.xpTotal).toBe(0);
    expect(db.tutorial.view(UID).paid).toEqual(TUTORIAL_REWARD_DEFAULT);
  });

  it('recompensa configurável, com limites, incluindo Ego Shards', () => {
    const db = fresh();
    expect(db.tutorial.setReward({ xp: 50, coins: 99999999, shards: 30 })).toEqual({ xp: 50, coins: TUTORIAL_REWARD_MAX.coins, shards: 30 });
    expect(db.tutorial.setReward({ xp: -5 }).xp).toBe(0);
    db.tutorial.setReward({ xp: 50, coins: 100 });
    doAll(db);
    const r = db.tutorial.claim(UID);
    expect(r.ok && r.reward).toEqual({ xp: 50, coins: 100, shards: 30 });
    expect(db.shards(UID).balance).toBe(30);
    expect(db.getCharacter(UID)!.coins).toBe(100);
  });
});
