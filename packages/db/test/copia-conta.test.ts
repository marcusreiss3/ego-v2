import { describe, expect, it } from 'vitest';
import { rollItem } from '@ego/content';
import { aplicarLancamentos, openDb, type Repo } from '../src/index';

const [DE, PARA] = ['1526021688838324360', '1569822965921488897'];

function aprovado(db: Repo, uid: string) {
  const d = db.fichas.createDraft(uid);
  Object.assign(d, { name: 'Amity', age: 15, sex: 'feminino', lineage: 'isagi', trait: 'artilheiro', appearance: { character: 'Itoshi Rin', work: 'Blue Lock' }, appearanceConfirmed: true, step: 'revisao', reviewing: true });
  db.fichas.saveDraft(d);
  db.fichas.setDraftImage(uid, { data: new Uint8Array([1, 2, 3]), name: 'a.png' });
  const s = db.fichas.submit(uid);
  if (!s.ok || !db.fichas.approve(s.ficha.id, 'staff').ok) throw new Error('ficha');
}

describe('cópia de conta', () => {
  it('lançamento Amity: tudo vai para a conta nova, a antiga não muda e a vaga nos Regionais passa, uma vez só', () => {
    const db = openDb(':memory:');
    aprovado(db, DE);
    db.createCharacter({ discordId: 'dois', name: 'Dois', lineage: 'isagi' });
    db.grantXp(DE, 5000);
    const item = rollItem(Math.random, 'chuteira', 'rara', 1);
    db.grant(DE, { coins: 1234, items: [item] }, 'teste');
    db.equip(DE, item.id);
    db.grantShards(DE, 777, 'teste');
    db.premium.grant(DE, 'moldura-prisma', 'staff');
    db.premium.equip(DE, 'moldura-prisma');
    const missoes = db.progress.missions.view(DE);
    const ev = db.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    for (const who of ['dois', DE]) expect(db.events.join(id, who, 'ichigan').ok).toBe(true);
    db.events.close(id);
    const log = aplicarLancamentos(db).join('\n');
    expect(log).toMatch(/copia-conta-amity: nível \d+, \d+ item\(ns\), \d+ moedas e \d+ Ego Shards copiados; vaga na ichigan passada/);

    const [a, b] = [db.getCharacter(DE)!, db.getCharacter(PARA)!];
    const semIds = (c: typeof a) => ({ ...c, discordId: '', equipped: Object.keys(c.equipped), updatedAt: 0 });
    expect(semIds(b)).toEqual(semIds(a));
    const [ia, ib] = [db.equippedItems(DE), db.equippedItems(PARA)];
    expect(ib.map((i) => ({ ...i, id: '' }))).toEqual(ia.map((i) => ({ ...i, id: '' })));
    expect(ib.length).toBeGreaterThan(0);
    expect(ib[0].id).not.toBe(ia[0].id);
    expect(db.shards(PARA).balance).toBe(db.shards(DE).balance);
    expect(db.shards(DE).balance).toBeGreaterThanOrEqual(777);
    expect(db.premium.equipped(PARA)).toEqual(db.premium.equipped(DE));
    expect(db.progress.missions.view(PARA)).toEqual(db.progress.missions.view(DE));
    expect(db.progress.missions.view(DE)).toEqual(missoes);
    expect([...db.fichas.photo(db.fichas.approvedOf(PARA)!.id)!.data]).toEqual([1, 2, 3]);
    expect(db.fichas.approvedOf(DE)!.data).toEqual(db.fichas.approvedOf(PARA)!.data);

    // foto do momento da cópia, para o acerto na volta
    const foto = JSON.parse(db.getSetting(`copia:${PARA}`)!);
    expect(foto).toMatchObject({ from: DE, shards: db.shards(DE).balance, idsNovos: { [ia[0].id]: ib[0].id } });
    expect(JSON.parse(foto.char).coins).toBe(a.coins);

    expect(db.events.entryOf(id, DE)).toBeNull();
    expect(db.events.entryOf(id, PARA)?.team).toBe('ichigan');
    expect(Object.values(db.events.lineupOf(id, 'ichigan'))).toContain(PARA);
    expect(aplicarLancamentos(db).join()).not.toContain('copia-conta-amity');
    db.close();
  });

  it('não passa por cima de quem já tem ficha', () => {
    const db = openDb(':memory:');
    for (const id of ['a', 'b']) db.createCharacter({ discordId: id, name: id, lineage: 'isagi' });
    expect(db.copyAccount('a', 'b').ok).toBe(false);
    expect(db.copyAccount('x', 'c').ok).toBe(false);
    expect(db.getCharacter('b')!.name).toBe('b');
    db.close();
  });
});
