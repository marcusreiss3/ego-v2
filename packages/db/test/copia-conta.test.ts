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
    db.setSetting('lancamento:volta-conta-amity', '1'); // a volta tem teste próprio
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

  it('volta: a conta principal recebe tudo da cópia, mantém o que ganhou sozinha e retoma vaga, capitania e números', () => {
    const db = openDb(':memory:');
    aprovado(db, DE);
    db.createCharacter({ discordId: 'dois', name: 'Dois', lineage: 'isagi' });
    const [velho, vendido] = [rollItem(Math.random, 'chuteira', 'rara', 1), rollItem(Math.random, 'chuteira', 'comum', 1)];
    db.grant(DE, { coins: 1000, items: [velho, vendido] }, 'teste');
    db.equip(DE, velho.id);
    db.grantShards(DE, 500, 'teste');
    db.progress.missions.view(DE);
    expect(db.copyAccount(DE, PARA).ok).toBe(true);
    const ev = db.events.create({ channelId: null, registrationMin: 60 });
    const id = ev.ok ? ev.event.id : 0;
    expect(db.events.join(id, PARA, 'ichigan').ok).toBe(true);
    expect(db.events.join(id, 'dois', 'ichigan').ok).toBe(true);
    db.events.close(id);
    const jogo = db.events.matches(id).find((m) => m.home === 'ichigan' || m.away === 'ichigan')!;
    const lado = jogo.home === 'ichigan' ? 'home' : 'away';
    const lines = [{ discordId: PARA, name: 'Amity', team: 'ichigan', slot: 'ST', stats: { goals: 2 }, live: true }];
    expect(db.events.finish(jogo.id, { scoreHome: lado === 'home' ? 2 : 0, scoreAway: lado === 'home' ? 0 : 2, lines: lines as never, simulated: false }).ok).toBe(true);

    // vida na cópia
    db.grantXp(PARA, 20_000);
    const novo = rollItem(Math.random, 'chuteira', 'rara', 1);
    db.grant(PARA, { coins: 300, items: [novo] }, 'teste');
    db.equip(PARA, novo.id);
    const copiaDoVendido = JSON.parse(db.getSetting(`copia:${PARA}`)!).idsNovos[vendido.id];
    expect(db.dismantle(PARA, copiaDoVendido).ok).toBe(true);
    db.grantShards(PARA, 50, 'teste');
    db.premium.grant(PARA, 'moldura-prisma', 'staff');
    db.premium.equip(PARA, 'moldura-prisma');
    db.recordMatch({ mode: '5v5', scoreA: 1, scoreB: 0, winner: 'A', players: [{ discordId: PARA, team: 'A', stats: { goals: 1 }, xp: 10 }] });
    // e o que a principal ganhou sozinha nesse meio-tempo
    const sozinha = rollItem(Math.random, 'chuteira', 'epica', 1);
    db.grant(DE, { coins: 70, items: [sozinha] }, 'teste');
    db.grantShards(DE, 7, 'teste');

    const [cop, shardsCop] = [db.getCharacter(PARA)!, db.shards(PARA).balance];
    const escalacao = db.events.lineupOf(id, 'ichigan');
    for (const l of ['copia-conta-amity', `giro-perdido-${DE}`]) db.setSetting(`lancamento:${l}`, '1');
    expect(aplicarLancamentos(db).join('\n')).toMatch(/volta-conta-amity: nível \d+, .*vaga: ichigan/);

    const c = db.getCharacter(DE)!;
    const semIds = (x: typeof c) => ({ ...x, discordId: '', equipped: Object.keys(x.equipped), coins: 0, updatedAt: 0 });
    expect(semIds(c)).toEqual(semIds(cop));
    expect(c.coins).toBe(cop.coins + 70);
    expect(db.shards(DE).balance).toBe(shardsCop + 7);
    const ids = db.items(DE).map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining([velho.id, sozinha.id]));
    expect(ids).not.toContain(vendido.id);
    expect(ids.length).toBe(db.items(PARA).length + 1);
    expect(ids).toContain(c.equipped.chuteira);
    expect({ ...db.equippedItems(DE)[0], id: '' }).toEqual({ ...db.equippedItems(PARA)[0], id: '' });
    expect(db.premium.equipped(DE)).toEqual(db.premium.equipped(PARA));
    expect(db.progress.missions.view(DE)).toEqual(db.progress.missions.view(PARA));
    expect(db.matchesOf(DE)).toEqual(db.matchesOf(PARA));
    expect(db.fichas.approvedOf(DE)!.appearanceKey).not.toContain('#');
    expect([...db.fichas.photo(db.fichas.approvedOf(DE)!.id)!.data]).toEqual([1, 2, 3]);

    // competição
    expect(db.events.entryOf(id, PARA)).toBeNull();
    expect(db.events.teams(id).find((x) => x.team.id === 'ichigan')!.captain?.discordId).toBe(DE);
    expect(db.events.lineupOf(id, 'ichigan')).toEqual(Object.fromEntries(Object.entries(escalacao).map(([s, v]) => [s, v === PARA ? DE : v])));
    expect(db.events.matches(id).find((m) => m.id === jogo.id)!.lines[0]).toMatchObject({ discordId: DE, stats: { goals: 2 } });
    expect(JSON.parse(db.getSetting(`volta:${DE}`)!)).toMatchObject({ from: PARA });
    expect(aplicarLancamentos(db).join()).not.toContain('volta-conta-amity');
    db.close();
  });

  it('a volta só vale entre uma conta e a cópia dela', () => {
    const db = openDb(':memory:');
    for (const id of ['a', 'b']) db.createCharacter({ discordId: id, name: id, lineage: 'isagi' });
    expect(db.returnAccount('a', 'b').ok).toBe(false);
    expect(db.getCharacter('b')!.name).toBe('b');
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
