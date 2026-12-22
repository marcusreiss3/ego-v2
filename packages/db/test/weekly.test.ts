import { COSMETICS, COSMETIC_RARITY_PRICE, weeklyWindow, WEEKLY_DEFAULT } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, openDb, type Repo } from '../src/index';
import { pickOffers } from '../src/weekly';

const DEV = 'dev1';
// quinta 10/12/2026 12:00 em São Paulo (15:00 UTC)
const T0 = Date.UTC(2026, 11, 10, 15);

function world(opts: { enabled?: boolean; publish?: string[] | 'all' } = {}) {
  const clock = { t: T0 };
  const db = openDb(':memory:', { now: () => clock.t, devIds: [DEV] });
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', DEV]) db.createCharacter({ discordId: id, name: id, lineage: 'isagi' });
  const ids = opts.publish === 'all' || opts.publish === undefined ? COSMETICS.map((c) => c.id) : opts.publish;
  ids.forEach((id, i) => db.premium.setItem(id, { price: 100 + i * 10, enabled: true }));
  // lista explícita: o resto sai da loja (por padrão todo visual pronto já vem publicado com o preço do catálogo)
  for (const c of COSMETICS) if (!ids.includes(c.id)) db.premium.setItem(c.id, { enabled: false });
  if (opts.enabled !== false) db.weekly.setConfig({ enabled: true });
  return { db, clock };
}

const list = (db: Repo, uid: string) => db.weekly.view(uid).offers.map((o) => `${o.def.id}:${o.price}`);

describe('Loja semanal: calendário', () => {
  it('segunda 00:00 em America/Sao_Paulo por padrão; dia e hora configuráveis', () => {
    const w = weeklyWindow(T0, WEEKLY_DEFAULT.rotation);
    expect(new Date(w.start).toISOString()).toBe('2026-12-07T03:00:00.000Z');
    expect(new Date(w.end).toISOString()).toBe('2026-12-14T03:00:00.000Z');
    const w2 = weeklyWindow(T0, { weekday: 4, hour: 18, minute: 30, tz: 'America/Sao_Paulo' });
    expect(new Date(w2.start).toISOString()).toBe('2026-12-03T21:30:00.000Z');
    expect(new Date(w2.end).toISOString()).toBe('2026-12-10T21:30:00.000Z');
  });
});

describe('Loja semanal: seleção individual', () => {
  it('cada conta tem a própria seleção (5 itens distintos), estável na rotação inteira', () => {
    const { db } = world();
    const lists = ['a', 'b', 'c', 'd', 'e', 'f'].map((u) => list(db, u));
    for (const l of lists) {
      expect(l.length).toBe(5);
      expect(new Set(l).size).toBe(5);
    }
    // sorteios independentes: 6 contas com a mesma lista na mesma ordem é praticamente impossível (55.440 combinações)
    expect(new Set(lists.map((l) => l.join('|'))).size).toBeGreaterThan(1);
    // a mesma conta vê sempre a mesma lista, ordem e preço (recarregar, outro navegador, voltar depois)
    expect(list(db, 'a')).toEqual(lists[0]);
    expect(db.weekly.view('a').offers.map((o) => o.id)).toEqual(db.weekly.view('a').offers.map((o) => o.id));
    // mudar o preço-base no meio da rotação não muda as ofertas já sorteadas
    db.premium.setItem(db.weekly.view('a').offers[0].def.id, { price: 9999 });
    expect(list(db, 'a')).toEqual(lists[0]);
  });

  it('nunca uma vitrine global: cada conta tem as próprias ofertas gravadas', () => {
    const { db } = world();
    const a = list(db, 'a');
    const b = list(db, 'b');
    expect(a.length).toBe(5);
    expect(b.length).toBe(5);
    // cada conta tem as próprias linhas gravadas
    expect(db.weekly.view('a').offers.every((o) => o.id.startsWith('wo_'))).toBe(true);
    expect(new Set([...db.weekly.view('a').offers.map((o) => o.id), ...db.weekly.view('b').offers.map((o) => o.id)]).size).toBe(10);
  });

  it('só publicados, prontos e com preço; exclui o que a conta já tem; menos de 5 mostra os que há; tudo = vazio', () => {
    const { db } = world({ publish: ['aura-rubra', 'aura-abissal', 'moldura-neon'] });
    db.premium.grant('a', 'aura-rubra', 'loja');
    db.premium.setItem('trilha-brasa', { price: 200 }); // com preço mas não publicado
    const offers = db.weekly.view('a').offers.map((o) => o.def.id).sort();
    expect(offers).toEqual(['aura-abissal', 'moldura-neon']);
    for (const id of ['aura-abissal', 'moldura-neon', 'aura-rubra']) db.premium.grant('b', id, 'loja');
    expect(db.weekly.view('b')).toMatchObject({ offers: [], emptyReason: 'tudo' });
  });

  it('padrão: sem configurar nada, todos os visuais prontos entram no sorteio com o preço do catálogo', () => {
    const db = openDb(':memory:', { now: () => T0, devIds: [DEV] });
    db.createCharacter({ discordId: 'a', name: 'a', lineage: 'isagi' });
    db.weekly.setConfig({ enabled: true });
    const offers = db.weekly.view('a').offers;
    expect(offers.length).toBe(5);
    for (const o of offers) expect(o.basePrice).toBe(o.def.price);
  });

  it('seleção gravada vazia (nada publicado) é sorteada de novo quando há visuais publicados', () => {
    const { db } = world({ publish: [] });
    expect(db.weekly.view('a')).toMatchObject({ offers: [], emptyReason: 'nada-publicado' });
    db.premium.setItem('aura-rubra', { enabled: true });
    expect(db.weekly.view('a').offers.map((o) => o.def.id)).toEqual(['aura-rubra']);
  });

  it('desconto configurável: preço final gravado na criação e preço-base guardado para riscar', () => {
    const { db } = world();
    db.weekly.setConfig({ discount: { enabled: true, minPct: 20, maxPct: 20 } });
    const o = db.weekly.view('a').offers;
    for (const x of o) {
      expect(x.discountPct).toBe(20);
      expect(x.price).toBe(Math.round(x.basePrice * 0.8));
    }
    db.weekly.setConfig({ discount: { enabled: false } });
    expect(db.weekly.view('a').offers.map((x) => x.price)).toEqual(o.map((x) => x.price));
  });
});

describe('Loja semanal: compra', () => {
  it('debita o preço gravado e entrega na mesma operação; card fica como Comprado; sem novo espaço', () => {
    const { db } = world();
    db.weekly.setConfig({ discount: { enabled: true, minPct: 50, maxPct: 50 } });
    db.grantShards('a', 1000, 'apoio');
    const before = db.weekly.view('a').offers;
    const o = before[0];
    const r = db.weekly.buy('a', o.id);
    expect(r).toMatchObject({ ok: true, balance: 1000 - o.price, item: { id: o.def.id } });
    expect(db.premium.owned('a').map((x) => x.id)).toContain(o.def.id);
    const after = db.weekly.view('a').offers;
    expect(after.map((x) => x.id)).toEqual(before.map((x) => x.id));
    expect(after[0].purchased).toBe(true);
    // repetido (clique duplo, requisição reenviada): não cobra nem duplica
    expect(db.weekly.buy('a', o.id)).toMatchObject({ ok: false });
    expect(db.shards('a').balance).toBe(1000 - o.price);
    expect(db.premium.owned('a').filter((x) => x.id === o.def.id).length).toBe(1);
  });

  it('oferta de outra conta é recusada; saldo insuficiente não muda nada', () => {
    const { db } = world();
    const ofB = db.weekly.view('b').offers[0];
    db.grantShards('a', 5000, 'apoio');
    expect(db.weekly.buy('a', ofB.id)).toMatchObject({ ok: false, error: expect.stringContaining('não encontrada') });
    expect(db.shards('a').balance).toBe(5000);
    const ofA = db.weekly.view('a').offers[0];
    db.grantShards('a', -5000, 'teste');
    expect(db.weekly.buy('a', ofA.id)).toMatchObject({ ok: false, error: expect.stringContaining('Custa') });
    expect(db.weekly.view('a').offers[0].purchased).toBe(false);
  });

  it('item despublicado no meio da rotação: a oferta deixa de ser vendável', () => {
    const { db } = world();
    db.grantShards('a', 5000, 'apoio');
    const o = db.weekly.view('a').offers[0];
    db.premium.setItem(o.def.id, { enabled: false });
    expect(db.weekly.buy('a', o.id).ok).toBe(false);
    expect(db.shards('a').balance).toBe(5000);
  });

  it('rotação vence: ofertas antigas recusadas, cada conta ganha seleção nova na primeira consulta', () => {
    const { db, clock } = world();
    db.grantShards('a', 5000, 'apoio');
    const old = db.weekly.view('a').offers;
    const rot1 = db.weekly.rotation().id;
    clock.t = Date.UTC(2026, 11, 14, 3, 0, 1); // segunda 00:00:01 em SP
    expect(db.weekly.rotation().id).not.toBe(rot1);
    expect(db.weekly.buy('a', old[0].id)).toMatchObject({ ok: false, error: expect.stringContaining('rotação') });
    expect(db.weekly.view('a').offers.length).toBe(5);
  });
});

describe('Loja semanal: desligada e reset do dev', () => {
  it('desligada: escondida e compra bloqueada para jogadores; o dev vê, confere e testa', () => {
    const { db } = world({ enabled: false });
    expect(db.weekly.view('a')).toMatchObject({ visible: false, offers: [] });
    expect(db.weekly.buy('a', 'qualquer').ok).toBe(false);
    const dv = db.weekly.view(DEV);
    expect(dv).toMatchObject({ visible: true, dev: true, enabled: false });
    expect(dv.offers.length).toBe(5);
    expect(dv.admin).toMatchObject({ published: COSMETICS.filter((c) => !c.exclusive).length, accounts: 1 });
    db.grantShards(DEV, 5000, 'teste');
    expect(db.weekly.buy(DEV, dv.offers[0].id).ok).toBe(true);
  });

  it('reset: só o dev; invalida as ofertas antigas na hora; compras, itens e saldos ficam; calendário mantido', () => {
    const { db } = world();
    db.grantShards('a', 5000, 'apoio');
    const offersA = db.weekly.view('a').offers;
    db.weekly.view('b');
    const bought = db.weekly.buy('a', offersA[0].id);
    if (!bought.ok) throw new Error(bought.error);
    const balance = db.shards('a').balance;
    const rot = db.weekly.rotation();

    expect(db.weekly.reset('a', rot.id)).toMatchObject({ ok: false, error: expect.stringContaining('dev') });
    expect(db.weekly.resetPreview('a').ok).toBe(false);
    expect(db.weekly.resetPreview(DEV)).toEqual({ ok: true, rotationId: rot.id, accounts: 2 });

    const r = db.weekly.reset(DEV, rot.id);
    expect(r).toMatchObject({ ok: true, prev: rot.id, accounts: 2 });
    // confirmação repetida (duplo clique, outra aba): recusada, nada muda
    expect(db.weekly.reset(DEV, rot.id).ok).toBe(false);

    expect(db.weekly.buy('a', offersA[1].id)).toMatchObject({ ok: false, error: expect.stringContaining('rotação') });
    const fresh = db.weekly.view('a');
    expect(fresh.rotation!.id).not.toBe(rot.id);
    expect(fresh.rotation!.endsAt).toBe(rot.endsAt); // mesmo próximo giro do calendário
    expect(fresh.offers.map((o) => o.def.id)).not.toContain(offersA[0].def.id); // já comprado: fora do sorteio
    expect(db.premium.owned('a').map((x) => x.id)).toContain(offersA[0].def.id);
    expect(db.shards('a').balance).toBe(balance);
    // autoria e rotações registradas
    expect(db.weekly.view(DEV).admin!.lastReset).toMatchObject({ actor: DEV, prev: rot.id, next: r.ok ? r.next : -1 });
    expect(db.progress.auditLog(5).some((a) => a.action === 'loja-semanal-reset' && a.staffId === DEV)).toBe(true);
  });
});

describe('Loja semanal: raridades', () => {
  const RARS = ['comum', 'rara', 'epica', 'lendaria', 'mitica'] as const;

  it('catálogo: pelo menos 3 visuais prontos de cada raridade, preço-base pela raridade', () => {
    for (const r of RARS) expect(COSMETICS.filter((c) => c.rarity === r && c.live).length).toBeGreaterThanOrEqual(3);
    for (const c of COSMETICS) expect(c.price).toBe(COSMETIC_RARITY_PRICE[c.rarity]);
    // mais rara = mais cara
    for (let i = 1; i < RARS.length; i++) expect(COSMETIC_RARITY_PRICE[RARS[i]]).toBeGreaterThan(COSMETIC_RARITY_PRICE[RARS[i - 1]]);
  });

  it('toda seleção traz 1 Lendária garantida; Mítica nunca aparece com chance 0', () => {
    const { db } = world();
    db.weekly.setConfig({ rarity: { mythicChancePct: 0 } });
    for (const u of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const offers = db.weekly.view(u).offers;
      expect(offers.length).toBe(5);
      expect(offers.some((o) => o.def.rarity === 'lendaria')).toBe(true);
      expect(offers.some((o) => o.def.rarity === 'mitica')).toBe(false);
    }
  });

  it('chance 100%: exatamente 1 Mítica (nunca duas) e a Lendária continua garantida', () => {
    const { db } = world();
    db.weekly.setConfig({ rarity: { mythicChancePct: 100 } });
    for (const u of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const offers = db.weekly.view(u).offers;
      expect(offers.filter((o) => o.def.rarity === 'mitica').length).toBe(1);
      expect(offers.some((o) => o.def.rarity === 'lendaria')).toBe(true);
    }
  });

  it('sorteio da Mítica segue a chance configurada (30% padrão) e pula o que a conta já tem', () => {
    const cfg = { ...WEEKLY_DEFAULT, slots: 5 };
    const pool = COSMETICS.map((def) => ({ def, price: def.price }));
    let hits = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) if (pickOffers(pool, cfg, (m) => Math.floor(Math.random() * m)).some((x) => x.def.rarity === 'mitica')) hits++;
    expect(hits / N).toBeGreaterThan(0.27);
    expect(hits / N).toBeLessThan(0.33);
    // sem Lendária para ganhar: a vaga vai para o sorteio comum (seleção continua cheia)
    const noLeg = pool.filter((x) => x.def.rarity !== 'lendaria');
    expect(pickOffers(noLeg, { ...cfg, rarity: { guaranteeLegendary: true, mythicChancePct: 0 } }, (m) => m - 1).length).toBe(5);
  });

  it('config de raridade: salva, limita a 0–100 e aparece para o dev', () => {
    const { db } = world();
    expect(db.weekly.config().rarity).toEqual({ guaranteeLegendary: true, mythicChancePct: 30 });
    db.weekly.setConfig({ rarity: { mythicChancePct: 250 } });
    expect(db.weekly.config().rarity.mythicChancePct).toBe(100);
    db.weekly.setConfig({ rarity: { guaranteeLegendary: false } });
    expect(db.weekly.view(DEV).admin!.config.rarity).toEqual({ guaranteeLegendary: false, mythicChancePct: 100 });
  });
});

it('lançamento da Mítica: sobe o 15% gravado para 30% e respeita outro valor da staff', () => {
  for (const [antes, depois] of [[15, 30], [50, 50]]) {
    const db = openDb(':memory:');
    db.weekly.setConfig({ rarity: { mythicChancePct: antes } });
    aplicarLancamentos(db);
    expect(db.weekly.config().rarity).toEqual({ guaranteeLegendary: true, mythicChancePct: depois });
  }
});
