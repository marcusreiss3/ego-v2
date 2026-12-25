import { COSMETICS, DEFAULT_SHARD_PACKS, auraColors } from '@ego/content';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, openDb } from '../src/index';

const AURA = 'aura-rubra';
const FRAME = 'moldura-neon';

function shop(opts: { payments?: boolean } = {}) {
  const db = openDb(':memory:', { paymentsReady: () => !!opts.payments });
  db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
  return db;
}

describe('Ego Shards: catálogo, coleção e configuração', () => {
  it('padrão: visuais prontos publicados com o preço do catálogo, pacotes iniciais visíveis, compra de saldo desligada', () => {
    const db = shop();
    const v = db.premium.view('u');
    expect(db.premium.catalog('u').length).toBe(COSMETICS.length);
    expect(db.premium.catalog('u').every((x) => x.price === x.def.price && x.onSale === (x.def.live && !x.def.exclusive))).toBe(true);
    expect(v.packs.map((p) => [p.base, p.priceCents])).toEqual(DEFAULT_SHARD_PACKS.map((p) => [p.base, p.priceCents]));
    expect(v.packs.map((p) => p.order)).toEqual([1, 2, 3, 4, 5]);
    expect(v.collection).toEqual([]);
    expect(v.firstPurchase.enabled).toBe(false);
    expect(v.payments.enabled).toBe(false);
    const on = v.sources.filter((s) => s.active).map((s) => s.id);
    expect(on).toContain('apoio');
    expect(on).toContain('premiacoes');
    expect(on).not.toContain('diaria');
    expect(on).not.toContain('tutorial');
    db.tutorial.setReward({ shards: 25 });
    expect(db.premium.view('u').sources.find((s) => s.id === 'tutorial')).toEqual({ id: 'tutorial', active: true, amount: 25 });
  });

  it('pacotes editáveis: ordem, preço e disponibilidade; catálogo antigo vazio recebe os iniciais', () => {
    const db = shop();
    db.premium.setPack({ id: 'shards-100', order: 9 });
    db.premium.setPack({ id: 'shards-250', priceCents: 1090, enabled: false });
    const v = db.premium.view('u');
    expect(v.packs.map((p) => p.id)).toEqual(['shards-550', 'shards-1200', 'shards-2600', 'shards-100']);
    expect(db.premium.config().packs.find((p) => p.id === 'shards-250')).toMatchObject({ priceCents: 1090, enabled: false });
    // a staff apagou todos: continua vazio (não volta a semear)
    for (const p of db.premium.config().packs) db.premium.removePack(p.id);
    expect(db.premium.config().packs).toEqual([]);
    // configuração salva antes dos pacotes iniciais (sem packsVersion, vazia): semeia
    db.setSetting('premium.config', JSON.stringify({ items: {}, packs: [] }));
    expect(db.premium.config().packs.length).toBe(DEFAULT_SHARD_PACKS.length);
  });

  it('staff: não publica sem preço nem visual em produção; preço 0 tira da loja', () => {
    const db = shop();
    db.premium.setItem(AURA, { price: 0 });
    expect(db.premium.catalog('u').find((x) => x.def.id === AURA)).toMatchObject({ price: null, onSale: false });
    expect(db.premium.setItem(AURA, { enabled: true }).ok).toBe(false);
    expect(db.premium.setItem(AURA, { price: 300, enabled: true }).ok).toBe(true);
    expect(db.premium.catalog('u').find((x) => x.def.id === AURA)).toMatchObject({ price: 300, onSale: true });
    db.premium.setItem(AURA, { price: 0 });
    expect(db.premium.catalog('u').find((x) => x.def.id === AURA)).toMatchObject({ price: null, onSale: false });
  });

  it('equipar e tirar; só equipa o que tem; coleção na view', () => {
    const db = shop();
    expect(db.premium.equip('u', FRAME).ok).toBe(false);
    db.premium.grant('u', FRAME, 'staff');
    expect(db.premium.equip('u', FRAME).ok).toBe(true);
    expect(db.premium.equipped('u').moldura).toBe(FRAME);
    expect(db.premium.view('u').collection).toMatchObject([{ def: { id: FRAME }, equipped: true }]);
    db.premium.unequip('u', 'moldura');
    expect(db.premium.equipped('u').moldura).toBeUndefined();
  });

  it('auras antigas continuam: posse e equipamento preservados, e vão para o campo junto dos outros visuais', () => {
    const db = shop();
    for (const id of ['aura-rubra', 'aura-abissal', 'aura-dourada', 'aura-eclipse']) expect(db.premium.grant('u', id, 'loja').ok).toBe(true);
    db.premium.equip('u', 'aura-eclipse');
    db.premium.grant('u', 'trilha-brasa', 'staff');
    db.premium.equip('u', 'trilha-brasa');
    expect(db.rosterOf('u')!.cosmetics).toEqual({ aura: 'aura-eclipse', trilha: 'trilha-brasa', entrada: null, comemoracao: null });
    expect(auraColors('aura-abissal')).toEqual(COSMETICS.find((c) => c.id === 'aura-abissal')!.preview.colors);
    expect(auraColors(FRAME)).toBeNull();
  });

  it('chuteira cosmética removida: registros antigos não quebram a ficha nem a partida e somem na migração', () => {
    const file = `${process.env.TMP ?? '/tmp'}/ego-legacy-${Date.now()}-${Math.random().toString(36).slice(2)}.db`;
    const db1 = openDb(file);
    db1.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
    db1.close();
    const raw = new DatabaseSync(file);
    raw.prepare("INSERT INTO cosmetic_owned (discord_id, cosmetic_id, source, price, created_at) VALUES ('u', 'chuteira-cristal', 'loja', 0, 1)").run();
    raw.prepare("INSERT INTO cosmetic_equipped (discord_id, kind, cosmetic_id) VALUES ('u', 'chuteira', 'chuteira-cristal')").run();
    // antes da migração, a leitura já ignora o item
    raw.close();
    const db2 = openDb(file);
    expect(db2.premium.owned('u')).toEqual([]);
    expect(db2.premium.equipped('u')).toEqual({});
    expect(db2.rosterOf('u')!.cosmetics).toEqual({ aura: null, trilha: null, entrada: null, comemoracao: null });
    const left = new DatabaseSync(file);
    expect(left.prepare("SELECT COUNT(*) AS n FROM cosmetic_owned WHERE cosmetic_id = 'chuteira-cristal'").get()).toEqual({ n: 0 });
    expect(left.prepare("SELECT COUNT(*) AS n FROM cosmetic_equipped WHERE kind = 'chuteira'").get()).toEqual({ n: 0 });
    left.close();
    // a chuteira funcional (equipamento com atributos) segue normal
    expect(db2.items('u').length + db2.gearOf('u').uniques.length).toBeGreaterThanOrEqual(0);
    db2.close();
  });

  it('saldo e visuais são da conta: sobrevivem à ficha resetada e recriada', () => {
    const db = shop();
    db.premium.grant('u', FRAME, 'loja');
    db.premium.equip('u', FRAME);
    db.grantShards('u', 250, 'apoio');
    db.deleteCharacter('u');
    db.createCharacter({ discordId: 'u', name: 'U2', lineage: 'bachira' });
    expect(db.shards('u').balance).toBe(250);
    expect(db.premium.owned('u').map((x) => x.id)).toEqual([FRAME]);
    expect(db.premium.equipped('u').moldura).toBe(FRAME);
  });

  it('modo teste: libera todos os visuais e o reset tira o que veio do modo teste', () => {
    const db = shop();
    db.premium.grant('u', FRAME, 'staff');
    db.premium.equip('u', FRAME);
    db.testUnlock('u');
    expect(db.premium.owned('u').length).toBe(COSMETICS.length);
    db.premium.equip('u', 'moldura-ouro');
    db.testReset('u');
    expect(db.premium.owned('u').map((x) => x.id)).toEqual([FRAME]);
    expect(db.premium.equipped('u')).toEqual({ moldura: FRAME });
  });
});

describe('Ego Shards: compra de saldo (pedidos)', () => {
  it('desligada enquanto a integração não está pronta (nem a staff liga)', () => {
    const db = shop();
    db.premium.setPack({ id: 'inicial', name: 'Inicial', base: 100, bonus: 10, priceCents: 990, enabled: true });
    expect(db.premium.view('u').packs.map((p) => p.id)).toContain('inicial');
    expect(db.premium.setPayments(true).ok).toBe(false);
    expect(db.premium.createOrder('u', 'inicial', 'pix').ok).toBe(false);
  });

  it('pacote só liga com base e preço', () => {
    const db = shop();
    expect(db.premium.setPack({ id: 'x', enabled: true }).ok).toBe(false);
    expect(db.premium.setPack({ id: 'Inválido!' }).ok).toBe(false);
  });

  it('credita só depois da confirmação, uma vez só, mesmo com aviso repetido', () => {
    const db = shop({ payments: true });
    db.premium.setPack({ id: 'inicial', name: 'Inicial', base: 100, bonus: 20, priceCents: 990, enabled: true });
    db.premium.setFirstPurchase(true, 50);
    expect(db.premium.setPayments(true).ok).toBe(true);

    const o = db.premium.createOrder('u', 'inicial', 'pix');
    expect(o.ok).toBe(true);
    if (!o.ok) return;
    expect(o.order.status).toBe('pendente');
    expect(db.shards('u').balance).toBe(0);

    // pendente não credita
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e1', orderId: o.order.id, status: 'pendente' });
    expect(db.shards('u').balance).toBe(0);

    // aprovado: base + bônus + 50% da base na primeira compra
    const a = db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e2', orderId: o.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL', providerRef: 'mp-1' });
    expect(a).toMatchObject({ ok: true, credited: 170, duplicate: false });
    expect(db.shards('u').balance).toBe(170);

    // o mesmo aviso de novo, e outro aviso do mesmo pagamento: nada muda
    expect(db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e2', orderId: o.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL' })).toMatchObject({ credited: 0, duplicate: true });
    expect(db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e3', orderId: o.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL' })).toMatchObject({ credited: 0, duplicate: true });
    expect(db.shards('u').balance).toBe(170);
    expect(db.premium.orders('u')[0]).toMatchObject({ status: 'aprovado', firstBonus: 50 });

    // segunda compra: sem bônus de primeira compra
    const o2 = db.premium.createOrder('u', 'inicial', 'cartao');
    if (!o2.ok) throw new Error(o2.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e4', orderId: o2.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL' });
    expect(db.shards('u').balance).toBe(290);
    expect(db.premium.view('u').firstPurchase.used).toBe(true);
  });

  it('primeira compra: Moedas e baú caem uma vez; sem ficha esperam; estorno tira só o que restou', () => {
    const db = openDb(':memory:', { paymentsReady: () => true });
    db.premium.setPayments(true);
    db.premium.setFirstPurchase(true, 50);
    let n = 0;
    const pay = (uid: string, status: 'aprovado' | 'estornado' = 'aprovado', id?: string, ref = `mp${++n}`) => {
      const o = id ? null : db.premium.createOrder(uid, 'shards-1200', 'pix');
      if (o && !o.ok) throw new Error(o.error);
      const orderId = id ?? (o as { order: { id: string } }).order.id;
      const r = db.premium.applyPayment({ provider: 'mercadopago', eventId: `${ref}:${status}`, orderId, status, amountCents: 3990, currency: 'BRL', providerRef: ref });
      return { orderId, ref, r };
    };

    db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
    const antes = db.getCharacter('u')!;
    const a = pay('u');
    expect(a.r).toMatchObject({ credited: 1800 });
    const c = db.getCharacter('u')!;
    expect(c.coins - antes.coins).toBe(3500);
    expect(c.materials).toMatchObject({ travas: 9, couro: 9, tecido: 9, essencia_lendaria: 1, ascensao: 1 });
    expect(db.premium.deliverExtras()).toBe(0);
    pay('u'); // segunda compra: só os Shards do pacote
    expect(db.getCharacter('u')!.coins).toBe(c.coins);

    // gastou quase tudo: o estorno não deixa negativo
    const g = db.getCharacter('u')!;
    g.coins = 100;
    g.materials.travas = 2;
    db.saveCharacter(g);
    pay('u', 'estornado', a.orderId, a.ref);
    expect(db.getCharacter('u')!.coins).toBe(0);
    expect(db.getCharacter('u')!.materials).toMatchObject({ travas: 0, essencia_lendaria: 0 });

    // sem ficha: guardado, e cai quando a ficha existe
    const b = pay('novo');
    expect(db.premium.order(b.orderId)!.firstExtra).toMatchObject({ coins: 3500, delivered: false });
    expect(db.premium.deliverExtras()).toBe(0);
    const e = pay('desistiu');
    pay('desistiu', 'estornado', e.orderId, e.ref);
    db.createCharacter({ discordId: 'novo', name: 'N', lineage: 'isagi' });
    db.createCharacter({ discordId: 'desistiu', name: 'D', lineage: 'isagi' });
    const zero = db.getCharacter('novo')!.coins;
    expect(db.premium.deliverExtras()).toBe(1);
    expect(db.premium.deliverExtras()).toBe(0);
    expect(db.getCharacter('novo')!.coins - zero).toBe(3500);
    expect(db.getCharacter('desistiu')!.materials.ascensao ?? 0).toBe(0);
  });

  it('lançamento liga o bônus de primeira compra em 50%', () => {
    const db = shop();
    aplicarLancamentos(db);
    expect(db.premium.config().firstPurchase).toEqual({ enabled: true, percent: 50 });
  });

  it('recusado não credita e fecha o pedido; valor divergente vai para análise', () => {
    const db = shop({ payments: true });
    db.premium.setPack({ id: 'p', name: 'P', base: 100, bonus: 0, priceCents: 990, enabled: true });
    db.premium.setPayments(true);
    const o = db.premium.createOrder('u', 'p', 'pix');
    if (!o.ok) throw new Error(o.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r1', orderId: o.order.id, status: 'recusado' });
    expect(db.shards('u').balance).toBe(0);
    expect(db.premium.orders('u')[0].status).toBe('recusado');
    // recusado não reabre com pendente/cancelado; uma aprovação posterior (nova tentativa paga) credita uma vez
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r2', orderId: o.order.id, status: 'pendente' });
    expect(db.premium.orders('u')[0].status).toBe('recusado');
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r3', orderId: o.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL' });
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r4', orderId: o.order.id, status: 'aprovado', amountCents: 990, currency: 'BRL' });
    expect(db.shards('u').balance).toBe(100);

    const o2 = db.premium.createOrder('u', 'p', 'pix');
    if (!o2.ok) throw new Error(o2.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'd1', orderId: o2.order.id, status: 'aprovado', amountCents: 1, currency: 'BRL' });
    expect(db.shards('u').balance).toBe(100);
    expect(db.premium.order(o2.order.id)!.status).toBe('divergente');

    // moeda diferente ou aprovação sem valor confirmado: também não credita
    const o3 = db.premium.createOrder('u', 'p', 'pix');
    if (!o3.ok) throw new Error(o3.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'c1', orderId: o3.order.id, status: 'aprovado', amountCents: 990, currency: 'USD' });
    const o4 = db.premium.createOrder('u', 'p', 'pix');
    if (!o4.ok) throw new Error(o4.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'c2', orderId: o4.order.id, status: 'aprovado' });
    expect(db.shards('u').balance).toBe(100);
    expect([db.premium.order(o3.order.id)!.status, db.premium.order(o4.order.id)!.status]).toEqual(['divergente', 'divergente']);
  });

  it('pedido confere pacote, preço e quantidade com o catálogo do servidor', () => {
    const db = shop({ payments: true });
    db.premium.setPayments(true);
    expect(db.premium.createOrder('u', 'nao-existe', 'pix').ok).toBe(false);
    expect(db.premium.createOrder('u', 'shards-550', 'pix', 'mercadopago', { priceCents: 1 }).ok).toBe(false);
    expect(db.premium.createOrder('u', 'shards-550', 'pix', 'mercadopago', { shards: 9999 }).ok).toBe(false);
    const o = db.premium.createOrder('u', 'shards-550', 'pix', 'mercadopago', { priceCents: 1990, shards: 550 });
    expect(o).toMatchObject({ ok: true, order: { amountCents: 1990, base: 550, currency: 'BRL', status: 'pendente' } });
    if (!o.ok) return;
    // checkout que falhou ao criar: pedido cancelado, nada creditado
    db.premium.attachCheckout(o.order.id, { failed: true });
    expect(db.premium.order(o.order.id)!.status).toBe('cancelado');
    expect(db.shards('u').balance).toBe(0);
  });
});

it('lançamento da Moldura Prisma: entrega e equipa uma vez só', () => {
  const db = openDb(':memory:');
  const dono = '935974318523961354';
  aplicarLancamentos(db);
  expect(db.premium.owned(dono).map((x) => x.id)).toContain('moldura-prisma');
  expect(db.premium.equipped(dono).moldura).toBe('moldura-prisma');
  db.premium.unequip(dono, 'moldura');
  aplicarLancamentos(db); // já rodou: não equipa de novo por cima da escolha do dono
  expect(db.premium.equipped(dono).moldura).toBeUndefined();
});

it('lançamento dos visuais raros: equipa no dono e no Hiroki uma vez só, sem mexer na moldura', () => {
  const db = openDb(':memory:');
  const [dono, hiroki] = ['935974318523961354', '994267309264871564'];
  const raros = { aura: 'aura-singularidade', trilha: 'trilha-cometa', entrada: 'entrada-fenix', comemoracao: 'comemoracao-coroa' };
  db.premium.grant(hiroki, FRAME, 'staff');
  db.premium.equip(hiroki, FRAME);
  aplicarLancamentos(db);
  expect(db.premium.equipped(dono)).toEqual({ ...raros, moldura: 'moldura-prisma' });
  expect(db.premium.equipped(hiroki)).toEqual({ ...raros, moldura: FRAME });
  expect(db.premium.owned(hiroki).map((x) => x.id)).toContain('aura-eclipse');
  db.premium.unequip(hiroki, 'trilha');
  aplicarLancamentos(db);
  expect(db.premium.equipped(hiroki).trilha).toBeUndefined();
});

it('salário da staff de 25/12: paga cada um uma vez só, e quem não tem ficha recebe só os Shards', () => {
  const db = openDb(':memory:');
  const [gus, murillo, vibuh] = ['1523384903209713695', '1346532516714254421', '710275728200958083'];
  db.createCharacter({ discordId: murillo, name: 'M', lineage: 'isagi' });
  const antes = db.getCharacter(murillo)!.coins;
  const log = aplicarLancamentos(db).filter((l) => l.startsWith('salario-staff-'));
  expect(log).toHaveLength(10);
  expect(log.join('\n')).toContain('vibuh_: 228 Ego Shards; 2500 moedas NÃO pagas');
  aplicarLancamentos(db);
  expect([gus, murillo, vibuh].map((id) => db.shards(id).balance)).toEqual([350, 45, 228]);
  expect(db.getCharacter(murillo)!.coins - antes).toBe(3860);
});
