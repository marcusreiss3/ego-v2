import { describe, expect, it } from 'vitest';
import { openDb } from '@ego/db';
import { PARTNERS, notifyBuyers, reportWindow, sendSales, sendWeek, split, type DmClient } from '../src/pagamentos';

const SUNDAY = Date.UTC(2026, 11, 20, 15); // domingo 20/12/2026, 12h em Brasília
const WEDNESDAY = Date.UTC(2026, 11, 16, 18);

function world() {
  const clock = { t: WEDNESDAY };
  const repo = openDb(':memory:', { now: () => clock.t, paymentsReady: () => true });
  repo.premium.setPayments(true);
  const closed = new Set<string>();
  const sent: { id: string; body: string }[] = [];
  const client: DmClient = {
    users: {
      fetch: async (id) => ({
        send: async (m) => {
          if (closed.has(id)) throw Object.assign(new Error('Cannot send messages to this user'), { code: 50007 });
          sent.push({ id, body: JSON.stringify(m.components.map((c) => c.toJSON())) });
        },
      }),
    },
  };
  let n = 0;
  const pay = (status: 'aprovado' | 'estornado', orderId: string, ref: string) =>
    repo.premium.applyPayment({ provider: 'mercadopago', eventId: `${ref}:${status}`, orderId, status, amountCents: 1990, netCents: 1891, currency: 'BRL', providerRef: ref });
  const buy = () => {
    const o = repo.premium.createOrder('100000000000000001', 'shards-550', 'pix');
    if (!o.ok) throw new Error(o.error);
    const ref = `mp${++n}`;
    expect(pay('aprovado', o.order.id, ref)).toMatchObject({ credited: 550 });
    return { id: o.order.id, ref };
  };
  return { clock, repo, client, closed, sent, buy, pay, to: (id: string) => sent.filter((s) => s.id === id) };
}

describe('vendas na DM dos sócios', () => {
  it('40/30/30 soma sempre o total e a sobra fica com o primeiro', () => {
    expect(PARTNERS.reduce((t, p) => t + p.pct, 0)).toBe(100);
    expect(split(1000).map((p) => p.cents)).toEqual([400, 300, 300]);
    expect(split(1891).map((p) => p.cents)).toEqual([757, 567, 567]);
    for (const c of [0, 1, 7, 12345]) expect(split(c).reduce((t, p) => t + p.cents, 0)).toBe(c);
  });

  it('cada sócio recebe a venda uma vez; DM fechada fica pendente só para ele', async () => {
    const w = world();
    w.buy();
    w.closed.add(PARTNERS[2].id);
    expect(await sendSales(w.client, w.repo)).toBe(true);
    expect(await sendSales(w.client, w.repo)).toBe(true);
    expect(PARTNERS.map((p) => w.to(p.id).length)).toEqual([1, 1, 0]);
    w.closed.clear();
    expect(await sendSales(w.client, w.repo)).toBe(false);
    expect(PARTNERS.map((p) => w.to(p.id).length)).toEqual([1, 1, 1]);
    expect(w.sent[0].body).toMatch(/R\$\s7,57/);
  });

  it('comprador avisado uma vez, mesmo com a DM fechada', async () => {
    const w = world();
    w.buy();
    await notifyBuyers(w.client, w.repo);
    await notifyBuyers(w.client, w.repo);
    expect(w.to('100000000000000001').length).toBe(1);
  });

  it('primeira compra: a DM conta das Moedas e do baú, e avisa quando esperam a ficha', async () => {
    const w = world();
    w.repo.premium.setFirstPurchase(true, 50);
    const o = w.repo.premium.createOrder('100000000000000001', 'shards-550', 'pix');
    if (!o.ok) throw new Error(o.error);
    expect(w.pay('aprovado', o.order.id, 'mpx')).toMatchObject({ credited: 825 });
    await notifyBuyers(w.client, w.repo);
    const body = w.to('100000000000000001')[0].body;
    expect(body).toContain('Baú Épico');
    expect(body).toContain('Guardados para você');
  });

  it('estorno tira os Shards, avisa os sócios e só vale para o pagamento que creditou', async () => {
    const w = world();
    const s = w.buy();
    await sendSales(w.client, w.repo);
    expect(w.pay('estornado', s.id, 'outro')).toMatchObject({ credited: 0 });
    expect(w.repo.shards('100000000000000001').balance).toBe(550);
    expect(w.pay('estornado', s.id, s.ref)).toMatchObject({ credited: -550 });
    expect(w.pay('estornado', s.id, s.ref)).toMatchObject({ credited: 0, duplicate: true });
    expect(w.repo.shards('100000000000000001').balance).toBe(0);
    await sendSales(w.client, w.repo);
    expect(w.to(PARTNERS[0].id).length).toBe(2);
  });

  it('domingo 9h fecha a semana uma vez; semana vazia não manda nada', async () => {
    expect(reportWindow(SUNDAY)).toMatchObject({ week: '2026-12-20', to: Date.UTC(2026, 11, 20, 3) });
    expect(reportWindow(Date.UTC(2026, 11, 20, 11, 59)).week).toBe('2026-12-13');
    const w = world();
    await sendWeek(w.client, w.repo, SUNDAY);
    expect(w.sent.length).toBe(0);
    w.buy();
    const back = w.buy();
    w.pay('estornado', back.id, back.ref);
    expect(w.repo.sales.week(reportWindow(SUNDAY).from, reportWindow(SUNDAY).to)).toEqual({ count: 1, gross: 1990, net: 1891, withoutNet: 0, refunds: 1, refunded: 1990 });
    await sendWeek(w.client, w.repo, SUNDAY);
    await sendWeek(w.client, w.repo, SUNDAY + 3600_000);
    expect(PARTNERS.map((p) => w.to(p.id).length)).toEqual([1, 1, 1]);
  });

  it('pedido aberto é conferido e expira; pagamento atrasado ainda credita', () => {
    const w = world();
    const o = w.repo.premium.createOrder('100000000000000001', 'shards-550', 'pix');
    if (!o.ok) throw new Error(o.error);
    expect(w.repo.sales.open(0)).toEqual([]);
    w.repo.premium.attachCheckout(o.order.id, { url: 'https://mp/x', ref: 'pref' });
    expect(w.repo.sales.open(0).map((x) => x.id)).toEqual([o.order.id]);
    expect(w.repo.sales.expire(WEDNESDAY + 1)).toBe(1);
    expect(w.pay('aprovado', o.order.id, 'tarde')).toMatchObject({ credited: 550 });
  });
});
