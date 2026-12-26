import { dailyMissions, getLineage, SPIN_COST, SPIN10_COST, xpForLevel } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { capsOf, dayKey, openDb, respecCost } from '../src/index';

function setup(lin = 'isagi') {
  const db = openDb(':memory:');
  db.createCharacter({ discordId: 'u', name: 'U', lineage: lin });
  return db;
}

describe('atributos na mão', () => {
  it('gastar respeita pontos livres e teto, e desliga o automático', () => {
    const db = setup();
    db.grantXp('u', 1500);
    const c0 = db.resetAttrs('u');
    expect(c0.ok).toBe(true);
    const free = db.getCharacter('u')!.freePoints;
    const r = db.spendPoints('u', 'finalizacao', 1);
    expect(r.ok).toBe(true);
    const c = db.getCharacter('u')!;
    expect(c.freePoints).toBe(free - 1);
    expect(c.autoAttrs).toBe(false);
    expect(db.spendPoints('u', 'finalizacao', 999).ok).toBe(free > 1);
    expect(db.getCharacter('u')!.attrs.finalizacao).toBeLessThanOrEqual(capsOf(c).finalizacao);
    db.close();
  });

  it('com o automático desligado, subir de nível guarda os pontos', () => {
    const db = setup();
    db.setAutoAttrs('u', false);
    const before = db.getCharacter('u')!.freePoints;
    db.grantXp('u', 2000);
    expect(db.getCharacter('u')!.freePoints).toBeGreaterThan(before);
    db.close();
  });

  it('redistribuir é grátis até o nível 10 e cobra depois', () => {
    expect(respecCost(10)).toBe(0);
    expect(respecCost(11)).toBeGreaterThan(0);
  });
});

describe('giro e linhagens', () => {
  it('giro cobra moedas, guarda na coleção e respeita a posição', () => {
    const db = setup();
    expect(db.spin('u', 1).ok).toBe(false);
    db.grant('u', { coins: SPIN_COST + SPIN10_COST }, 'teste');
    const one = db.spin('u', 1);
    expect(one.ok).toBe(true);
    const ten = db.spin('u', 10);
    expect(ten.ok && ten.results.length).toBe(10);
    const c = db.getCharacter('u')!;
    expect(c.coins).toBe(0);
    for (const id of Object.keys(c.owned)) expect(getLineage(id)?.position).toBe('linha');
    db.close();
  });

  it('2ª linhagem só no nível 10; secundária dá +1 no teto da especialidade', () => {
    const db = setup('isagi');
    db.setAutoTree('u', false); // sem talentos de teto, para medir só o +1 da secundária
    db.grant('u', { coins: SPIN10_COST * 3 }, 'teste');
    for (let i = 0; i < 3; i++) db.spin('u', 10);
    const other = Object.keys(db.getCharacter('u')!.owned).find((id) => id !== 'isagi')!;
    expect(db.setLineage('u', 1, other).ok).toBe(false);
    db.grantXp('u', xpForLevel(10));
    expect(db.getCharacter('u')!.level).toBeGreaterThanOrEqual(10);
    const r = db.setLineage('u', 1, other);
    expect(r.ok).toBe(true);
    const c = db.getCharacter('u')!;
    expect(c.lineages).toEqual(['isagi', other]);
    const spec = getLineage(other)!.specialty;
    expect(capsOf(c)[spec]).toBe(Math.min(20, getLineage('isagi')!.caps[spec] + 1));
    db.close();
  });

  it('não pode pôr linhagem que não tem', () => {
    const db = setup();
    expect(db.setLineage('u', 0, 'sae').ok).toBe(false);
    db.close();
  });
});

describe('missões e check-in', () => {
  it('missões do dia são fixas (narrativa, treinamento e campo)', () => {
    const ms = dailyMissions(dayKey(), 'u', 'linha');
    expect(ms.length).toBe(3);
    expect(ms.map((m) => m.category)).toEqual(['narrativa', 'treinamento', 'campo']);
    expect(dailyMissions(dayKey(), 'u', 'linha')).toEqual(ms);
  });

  it('check-in uma vez por dia', () => {
    const db = setup();
    expect(db.checkin('u').ok).toBe(true);
    expect(db.checkin('u').ok).toBe(false);
    db.close();
  });
});

describe('ranking e configurações', () => {
  it('ranking por nível, vitórias, gols e assistências', () => {
    const db = openDb(':memory:');
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'kuon' });
    db.createCharacter({ discordId: 'b', name: 'B', lineage: 'kuon' });
    db.grantXp('b', 1000);
    db.recordMatch({ mode: '3v3', scoreA: 1, scoreB: 0, winner: 'A', players: [{ discordId: 'a', team: 'A', stats: { goals: 1 }, xp: 1 }, { discordId: 'b', team: 'B', stats: { goals: 0, assists: 1 }, xp: 1 }] });
    db.recordMatch({ mode: '3v3', scoreA: 2, scoreB: 3, winner: 'B', players: [{ discordId: 'b', team: 'A', stats: { goals: 0, assists: 2 }, xp: 1 }] });
    expect(db.ranking('nivel')[0].discordId).toBe('b');
    expect(db.ranking('vitorias')[0]).toMatchObject({ discordId: 'a', value: 1 });
    expect(db.ranking('gols')[0]).toMatchObject({ discordId: 'a', value: 1 });
    expect(db.ranking('assistencias').map((r) => [r.discordId, r.value])).toEqual([['b', 3], ['a', 0]]);
    db.setSetting('x', '1');
    expect(db.getSetting('x')).toBe('1');
    db.close();
  });
});

describe('árvore e montagem', () => {
  it('ficha nova já tem a 1ª técnica; compra na mão desliga o automático', async () => {
    const { findNode, techPointsFree, getLineage: gl } = await import('@ego/content');
    const db = setup('bachira');
    const c0 = db.getCharacter('u')!;
    expect(c0.loadout.length).toBe(1);
    expect(c0.tree.length).toBe(1);
    db.grantXp('u', 1200);
    db.setAutoTree('u', false);
    const c1 = db.getCharacter('u')!;
    const node = gl('bachira')!.tree.find((n) => !c1.tree.includes(n.id) && (!n.requires || c1.tree.includes(n.requires)) && n.type !== 'despertar' && n.cost <= techPointsFree(c1));
    if (node) {
      const r = db.buyNode('u', node.id);
      expect(r.ok).toBe(true);
      expect(db.getCharacter('u')!.tree).toContain(node.id);
      expect(findNode(node.id)).not.toBeNull();
    }
    expect(db.buyNode('u', 'nao-existe').ok).toBe(false);
    db.close();
  });

  it('nó com requisito e Despertar antes do 20 são recusados', () => {
    const db = setup('isagi');
    db.setAutoTree('u', false);
    const c = db.getCharacter('u')!;
    const evo = c.tree[0].replace('#n', '#e2');
    expect(db.buyNode('u', evo).ok).toBe(false);
    expect(db.buyNode('u', 'isagi.despertar#n').ok).toBe(false);
    db.close();
  });

  it('montagem respeita espaços e técnicas liberadas; refazer devolve os pontos', () => {
    const db = setup('isagi');
    const c = db.getCharacter('u')!;
    expect(db.setLoadout('u', ['sae.x']).ok).toBe(false);
    expect(db.setLoadout('u', [c.loadout[0], c.loadout[0]]).ok).toBe(false);
    expect(db.setLoadout('u', []).ok).toBe(true);
    expect(db.resetTree('u').ok).toBe(true);
    expect(db.getCharacter('u')!.tree.length).toBe(0);
    db.close();
  });

  it('trocar uma linhagem mantém na montagem as técnicas das que continuam nos espaços', () => {
    const db = setup('barou');
    db.grantXp('u', xpForLevel(30));
    const c = db.getCharacter('u')!;
    c.owned = { barou: 1, bachira: 1, isagi: 1, aiku: 1 };
    c.coins = 100_000;
    db.saveCharacter(c);
    expect(db.setLineage('u', 1, 'bachira').ok).toBe(true);
    expect(db.setLineage('u', 2, 'isagi').ok).toBe(true);
    expect(db.resetTree('u').ok).toBe(true);
    for (const l of ['barou', 'bachira', 'isagi']) for (const n of getLineage(l)!.tree.filter((x) => x.type === 'tecnica')) db.buyNode('u', n.id);
    const sub = getLineage('bachira')!.techniques[0].id;
    const doIsagi = getLineage('isagi')!.techniques[0].id;
    expect(db.setLoadout('u', [sub, doIsagi, 'barou.avanco']).ok).toBe(true);
    // o Isagi sai: a técnica dele sai junto; a do Bachira e a ordem escolhida ficam
    expect(db.setLineage('u', 2, 'aiku').ok).toBe(true);
    const depois = db.getCharacter('u')!.loadout;
    expect(depois.slice(0, 2)).toEqual([sub, 'barou.avanco']);
    expect(depois).not.toContain(doIsagi);
    db.close();
  });

  it('login do site: token de uso único vira sessão', () => {
    const db = setup();
    const t = db.createLoginToken('u');
    const s = db.consumeLoginToken(t);
    expect(s?.discordId).toBe('u');
    expect(db.consumeLoginToken(t)).toBeNull();
    expect(db.sessionUser(s!.session)).toBe('u');
    db.deleteSession(s!.session);
    expect(db.sessionUser(s!.session)).toBeNull();
    db.close();
  });
});
