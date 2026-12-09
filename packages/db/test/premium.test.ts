import { COSMETICS, flowAuraColors } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { openDb } from '../src/index';

const AURA = 'aura-rubra';
const FRAME = 'moldura-neon';
const WIP = COSMETICS.find((c) => !c.live)!.id;

function shop(opts: { payments?: boolean } = {}) {
  const db = openDb(':memory:', { paymentsReady: () => !!opts.payments });
  db.createCharacter({ discordId: 'u', name: 'U', lineage: 'isagi' });
  return db;
}

describe('Ego Shards: loja de visuais', () => {
  it('tudo começa desligado: preço a definir, nada à venda, sem pacotes, compra de saldo desligada', () => {
    const db = shop();
    const v = db.premium.view('u');
    expect(v.catalog.length).toBe(COSMETICS.length);
    expect(v.catalog.every((x) => x.price === null && !x.onSale)).toBe(true);
    expect(v.packs).toEqual([]);
    expect(v.firstPurchase.enabled).toBe(false);
    expect(v.payments.enabled).toBe(false);
    // fontes ativas por padrão: apoio, premiações e tutorial (se pagar Shards); diária e missões em definição
    const on = v.sources.filter((s) => s.active).map((s) => s.id);
    expect(on).toContain('apoio');
    expect(on).toContain('premiacoes');
    expect(on).not.toContain('diaria');
    expect(on).not.toContain('missoes');
    expect(on).not.toContain('tutorial'); // recompensa padrão do tutorial não paga Shards
    db.tutorial.setReward({ shards: 25 });
    expect(db.premium.view('u').sources.find((s) => s.id === 'tutorial')).toEqual({ id: 'tutorial', active: true, amount: 25 });
    expect(db.premium.buy('u', AURA)).toEqual({ ok: false, error: expect.stringContaining('preço a definir') });
  });

  it('staff: não vende sem preço nem visual em produção', () => {
    const db = shop();
    expect(db.premium.setItem(AURA, { enabled: true }).ok).toBe(false);
    expect(db.premium.setItem(WIP, { price: 100, enabled: true }).ok).toBe(false);
    expect(db.premium.setItem(AURA, { price: 300, enabled: true }).ok).toBe(true);
    expect(db.premium.catalog('u').find((x) => x.def.id === AURA)).toMatchObject({ price: 300, onSale: true });
    // preço 0 volta a "a definir" e tira de venda
    db.premium.setItem(AURA, { price: 0 });
    expect(db.premium.catalog('u').find((x) => x.def.id === AURA)).toMatchObject({ price: null, onSale: false });
  });

  it('compra desconta e entrega na mesma operação, equipa o primeiro do tipo e não duplica', () => {
    const db = shop();
    db.premium.setItem(AURA, { price: 300, enabled: true });
    db.premium.setItem('aura-abissal', { price: 100, enabled: true });
    db.grantShards('u', 450, 'apoio');

    const r = db.premium.buy('u', AURA);
    expect(r).toMatchObject({ ok: true, balance: 150, equipped: true });
    expect(db.shards('u').balance).toBe(150);
    expect(db.shards('u').history[0]).toMatchObject({ delta: -300, reason: 'loja: Aura Rubra' });
    expect(db.premium.equipped('u').aura).toBe(AURA);
    expect(db.rosterOf('u')!.cosmetics).toEqual({ aura: AURA });

    // segunda compra do mesmo item: recusada, saldo intacto
    expect(db.premium.buy('u', AURA)).toMatchObject({ ok: false });
    expect(db.shards('u').balance).toBe(150);
    expect(db.premium.owned('u').length).toBe(1);

    // sem saldo: nada muda
    db.premium.setItem('aura-dourada', { price: 999, enabled: true });
    expect(db.premium.buy('u', 'aura-dourada')).toMatchObject({ ok: false, error: expect.stringContaining('999') });
    expect(db.premium.owned('u').length).toBe(1);

    // segundo do mesmo tipo entra sem trocar o equipado
    expect(db.premium.buy('u', 'aura-abissal')).toMatchObject({ ok: true, balance: 50, equipped: false });
    expect(db.premium.equipped('u').aura).toBe(AURA);
  });

  it('equipar e tirar; só equipa o que tem', () => {
    const db = shop();
    expect(db.premium.equip('u', FRAME).ok).toBe(false);
    db.premium.grant('u', FRAME, 'staff');
    expect(db.premium.equip('u', FRAME).ok).toBe(true);
    expect(db.premium.equipped('u').moldura).toBe(FRAME);
    db.premium.unequip('u', 'moldura');
    expect(db.premium.equipped('u').moldura).toBeUndefined();
  });

  it('saldo e visuais são da conta: sobrevivem à ficha resetada e recriada', () => {
    const db = shop();
    db.premium.setItem(FRAME, { price: 100, enabled: true });
    db.grantShards('u', 250, 'apoio');
    db.premium.buy('u', FRAME);
    db.deleteCharacter('u');
    db.createCharacter({ discordId: 'u', name: 'U2', lineage: 'bachira' });
    expect(db.shards('u').balance).toBe(150);
    expect(db.premium.owned('u').map((x) => x.id)).toEqual([FRAME]);
    expect(db.premium.equipped('u').moldura).toBe(FRAME);
  });

  it('modo teste: libera todos os visuais e o reset tira o que veio dos Shards de teste', () => {
    const db = shop();
    db.premium.grant('u', FRAME, 'staff');
    db.premium.equip('u', FRAME);
    db.premium.setItem(AURA, { price: 300, enabled: true });
    db.testUnlock('u');
    expect(db.premium.owned('u').length).toBe(COSMETICS.length);
    db.premium.equip('u', 'moldura-ouro');
    db.testReset('u');
    expect(db.premium.owned('u').map((x) => x.id)).toEqual([FRAME]);
    expect(db.premium.equipped('u')).toEqual({ moldura: FRAME });
  });

  it('aura do Flow: cores do item equipado, ou o ciano padrão', () => {
    expect(flowAuraColors(AURA)).toEqual(COSMETICS.find((c) => c.id === AURA)!.preview.colors);
    expect(flowAuraColors(FRAME)[0]).toBe('#22d3ee');
    expect(flowAuraColors(null)[0]).toBe('#22d3ee');
  });
});

describe('Ego Shards: compra de saldo (pedidos)', () => {
  it('desligada enquanto a integração não está pronta (nem a staff liga)', () => {
    const db = shop();
    db.premium.setPack({ id: 'inicial', name: 'Inicial', base: 100, bonus: 10, priceCents: 990, enabled: true });
    expect(db.premium.view('u').packs.map((p) => p.id)).toEqual(['inicial']);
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
    const a = db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e2', orderId: o.order.id, status: 'aprovado', amountCents: 990, providerRef: 'mp-1' });
    expect(a).toMatchObject({ ok: true, credited: 170, duplicate: false });
    expect(db.shards('u').balance).toBe(170);

    // o mesmo aviso de novo, e outro aviso do mesmo pagamento: nada muda
    expect(db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e2', orderId: o.order.id, status: 'aprovado', amountCents: 990 })).toMatchObject({ credited: 0, duplicate: true });
    expect(db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e3', orderId: o.order.id, status: 'aprovado', amountCents: 990 })).toMatchObject({ credited: 0, duplicate: true });
    expect(db.shards('u').balance).toBe(170);
    expect(db.premium.orders('u')[0]).toMatchObject({ status: 'aprovado', firstBonus: 50 });

    // segunda compra: sem bônus de primeira compra
    const o2 = db.premium.createOrder('u', 'inicial', 'cartao');
    if (!o2.ok) throw new Error(o2.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'e4', orderId: o2.order.id, status: 'aprovado', amountCents: 990 });
    expect(db.shards('u').balance).toBe(290);
    expect(db.premium.view('u').firstPurchase.used).toBe(true);
  });

  it('recusado não credita e fecha o pedido; valor divergente vai para análise', () => {
    const db = shop({ payments: true });
    db.premium.setPack({ id: 'p', name: 'P', base: 100, bonus: 0, priceCents: 990, enabled: true });
    db.premium.setPayments(true);
    const o = db.premium.createOrder('u', 'p', 'pix');
    if (!o.ok) throw new Error(o.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r1', orderId: o.order.id, status: 'recusado' });
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'r2', orderId: o.order.id, status: 'aprovado', amountCents: 990 });
    expect(db.shards('u').balance).toBe(0);
    expect(db.premium.orders('u')[0].status).toBe('recusado');

    const o2 = db.premium.createOrder('u', 'p', 'pix');
    if (!o2.ok) throw new Error(o2.error);
    db.premium.applyPayment({ provider: 'mercadopago', eventId: 'd1', orderId: o2.order.id, status: 'aprovado', amountCents: 1 });
    expect(db.shards('u').balance).toBe(0);
    expect(db.premium.order(o2.order.id)!.status).toBe('divergente');
  });
});
