import { PASS_LEVELS, TEMPORADA_1, passXpForLevel, type PassReward, type PassSeasonData } from '@ego/content';
import { describe, expect, it } from 'vitest';
import { aplicarLancamentos, openDb, type Repo } from '../src/index';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 12);

function world() {
  const clock = { t: T0 };
  const db = openDb(':memory:', { now: () => clock.t });
  db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
  db.createCharacter({ discordId: 'b', name: 'B', lineage: 'bachira' });
  return { db, clock };
}

/** Temporada completa: premium em todos os níveis, gratuita nos ímpares. */
function fullSeason(over: Partial<PassSeasonData> = {}): Partial<PassSeasonData> {
  const free: Record<string, PassReward> = {};
  const premium: Record<string, PassReward> = {};
  for (let lv = 1; lv <= PASS_LEVELS; lv++) {
    if (lv % 2) free[lv] = { type: 'moedas', amount: 100 };
    premium[lv] = { type: 'shards', amount: 10 };
  }
  premium[3] = { type: 'cosmetico', id: 'moldura-ouro' };
  premium[4] = { type: 'flow', id: 'coroa_do_campeao' };
  premium[5] = { type: 'item', rarity: 'rara' };
  premium[6] = { type: 'material', material: 'couro', amount: 3 };
  premium[7] = { type: 'xp', amount: 50 };
  return { name: 'Temporada 1', startsAt: T0, endsAt: T0 + 30 * DAY, premiumPrice: 550, claimDays: 7, rewards: { free, premium }, ...over };
}

function publish(db: Repo, id = 's1', over: Partial<PassSeasonData> = {}) {
  expect(db.pass.saveSeason(id, fullSeason(over)).ok).toBe(true);
  const r = db.pass.publish(id, 'staff');
  if (!r.ok) throw new Error(r.error);
}

/** Dá XP de passe até o nível pedido (eventos de partida com refs únicas). */
function reach(db: Repo, uid: string, level: number) {
  const s = db.pass.active()!;
  const need = passXpForLevel(s.data.xpBands, level);
  let i = 0;
  while (db.pass.view(uid).xp < need) db.pass.onEvent(uid, `teste:${uid}:${level}:${i++}`, 'missao-semanal');
}

describe('Passe de Batalha: temporada', () => {
  it('incompleta fica em rascunho; completa publica; sobreposição é recusada; publicada não muda', () => {
    const { db } = world();
    db.pass.saveSeason('s1', { name: 'Rascunho', startsAt: T0, endsAt: T0 + 30 * DAY });
    const r = db.pass.publish('s1', 'staff');
    expect(r.ok).toBe(false);
    expect(db.pass.season('s1')!.status).toBe('rascunho');
    expect(db.pass.season('s1')!.problems.join(' ')).toContain('premium sem recompensa');
    // jogador não vê rascunho
    expect(db.pass.view('a').season).toBeNull();

    db.pass.saveSeason('s1', fullSeason());
    expect(db.pass.publish('s1', 'staff').ok).toBe(true);
    expect(db.pass.saveSeason('s1', { name: 'mudou' }).ok).toBe(false);
    expect(db.pass.setReward('s1', 'free', 2, { type: 'moedas', amount: 1 }).ok).toBe(false);

    db.pass.saveSeason('s2', fullSeason({ startsAt: T0 + 10 * DAY, endsAt: T0 + 40 * DAY }));
    expect(db.pass.publish('s2', 'staff')).toMatchObject({ ok: false, error: expect.stringContaining('Conflita') });
    // recompensa inválida é recusada já no cadastro
    expect(db.pass.setReward('s2', 'premium', 1, { type: 'cosmetico', id: 'nao-existe' }).ok).toBe(false);
    expect(db.pass.importSeason('s3', { rewards: { premium: { 99: { type: 'moedas', amount: 1 } } } }).ok).toBe(false);
  });

  it('exatamente 50 níveis, nas duas trilhas, no mesmo progresso', () => {
    const { db } = world();
    publish(db);
    const v = db.pass.view('a');
    expect(v.levels.length).toBe(50);
    expect(v.levels[0]).toMatchObject({ level: 1, free: { state: 'disponivel' }, premium: { state: 'premium' } });
    expect(v.levels[1].free.state).toBe('vazio');
    expect(v.level).toBe(1);
  });
});

describe('Passe de Batalha: XP pelos eventos de progressão', () => {
  it('partida/treino/missão dão XP de passe; o mesmo evento não soma de novo; XP de personagem não muda', () => {
    const { db } = world();
    publish(db);
    const xpBefore = db.getCharacter('a')!.xpTotal;
    const match = { matchRef: 'sala1:42', discordId: 'a', lineage: 'isagi', raw: 30, result: 'win' as const, vsBots: true, difficulty: 'facil' as const, stats: { goals: 1, assists: 0, passesOk: 2, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 } };
    db.progress.recordMatch(match);
    const cfg = db.pass.xpConfig();
    const afterMatch = db.pass.view('a').xp;
    expect(afterMatch).toBeGreaterThanOrEqual(cfg.partida + cfg.vitoria);
    // reprocessar a mesma partida (reinício, reenvio): nada
    db.progress.recordMatch(match);
    db.pass.onEvent('a', 'partida:sala1:42:a', 'partida', { wins: 1 });
    expect(db.pass.view('a').xp).toBe(afterMatch);
    db.progress.recordDrill({ drillRef: 'd1', discordId: 'a', lineage: 'isagi', drill: 'finalizacao', level: 1, raw: 10 });
    expect(db.pass.view('a').xp).toBeGreaterThanOrEqual(afterMatch + cfg.treino);
    // XP de personagem é outro sistema (partida e treino não dão XP de personagem; missões dão, mas pelo xp_ledger)
    const ledgerChar = db.progress.xp.history('a', { limit: 50 }).filter((h) => h.kind === 'char');
    expect(db.getCharacter('a')!.xpTotal - xpBefore).toBe(ledgerChar.reduce((s, h) => s + h.delta, 0));
    // a outra conta não ganhou nada
    expect(db.pass.view('b').xp).toBe(0);
  });

  it('XP vai para a temporada ativa no momento do evento; sem temporada não conta; para no nível 50', () => {
    const { db, clock } = world();
    publish(db, 's1', { startsAt: T0 + DAY, endsAt: T0 + 10 * DAY });
    expect(db.pass.onEvent('a', 'antes', 'rp-mensagem')).toBe(0);
    clock.t = T0 + 2 * DAY;
    expect(db.pass.onEvent('a', 'durante', 'rp-mensagem')).toBeGreaterThan(0);
    reach(db, 'a', 50);
    const max = passXpForLevel(db.pass.active()!.data.xpBands, 50);
    db.pass.onEvent('a', 'extra', 'missao-semanal');
    expect(db.pass.view('a')).toMatchObject({ level: 50, xp: max, max: true });
    clock.t = T0 + 11 * DAY;
    expect(db.pass.onEvent('a', 'depois', 'rp-mensagem')).toBe(0);
  });

  it('staff configura quanto cada atividade vale (0 = não conta)', () => {
    const { db } = world();
    publish(db);
    db.pass.setXp('rp-mensagem', 0);
    expect(db.pass.onEvent('a', 'c1', 'rp-mensagem')).toBe(0);
    db.pass.setXp('rp-mensagem', 333);
    expect(db.pass.onEvent('a', 'c2', 'rp-mensagem')).toBe(333);
    expect(db.pass.onEvent('a', 'x', 'desconhecido')).toBe(0);
  });
});

describe('Passe de Batalha: premium e resgates', () => {
  it('premium: confere saldo, debita e ativa juntos; compra repetida não cobra; libera os níveis já alcançados', () => {
    const { db } = world();
    publish(db);
    reach(db, 'a', 20);
    expect(db.pass.view('a')).toMatchObject({ level: 20, canBuy: true, premiumUnlockNow: 20 });
    expect(db.pass.buyPremium('a')).toMatchObject({ ok: false, error: expect.stringContaining('550') });
    db.grantShards('a', 600, 'apoio');
    // a página mostrou outra temporada: recusa sem cobrar
    expect(db.pass.buyPremium('a', 'outra').ok).toBe(false);
    const r = db.pass.buyPremium('a', 's1');
    expect(r).toMatchObject({ ok: true, balance: 50, unlocked: 20 });
    // o mesmo pedido de novo (clique duplo / Perfil e loja juntos): recusado, saldo intacto
    expect(db.pass.buyPremium('a').ok).toBe(false);
    expect(db.pass.buyPremium('a', 's1').ok).toBe(false);
    expect(db.shards('a').balance).toBe(50);
    expect(db.shards('a').history.filter((h) => h.reason.startsWith('Passe de Batalha Premium')).length).toBe(1);
    const v = db.pass.view('a');
    expect(v).toMatchObject({ premium: true, canBuy: false, level: 20 });
    expect(v.claimable.premium).toBe(20);
    expect(v.levels[20].premium.state).toBe('bloqueado');
    // segue com o mesmo progresso
    reach(db, 'a', 21);
    expect(db.pass.view('a').claimable.premium).toBe(21);
  });

  it('cada recompensa sai uma vez por conta, temporada, nível e trilha; entrega e gravação juntas', () => {
    const { db } = world();
    publish(db);
    reach(db, 'a', 7);
    db.grantShards('a', 550, 'apoio');
    db.pass.buyPremium('a');
    const coins = db.getCharacter('a')!.coins;
    expect(db.pass.claim('a', 1, 'free')).toMatchObject({ ok: true, label: '100 moedas' });
    expect(db.pass.claim('a', 1, 'free')).toMatchObject({ ok: false, error: expect.stringContaining('já foi resgatada') });
    expect(db.getCharacter('a')!.coins).toBe(coins + 100);
    expect(db.pass.claim('a', 8, 'premium').ok).toBe(false); // nível não alcançado
    expect(db.pass.claim('a', 2, 'free').ok).toBe(false); // sem recompensa

    // os tipos da economia/inventário
    const items = db.items('a').length;
    const all = db.pass.claimAll('a');
    if (!all.ok) throw new Error(all.error);
    expect(all.claimed.length).toBe(3 + 7); // gratuita 3,5,7 + premium 1..7
    expect(db.premium.owned('a').map((x) => x.id)).toContain('moldura-ouro');
    expect(db.getCharacter('a')!.flows.owned.coroa_do_campeao).toBe(1);
    expect(db.items('a').length).toBe(items + 1);
    expect(db.getCharacter('a')!.materials.couro).toBeGreaterThanOrEqual(3);
    expect(db.progress.xp.history('a', { limit: 50 }).some((h) => h.ref === 'passe:s1:7:premium')).toBe(true);
    // nada mais para resgatar; o estado é o mesmo para qualquer tela (site e /passe leem a mesma view)
    expect(db.pass.claimAll('a').ok).toBe(false);
    expect(db.pass.view('a').levels.slice(0, 7).every((l) => l.premium.state === 'resgatado')).toBe(true);
  });

  it('Flow repetido vira Shards; entrega que falha desfaz o resgate', () => {
    const { db } = world();
    publish(db);
    reach(db, 'a', 4);
    db.grantShards('a', 550, 'apoio');
    db.pass.buyPremium('a');
    const c = db.getCharacter('a')!;
    c.flows.owned.coroa_do_campeao = 1;
    db.saveCharacter(c);
    const before = db.shards('a').balance;
    expect(db.pass.claim('a', 4, 'premium')).toMatchObject({ ok: true, note: expect.stringContaining('já tinha') });
    expect(db.shards('a').balance).toBeGreaterThan(before);
    // conta sem ficha não resgata
    db.deleteCharacter('a');
    expect(db.pass.claim('a', 1, 'free').ok).toBe(false);
  });

  it('depois do fim: resgata o que já desbloqueou durante o período configurado; não vende premium nem soma XP', () => {
    const { db, clock } = world();
    publish(db, 's1', { claimDays: 3 });
    reach(db, 'a', 5);
    clock.t = T0 + 31 * DAY;
    const v = db.pass.view('a');
    expect(v.season?.phase).toBe('resgate');
    expect(v.canBuy).toBe(false);
    db.grantShards('a', 999, 'apoio');
    expect(db.pass.buyPremium('a').ok).toBe(false);
    expect(db.pass.onEvent('a', 'tarde', 'rp-mensagem')).toBe(0);
    expect(db.pass.claim('a', 5, 'free').ok).toBe(true);
    clock.t = T0 + 34 * DAY;
    expect(db.pass.view('a').season).toBeNull();
    expect(db.pass.claim('a', 3, 'free').ok).toBe(false);
  });
});

describe('Passe de Batalha: giros e visuais exclusivos', () => {
  it('a Temporada 1 importa completa', () => {
    const { db } = world();
    expect(db.pass.importSeason('t1', TEMPORADA_1).ok).toBe(true);
    expect(db.pass.season('t1')!.problems).toEqual([]);
  });

  it('giro do passe vira giro grátis; visual exclusivo chega pelo passe e nunca fica à venda', () => {
    const { db } = world();
    expect(db.pass.importSeason('x', { rewards: { free: { 1: { type: 'giro', kind: 'nada', amount: 1 } } } }).ok).toBe(false);
    const base = fullSeason();
    base.rewards!.free[1] = { type: 'giro', kind: 'traco', amount: 2 };
    base.rewards!.premium[1] = { type: 'cosmetico', id: 'aura-desafiante' };
    expect(db.pass.saveSeason('s1', base).ok).toBe(true);
    expect(db.pass.publish('s1', 'staff').ok).toBe(true);

    const antes = db.getCharacter('a')!.freeRolls.traco;
    expect(db.pass.claim('a', 1, 'free').ok).toBe(true);
    expect(db.getCharacter('a')!.freeRolls.traco).toBe(antes + 2);

    expect(db.premium.catalog('a').find((x) => x.def.id === 'aura-desafiante')!.onSale).toBe(false);
    db.grantShards('a', 550, 'teste');
    expect(db.pass.buyPremium('a').ok).toBe(true);
    expect(db.pass.claim('a', 1, 'premium').ok).toBe(true);
    expect(db.premium.catalog('a').find((x) => x.def.id === 'aura-desafiante')!.owned).toBe(true);
  });
});

describe('Lançamento da Temporada 1', () => {
  it('importa, publica e abre a Vitrine Secreta uma vez só', () => {
    const db = openDb(':memory:', { now: () => Date.parse('2026-12-22T12:00:00-03:00') });
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    expect(db.weekly.config().enabled).toBe(false);
    const log = aplicarLancamentos(db);
    expect(log.join(' ')).toContain('temporada publicada');
    expect(db.pass.active()?.id).toBe('temporada-1');
    expect(db.weekly.config().enabled).toBe(true);
    expect(db.weekly.view('a').visible).toBe(true);
    expect(aplicarLancamentos(db)).toEqual([]);
  });
});
