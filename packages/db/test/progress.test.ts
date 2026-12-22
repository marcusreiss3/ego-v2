import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  getLineage,
  levelFromXp,
  masteryForLevel,
  masteryGain,
  MASTERY_FARM,
  PRESTIGE_XP,
  trainingPointLimit,
  XP_CAP,
  xpForLevel,
  xpToNext,
} from '@ego/content';
import { describe, expect, it } from 'vitest';
import { capsOf, dayKey, legacyXpTotal, openDb, totalPoints, weekKey, type Repo } from '../src/index';

// Segunda, 7/12/2026, 12:00 em São Paulo (15:00 UTC)
const T0 = Date.UTC(2026, 11, 7, 15, 0, 0);
const MIN = 60_000;
const DAY = 86_400_000;

function clockDb(file = ':memory:') {
  const clock = { t: T0 };
  const db = openDb(file, { now: () => clock.t });
  return { db, clock };
}

const VOCAB = (
  'bola campo chute passe drible zagueiro goleiro area grama torcida apito juiz tatica pressao contra ataque defesa lateral ponta meia ' +
  'atacante treino suor folego corrida sprint marcacao cobertura escanteio falta penalti cabecada voleio trivela chapeu caneta finta ' +
  'olhar respiro coragem medo raiva calma foco ritmo tempo espaco linha diagonal vertical profundidade amplitude rival parceiro capitao ' +
  'tecnico vestiario chuva vento sol noite estadio arquibancada grito silencio coracao mente corpo perna joelho tornozelo ombro peito'
).split(' ');

let seq = 0;
/** Texto de RP com 25 palavras diferentes a cada chamada (nunca "repetido"). */
function rpText(): string {
  const s = seq++;
  const ws: string[] = [];
  for (let i = 0; i < 25; i++) ws.push(VOCAB[(s * 31 + i * 7 + (s % 5)) % VOCAB.length] + (i % 3 === 0 ? String.fromCharCode(97 + ((s + i) % 26)) : ''));
  return `${ws.join(' ')} e ${s} lances depois o jogo seguia intenso.`;
}

/** Sorteio fixo: 25 XP por mensagem. */
const rng25 = () => 10 / 16;
let mid = 1000;
function say(db: Repo, author: string, channel: string, at: number, content = rpText()) {
  return db.progress.rp.onMessage({ messageId: String(mid++), authorId: author, channelId: channel, content, createdAt: at }, rng25);
}

function withChars(db: Repo, ...ids: string[]) {
  for (const id of ids) db.createCharacter({ discordId: id, name: id, lineage: 'isagi' });
}

describe('curva de XP, nível e prestígio', () => {
  it('fórmula 400 + 80 × (nível − 1) e nível pelo XP acumulado', () => {
    expect(xpToNext(1)).toBe(400);
    expect(xpToNext(10)).toBe(400 + 80 * 9);
    expect(xpForLevel(2)).toBe(400);
    expect(xpForLevel(3)).toBe(880);
    expect(XP_CAP).toBe(113_680);
    expect(levelFromXp(879)).toMatchObject({ level: 2, into: 479, need: 480 });
    expect(levelFromXp(880)).toMatchObject({ level: 3, into: 0 });
  });

  it('nível 50 é o máximo; o excedente vira prestígio sem ser descartado', () => {
    const info = levelFromXp(XP_CAP + PRESTIGE_XP * 2 + 5);
    expect(info.level).toBe(50);
    expect(info.prestige).toMatchObject({ level: 2, into: 5, xp: PRESTIGE_XP * 2 + 5 });
    const { db } = clockDb();
    withChars(db, 'u');
    db.grantXp('u', XP_CAP + 1234);
    const c = db.getCharacter('u')!;
    expect(c.level).toBe(50);
    expect(c.xpTotal).toBe(XP_CAP + 1234);
    expect(db.progress.snapshot('u')!.prestige.xp).toBe(1234);
  });

  it('fichas da curva antiga mantêm o nível ao migrar para xpTotal', () => {
    expect(levelFromXp(legacyXpTotal(12, 50)).level).toBe(12);
    expect(levelFromXp(legacyXpTotal(1, 0)).level).toBe(1);
    expect(levelFromXp(legacyXpTotal(50, 0)).level).toBe(50);
  });

  it('ficha antiga gravada no banco migra: mantém nível, atributos e pontos livres', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-mig-'));
    const file = join(dir, 'ego.db');
    try {
      const a = openDb(file);
      const fresh = a.createCharacter({ discordId: 'old', name: 'Old', lineage: 'isagi' });
      // formato antigo: sem xpTotal/spent/trained/builds; nível 12 pela curva antiga e attrs = 3 + distribuídos
      const legacy: Record<string, unknown> = { ...fresh, level: 12, xp: 50, attrs: { finalizacao: 9, passe: 7, drible: 5, velocidade: 4, defesa: 3, fisico: 3, reflexo: 3 }, freePoints: 0 };
      for (const k of ['xpTotal', 'spent', 'trained', 'builds']) delete legacy[k];
      const pts = 6 + 4 + 2 + 1;
      a.close();

      const raw = new DatabaseSync(file);
      raw.prepare('UPDATE character SET data = ?, level = 12 WHERE discord_id = ?').run(JSON.stringify(legacy), 'old');
      raw.close();
      const b = openDb(file);
      const c = b.getCharacter('old')!;
      expect(c.level).toBe(12);
      expect(c.attrs).toMatchObject({ finalizacao: 9, passe: 7, drible: 5, velocidade: 4 });
      expect(c.spent.finalizacao).toBe(6);
      expect(c.trained.finalizacao).toBe(0);
      expect(c.freePoints).toBe(totalPoints(c) - pts);
      expect(levelFromXp(c.xpTotal).level).toBe(12);
      b.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('o mesmo pagamento (mesma ref) nunca entra duas vezes no xp_ledger', () => {
    const { db } = clockDb();
    withChars(db, 'u');
    expect(db.progress.xp.award('u', 300, 'evento', 'evento:x', 'teste').applied).toBe(true);
    expect(db.progress.xp.award('u', 300, 'evento', 'evento:x', 'teste').applied).toBe(false);
    expect(db.getCharacter('u')!.xpTotal).toBe(300);
    expect(db.progress.xp.history('u').length).toBe(1);
  });
});

describe('RP automático', () => {
  it('valida mensagens: curta, comando, repetida, rápida demais e bot não contam', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.progress.rp.setChannel('rp1', 'rp', 'staff');
    expect(say(db, 'a', 'rp1', T0, 'oi tudo bem').reason).toBe('curta');
    expect(say(db, 'a', 'rp1', T0 + MIN, `!rank ${rpText()}`).reason).toBe('comando');
    expect(say(db, 'a', 'rp1', T0 + 2 * MIN, 'palavra '.repeat(40)).reason).toBe('repetitiva');
    const text = rpText();
    expect(say(db, 'a', 'rp1', T0 + 3 * MIN, text).valid).toBe(true);
    expect(say(db, 'a', 'rp1', T0 + 3 * MIN + 10_000).reason).toBe('rápida demais');
    expect(say(db, 'a', 'rp1', T0 + 5 * MIN, text).reason).toBe('repetida');
    expect(db.progress.rp.onMessage({ messageId: 'bot1', authorId: 'a', channelId: 'rp1', content: rpText(), createdAt: T0 + 6 * MIN, isBot: true }).valid).toBe(false);
    // canal não configurado não conta
    expect(say(db, 'a', 'outro', T0 + 7 * MIN).kind).toBeNull();
    // jeitos comuns de narrar não são comando
    for (const [i, t] of ['- Chega de treino por hoje, vamos para casa descansar.', '... o atacante respira fundo e encara o goleiro.', '*Ele caminha devagar até a quadra vazia de Tokyo.*'].entries())
      expect(say(db, 'a', 'rp1', T0 + (8 + i) * MIN, t).xp).toBe(25);
  });

  it('cada mensagem sorteia de 15 a 30 XP', () => {
    const roll = (r: number) => {
      const { db } = clockDb();
      withChars(db, 'a');
      db.progress.rp.setChannel('rp1', 'rp', 'staff');
      return db.progress.rp.onMessage({ messageId: 'x', authorId: 'a', channelId: 'rp1', content: rpText(), createdAt: T0 }, () => r).xp;
    };
    expect([roll(0), roll(0.5), roll(0.9999)]).toEqual([15, 23, 30]);
  });

  it('cada mensagem paga na hora, sozinho e com qualquer intervalo, até 500 por dia', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.progress.rp.setChannel('rp1', 'rp', 'staff');
    for (let i = 0; i < 20; i++) expect(say(db, 'a', 'rp1', T0 + i * MIN).xp).toBe(25);
    expect(say(db, 'a', 'rp1', T0 + 20 * MIN)).toMatchObject({ xp: 0, reason: 'limite do dia' });
    const rpXp = () => db.progress.xp.totalsBySource('a').find((s) => s.source === 'rp')!.xp;
    expect(rpXp()).toBe(500);
    expect(db.progress.rp.dailyGoal('a')).toMatchObject({ xp: 500, messages: 20, goal: 500, completed: true });
    // no dia seguinte volta a pagar
    expect(say(db, 'a', 'rp1', T0 + DAY).xp).toBe(25);
  });

  it('categoria configurada vale para os canais e posts dentro dela; sem XP vence', () => {
    const { db } = clockDb();
    db.progress.rp.setChannel('cat', 'rp', 'staff');
    db.progress.rp.setChannel('off', 'bloqueado', 'staff');
    expect(db.progress.rp.channelKind('canal-na-cat', ['cat'])).toBe('rp');
    expect(db.progress.rp.channelKind('post', ['forum', 'cat'])).toBe('rp');
    expect(db.progress.rp.channelKind('off', ['cat'])).toBe('bloqueado');
  });

  it('reabrir o banco: a mesma mensagem não paga de novo, canal de treino vira RP e a Narrativa antiga é convertida', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-rp-'));
    const file = join(dir, 'ego.db');
    try {
      const a = clockDb(file);
      withChars(a.db, 'a');
      a.db.progress.rp.setChannel('rp1', 'rp', 'staff');
      const m1 = { messageId: 'm1', authorId: 'a', channelId: 'rp1', content: rpText(), createdAt: T0 };
      expect(a.db.progress.rp.onMessage(m1, rng25).xp).toBe(25);
      a.db.close();
      const raw = new DatabaseSync(file);
      raw.exec("INSERT INTO rp_channel VALUES ('t1', 'treino', 'staff', 0)");
      raw.exec("UPDATE mission_progress SET goal = 1, progress = 0 WHERE mission_id = 'd_narrativa'");
      raw.exec("UPDATE mission_progress SET goal = 5, progress = 2 WHERE mission_id = 'w_narrativa'");
      raw.close();
      for (let i = 0; i < 2; i++) {
        const b = clockDb(file);
        expect(b.db.progress.rp.onMessage(m1).reason).toBe('já processada');
        expect(b.db.getCharacter('a')!.xpTotal).toBe(25);
        expect(b.db.progress.rp.channelKind('t1')).toBe('rp');
        const v = b.db.progress.missions.view('a');
        expect(v.daily.missions[0]).toMatchObject({ missionId: 'd_narrativa', goal: 5, progress: 0 });
        expect(v.weekly.missions[0]).toMatchObject({ missionId: 'w_narrativa', goal: 30, progress: 12 });
        b.db.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('missões', () => {
  it('RP sozinho: 5 mensagens fecham a Narrativa do dia e 10 valem como o treino do dia', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.progress.rp.setChannel('rp1', 'rp', 'staff');
    const daily = (cat: string) => db.progress.missions.view('a').daily.missions.find((m) => m.def.category === cat)!;
    for (let i = 0; i < 4; i++) say(db, 'a', 'rp1', T0 + i * MIN);
    expect(daily('narrativa')).toMatchObject({ progress: 4, completedAt: null });
    say(db, 'a', 'rp1', T0 + 4 * MIN);
    expect(daily('narrativa').completedAt).toBeTruthy();
    for (let i = 5; i < 9; i++) expect(say(db, 'a', 'rp1', T0 + i * MIN).trainingSession).toBe(false);
    expect(daily('treinamento').completedAt).toBeNull();
    expect(say(db, 'a', 'rp1', T0 + 9 * MIN).trainingSession).toBe(true);
    expect(daily('treinamento').completedAt).toBeTruthy();
    // foco escolhido depois das 10: a próxima mensagem ainda conta hoje, uma vez só
    expect(db.progress.chooseFocus('a', 'passe').ok).toBe(true);
    for (let i = 10; i < 13; i++) say(db, 'a', 'rp1', T0 + i * MIN);
    expect(db.progress.training.view('a')!.sessionDays).toEqual([dayKey(T0)]);
    expect(db.progress.missions.view('a').weekly.missions.find((m) => m.def.category === 'narrativa')!.progress).toBe(13);
  });

  it('aumento de XP: ao reabrir o banco, só as missões não iniciadas do período atual mudam', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-xp-'));
    const file = join(dir, 'ego.db');
    try {
      const a = clockDb(file);
      withChars(a.db, 'a');
      a.db.progress.missions.view('a'); // período antigo (7/12)
      a.clock.t = Date.UTC(2026, 11, 21, 15);
      a.db.progress.missions.view('a');
      a.db.close();
      const raw = new DatabaseSync(file);
      raw.exec("UPDATE mission_progress SET xp = CASE WHEN period = 'daily' THEN 50 WHEN mission_id = 'w_bonus' THEN 200 ELSE 150 END");
      raw.exec("UPDATE mission_progress SET progress = 2 WHERE mission_id IN ('d_narrativa', 'w_narrativa')");
      raw.exec("UPDATE mission_progress SET progress = 1, completed_at = 1, rewarded_at = 1 WHERE mission_id = 'd_treino'");
      raw.exec("UPDATE mission_progress SET progress = 0, rewarded_at = 1 WHERE mission_id = 'w_competitiva'"); // já paga e zerada pela staff
      raw.close();
      for (let i = 0; i < 2; i++) {
        const b = clockDb(file);
        const antigas = b.db.progress.missions.view('a');
        expect([...antigas.daily.missions, antigas.daily.bonus].map((m) => m.xp)).toEqual([50, 50, 50, 50]);
        b.clock.t = Date.UTC(2026, 11, 21, 15);
        const v = b.db.progress.missions.view('a');
        expect([...v.daily.missions, v.daily.bonus].map((m) => m.xp)).toEqual([50, 50, 125, 125]);
        expect([...v.weekly.missions, v.weekly.bonus].map((m) => m.xp)).toEqual([150, 500, 150, 700]);
        b.db.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a mesma missão no mesmo período paga cada jogador, não só o primeiro que concluir', () => {
    const { db } = clockDb();
    withChars(db, 'a', 'b');
    for (const id of ['a', 'b']) {
      const before = db.getCharacter(id)!;
      db.progress.missions.applyEvent(id, `partida:1:${id}`, 'partida', { competitive: 1 });
      const after = db.getCharacter(id)!;
      expect(after.xpTotal - before.xpTotal).toBe(500);
      expect(after.coins - before.coins).toBe(400);
      expect((after.materials.essencia_rara ?? 0) - (before.materials.essencia_rara ?? 0)).toBe(1);
      // zerar e concluir de novo não paga outra vez
      db.progress.missions.reset(id, 'w_competitiva');
      db.progress.missions.applyEvent(id, `partida:2:${id}`, 'partida', { competitive: 1 });
      expect(db.getCharacter(id)!.xpTotal).toBe(after.xpTotal);
    }
  });

  it('missões atrasadas: paga só quem não recebeu, uma vez, com moedas e materiais', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-atraso-'));
    const file = join(dir, 'ego.db');
    try {
      const { db } = clockDb(file);
      withChars(db, 'a', 'b', 'c');
      const zero = db.getCharacter('b')!;
      db.progress.missions.applyEvent('a', 'partida:1:a', 'partida', { competitive: 1 });
      const a = db.getCharacter('a')!;
      db.progress.missions.view('b');
      db.progress.missions.applyEvent('c', 'partida:1:c', 'partida', { competitive: 1 }); // já paga com a chave nova
      const c = db.getCharacter('c')!;
      const raw = new DatabaseSync(file);
      // como o erro deixava o banco: 'a' pago com a chave antiga, 'b' concluída e marcada sem pagamento
      raw.exec("UPDATE xp_ledger SET ref = replace(ref, ':w_competitiva:a', ':w_competitiva') WHERE discord_id = 'a'");
      raw.exec("UPDATE mission_progress SET progress = 1, completed_at = 1, rewarded_at = 1 WHERE discord_id = 'b' AND mission_id = 'w_competitiva'");
      raw.close();
      expect(db.progress.missions.payMissed()).toEqual({ missions: 1, players: 1, xp: 500 });
      expect(db.progress.missions.payMissed()).toEqual({ missions: 0, players: 0, xp: 0 });
      const b = db.getCharacter('b')!;
      expect(b.xpTotal - zero.xpTotal).toBe(500);
      expect(b.level).toBe(2);
      expect(b.coins - zero.coins).toBe(400);
      expect((b.materials.essencia_rara ?? 0) - (zero.materials.essencia_rara ?? 0)).toBe(1);
      for (const x of [a, c]) expect(db.getCharacter(x.discordId)).toMatchObject({ xpTotal: x.xpTotal, coins: x.coins, materials: x.materials });
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('aumento de XP: quem já tinha começado recebe a diferença uma vez e segue no valor novo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ego-aumento-'));
    const file = join(dir, 'ego.db');
    try {
      const { db, clock } = clockDb(file);
      withChars(db, 'a', 'b', 'c');
      const m = db.progress.missions;
      const raw = new DatabaseSync(file);
      const antigo = "UPDATE mission_progress SET xp = CASE WHEN period = 'daily' THEN 50 WHEN mission_id = 'w_bonus' THEN 200 ELSE 150 END";
      // dia e semana anteriores ao aumento: não entram
      m.view('a');
      raw.exec(antigo);
      m.applyEvent('a', 'treino:velho', 'treino', { trainings: 1 });
      clock.t = Date.UTC(2026, 11, 21, 15);
      for (const id of ['a', 'b', 'c']) m.view(id);
      raw.exec(antigo);
      m.applyEvent('a', 'treino:1', 'treino', { trainings: 1 }); // diária paga a 50
      m.applyEvent('a', 'partida:1', 'partida', { competitive: 1 }); // semanal paga a 150
      m.applyEvent('a', 'rp:1', 'rp-mensagem', { rpMessages: 2 }); // em andamento
      // 'a' pago com a chave antiga; 'b' marcada como paga sem pagamento
      raw.exec("UPDATE xp_ledger SET ref = replace(ref, ':w_competitiva:a', ':w_competitiva') WHERE discord_id = 'a'");
      raw.exec("UPDATE mission_progress SET progress = 1, completed_at = 1, rewarded_at = 1 WHERE discord_id = 'b' AND mission_id = 'd_treino' AND period_key = 'd:2026-12-21'");
      raw.close();
      const xpOf = (id: string) => db.getCharacter(id)!.xpTotal;
      const antes = { a: xpOf('a'), b: xpOf('b'), c: xpOf('c') };
      expect(m.payRaise()).toMatchObject({ missions: 2, players: 1, xp: 75 + 350 });
      expect(m.payRaise()).toEqual({ missions: 0, players: 0, xp: 0, raised: 0 });
      expect(xpOf('a') - antes.a).toBe(425);
      expect([xpOf('b'), xpOf('c')]).toEqual([antes.b, antes.c]);
      for (const id of ['a', 'b', 'c']) {
        const v = m.view(id);
        expect([...v.daily.missions, v.daily.bonus].map((x) => x.xp)).toEqual([125, 125, 125, 125]);
        expect([...v.weekly.missions, v.weekly.bonus].map((x) => x.xp)).toEqual([500, 500, 500, 700]);
      }
      expect(m.history('a', 'd:2026-12-07').map((x) => x.xp)).toEqual([50, 50, 50, 50]);
      // a que estava em andamento paga o valor novo ao concluir
      const meio = xpOf('a');
      m.applyEvent('a', 'rp:2', 'rp-mensagem', { rpMessages: 3 });
      expect(xpOf('a') - meio).toBe(125);
      // a sem pagamento, num acerto futuro, recebe o valor novo inteiro uma vez
      expect(m.payMissed()).toEqual({ missions: 1, players: 1, xp: 125 });
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('três diárias completas dão 500 XP no total com o bônus, uma vez só', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.setSetting('missoes.campo_diaria', 'd_jogar3');
    const p = db.progress;
    p.missions.applyEvent('a', 'rp:x', 'rp-mensagem', { rpMessages: 5 });
    p.missions.applyEvent('a', 'treino:x', 'treino', { trainings: 1 });
    for (let i = 0; i < 3; i++) p.missions.applyEvent('a', `partida:${i}`, 'partida', { matches: 1 });
    const v = p.missions.view('a');
    expect(v.daily.done).toBe(3);
    expect(v.daily.bonus.completedAt).toBeTruthy();
    const daily = p.xp.history('a', { kind: 'char', limit: 50 }).filter((h) => h.ref.startsWith('missao:d:'));
    expect(daily.reduce((s, h) => s + h.delta, 0)).toBe(500);
    // repetir eventos não paga de novo
    p.missions.applyEvent('a', 'rp:x', 'rp-mensagem', { rpMessages: 5 });
    p.missions.applyEvent('a', 'rp:y', 'rp-mensagem', { rpMessages: 5 });
    const again = p.xp.history('a', { kind: 'char', limit: 50 }).filter((h) => h.ref.startsWith('missao:d:'));
    expect(again.length).toBe(4);
  });

  it('partida comum conta para Campo; partida oficial não (mas conta para a Competitiva); a mesma partida paga uma vez', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.setSetting('missoes.campo_diaria', 'd_vencer1');
    const stats = { goals: 1, assists: 0, passesOk: 4, dribblesOk: 1, tacklesOk: 0, interceptions: 0, saves: 0 };
    const official = db.progress.recordMatch({ matchRef: 'of1', discordId: 'a', lineage: 'isagi', raw: 123, result: 'win', vsBots: true, difficulty: 'normal', official: true, stats });
    let v = db.progress.missions.view('a');
    expect(v.daily.missions.find((m) => m.def.category === 'campo')!.progress).toBe(0);
    expect(v.weekly.missions.find((m) => m.def.category === 'competitiva')!.completedAt).toBeTruthy();
    expect(official.mastery.gain).toBe(123);
    db.progress.recordMatch({ matchRef: 'm1', discordId: 'a', lineage: 'isagi', raw: 123, result: 'win', vsBots: true, difficulty: 'normal', stats });
    const dup = db.progress.recordMatch({ matchRef: 'm1', discordId: 'a', lineage: 'isagi', raw: 123, result: 'win', vsBots: true, difficulty: 'normal', stats });
    expect(dup.mastery.applied).toBe(false);
    v = db.progress.missions.view('a');
    expect(v.daily.missions.find((m) => m.def.category === 'campo')!.completedAt).toBeTruthy();
    expect(db.progress.mastery.xpOf('a', 'isagi')).toBe(246);
  });

  it('partidas não dão XP de personagem diretamente', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.setSetting('missoes.campo_diaria', 'd_jogar3');
    const stats = { goals: 0, assists: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 };
    db.progress.recordMatch({ matchRef: 'm1', discordId: 'a', lineage: 'isagi', raw: 83, result: 'loss', vsBots: true, difficulty: 'normal', stats });
    // nenhum XP de personagem: a partida só avança a missão (3 partidas para concluir)
    const char = db.progress.xp.history('a', { kind: 'char' });
    expect(char).toEqual([]);
  });

  it('diárias viram à meia-noite de São Paulo e semanais no domingo 00:00; o histórico fica', () => {
    // 23:59 de sábado em SP = 02:59 de domingo em UTC
    const sat = Date.UTC(2026, 11, 13, 2, 59);
    const sun = Date.UTC(2026, 11, 13, 3, 0);
    expect(dayKey(sat)).toBe('2026-12-12');
    expect(dayKey(sun)).toBe('2026-12-13');
    expect(weekKey(sat)).toBe('2026-12-06');
    expect(weekKey(sun)).toBe('2026-12-13');
    const { db, clock } = clockDb();
    withChars(db, 'a');
    clock.t = sat;
    db.progress.missions.applyEvent('a', 'rp:1', 'rp-mensagem', { rpMessages: 5 });
    const before = db.progress.missions.view('a');
    expect(before.weekly.key).toBe('w:2026-12-06');
    clock.t = sun;
    const after = db.progress.missions.view('a');
    expect(after.weekly.key).toBe('w:2026-12-13');
    expect(after.daily.missions.every((m) => !m.completedAt)).toBe(true);
    expect(db.progress.missions.history('a', 'w:2026-12-06').find((m) => m.def.category === 'narrativa')!.progress).toBe(5);
  });
});

describe('maestria (regra C)', () => {
  it('curva: nível 30 com 22.040 XP acumulado', () => {
    expect(masteryForLevel(30)).toBe(22_040);
    expect(masteryForLevel(2)).toBe(200);
  });

  it('10 atividades integrais, 11–30 pela metade, depois nada; tetos de 1.500 e 400 de treino', () => {
    const z = { activities: 0, drills: 0, xp: 0, drillXp: 0 };
    expect(masteryGain(100, z, 'match').gain).toBe(100);
    expect(masteryGain(100, { ...z, activities: 10 }, 'match').gain).toBe(50);
    expect(masteryGain(100, { ...z, activities: 30 }, 'match').gain).toBe(0);
    expect(masteryGain(100, { ...z, activities: 3, drills: 3 }, 'drill').gain).toBe(25);
    expect(masteryGain(100, { ...z, activities: 12, drills: 3 }, 'drill').gain).toBe(12); // 50% × 25%
    expect(masteryGain(100, { ...z, xp: 1450 }, 'match').gain).toBe(50);
    expect(masteryGain(118, { ...z, drillXp: 350 }, 'drill').gain).toBe(50);
  });

  it('cenário do dia: 30 partidas de vitória (~123) somam 1.230 + 1.230 → corta em 1.500', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    let sum = 0;
    for (let i = 0; i < 35; i++) sum += db.progress.mastery.award('a', 'isagi', 123, 'match', `m${i}`, 'teste').gain;
    // 10 × 123 = 1230; depois 50% (61 cada) até bater 1.500; 31ª em diante = 0
    expect(sum).toBe(MASTERY_FARM.dailyCap);
    expect(db.progress.mastery.today('a')).toMatchObject({ activities: 35, xp: 1500 });
  });

  it('cenário de treinos: 3 integrais (~118), 4º em diante a 25%, teto de 400 vindo de treino', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    const gains = Array.from({ length: 8 }, (_, i) => db.progress.mastery.award('a', 'isagi', 118, 'drill', `d${i}`, 't').gain);
    expect(gains.slice(0, 3)).toEqual([118, 118, 118]);
    expect(gains[3]).toBe(29);
    expect(gains.reduce((s, g) => s + g, 0)).toBe(400);
  });

  it('o teto diário é compartilhado entre as linhagens e a maestria não some ao tirar a linhagem', () => {
    const { db, clock } = clockDb();
    withChars(db, 'a');
    for (let i = 0; i < 10; i++) db.progress.mastery.award('a', 'isagi', 150, 'match', `x${i}`, 't');
    const g = db.progress.mastery.award('a', 'bachira', 150, 'match', 'y', 't');
    expect(g.gain).toBe(0); // 1.500 já ganhos hoje (Isagi), mesmo sendo outra linhagem
    clock.t += DAY;
    expect(db.progress.mastery.award('a', 'bachira', 150, 'match', 'z', 't').gain).toBe(150);
    expect(db.progress.mastery.xpOf('a', 'isagi')).toBe(1500);
  });

  it('a linhagem do início da atividade recebe o XP, mesmo trocando a principal no meio', () => {
    const { db } = clockDb();
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    const c = db.getCharacter('a')!;
    c.owned.bachira = 1;
    db.saveCharacter(c);
    const startLineage = db.getCharacter('a')!.lineages[0];
    db.setLineage('a', 0, 'bachira');
    db.progress.recordMatch({ matchRef: 'm', discordId: 'a', lineage: startLineage, raw: 98, result: 'draw', vsBots: true, difficulty: 'normal', stats: { goals: 0, assists: 0, passesOk: 0, dribblesOk: 0, tacklesOk: 0, interceptions: 0, saves: 0 } });
    expect(db.progress.mastery.xpOf('a', 'isagi')).toBe(98);
    expect(db.progress.mastery.xpOf('a', 'bachira')).toBe(0);
  });

  it('treino focado alimenta maestria e a missão de treino, sem XP de personagem direto', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    const out = db.progress.recordDrill({ drillRef: 'd1', discordId: 'a', lineage: 'isagi', drill: 'finalizacao', level: 2, raw: 58 });
    expect(out.mastery.gain).toBe(58);
    expect(out.missions.map((m) => m.missionId)).toContain('d_treino');
    const refs = db.progress.xp.history('a', { kind: 'char' }).map((h) => h.ref);
    expect(refs.every((r) => r.startsWith('missao:'))).toBe(true);
  });

  it('marcos de maestria ficam registrados (sem bônus de teto)', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    const before = capsOf(db.getCharacter('a')!);
    const r = db.progress.mastery.award('a', 'isagi', 2000, 'match', 'big', 't');
    expect(r.after.level).toBeGreaterThanOrEqual(5);
    expect(r.rewards).toContain('m5_moldura');
    expect(capsOf(db.getCharacter('a')!)).toEqual(before);
  });
});

describe('treinamento especializado', () => {
  function trainDays(db: Repo, clock: { t: number }, n: number, attr?: string) {
    for (let i = 0; i < n; i++) {
      db.progress.training.recordSession('a', { source: 'rp', ref: `s${clock.t}`, ...(attr ? { attr: attr as never } : {}) });
      clock.t += DAY;
    }
  }

  it('limite floor(nível/5)', () => {
    expect([1, 4, 5, 9, 10, 30, 49, 50].map(trainingPointLimit)).toEqual([0, 0, 1, 1, 2, 6, 9, 10]);
  });

  it('6 sessões em dias diferentes + 14 dias = +1; várias no mesmo dia não aceleram', () => {
    const { db, clock } = clockDb();
    withChars(db, 'a');
    db.grantXp('a', xpForLevel(10));
    expect(db.progress.chooseFocus('a', 'passe').ok).toBe(true);
    for (let i = 0; i < 5; i++) db.progress.training.recordSession('a', { source: 'rp', ref: `same${i}` });
    expect(db.progress.training.view('a')!.cycle!.sessions).toBe(1);
    clock.t += DAY;
    trainDays(db, clock, 5);
    // 6 sessões, mas só 6 dias passaram
    let v = db.progress.training.view('a')!;
    expect(v.cycle!.sessions).toBe(6);
    expect(db.getCharacter('a')!.trained.passe).toBe(0);
    clock.t = T0 + 14 * DAY;
    v = db.progress.training.view('a')!;
    expect(db.getCharacter('a')!.trained.passe).toBe(1);
    // foco continua com um ciclo novo
    expect(v.cycle).toMatchObject({ attr: 'passe', status: 'active', sessions: 0 });
  });

  it('sem espaço no limite o ponto fica pendente, bloqueia novo ciclo e sai sozinho no nível 5', () => {
    const { db, clock } = clockDb();
    withChars(db, 'a');
    expect(db.progress.chooseFocus('a', 'drible').ok).toBe(true);
    trainDays(db, clock, 6);
    clock.t = T0 + 15 * DAY;
    const v = db.progress.training.view('a')!;
    expect(v.cycle!.status).toBe('pending');
    expect(v.pendingReason).toMatch(/nível 5/);
    expect(db.progress.chooseFocus('a', 'passe').ok).toBe(false);
    db.grantXp('a', xpForLevel(5));
    expect(db.getCharacter('a')!.trained.drible).toBe(1);
    expect(db.progress.training.view('a')!.cycle!.status).toBe('active');
  });

  it('trocar o foco descarta o ciclo (fica no histórico) e não dá ponto', () => {
    const { db, clock } = clockDb();
    withChars(db, 'a');
    db.grantXp('a', xpForLevel(10));
    db.progress.chooseFocus('a', 'passe');
    trainDays(db, clock, 4);
    const r = db.progress.chooseFocus('a', 'drible');
    expect(r.ok && r.abandoned?.attr).toBe('passe');
    const v = db.progress.training.view('a')!;
    expect(v.cycle).toMatchObject({ attr: 'drible', sessions: 0 });
    expect(v.history[0]).toMatchObject({ attr: 'passe', status: 'abandoned' });
    expect(db.getCharacter('a')!.trained.passe).toBe(0);
  });

  it('treino na Activity só conta para o ciclo se for do atributo em foco', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.progress.chooseFocus('a', 'velocidade');
    expect(db.progress.recordDrill({ drillRef: 'x', discordId: 'a', lineage: 'isagi', drill: 'rondo', level: 1, raw: 20 }).trainingCounted).toBe(false);
    expect(db.progress.recordDrill({ drillRef: 'y', discordId: 'a', lineage: 'isagi', drill: 'arrancada', level: 1, raw: 20 }).trainingCounted).toBe(true);
  });

  it('pontos treinados sobrevivem a redistribuir e a trocar a linhagem; atributo cheio devolve 1 distribuído', () => {
    const { db, clock } = clockDb();
    db.createCharacter({ discordId: 'a', name: 'A', lineage: 'isagi' });
    db.grantXp('a', xpForLevel(20));
    db.grant('a', { coins: 10_000 }, 'teste');
    const c0 = db.getCharacter('a')!;
    const cap = capsOf(c0).finalizacao;
    // enche Finalização com pontos distribuídos
    db.resetAttrs('a');
    db.spendPoints('a', 'finalizacao', 99);
    const full = db.getCharacter('a')!;
    expect(full.attrs.finalizacao).toBe(cap);
    const freeBefore = full.freePoints;
    db.progress.chooseFocus('a', 'finalizacao');
    trainDays(db, clock, 6);
    clock.t = T0 + 14 * DAY;
    db.progress.training.settle('a');
    const after = db.getCharacter('a')!;
    expect(after.trained.finalizacao).toBe(1);
    expect(after.attrs.finalizacao).toBe(cap);
    expect(after.freePoints).toBe(freeBefore + 1);
    db.resetAttrs('a');
    expect(db.getCharacter('a')!.trained.finalizacao).toBe(1);
    expect(db.getCharacter('a')!.attrs.finalizacao).toBe(4);
    const c = db.getCharacter('a')!;
    c.owned.bachira = 1;
    db.saveCharacter(c);
    db.setLineage('a', 0, 'bachira');
    expect(db.getCharacter('a')!.trained.finalizacao).toBe(1);
    expect(getLineage('bachira')).toBeTruthy();
  });
});

describe('builds e staff', () => {
  it('2º espaço só no 40, uma troca por dia, travas de evento e de partida', () => {
    const { db, clock } = clockDb();
    withChars(db, 'a');
    expect(db.progress.builds.save('a', 1).ok).toBe(false);
    db.grantXp('a', xpForLevel(40));
    expect(db.progress.builds.save('a', 1).ok).toBe(true);
    db.setSetting('competitive_lock', '1');
    expect(db.progress.builds.swap('a', 1)).toMatchObject({ ok: false, error: expect.stringMatching(/evento/) });
    db.setSetting('competitive_lock', '0');
    db.progress.builds.setInMatch('a', 'sala');
    expect(db.progress.builds.swap('a', 1)).toMatchObject({ ok: false, error: expect.stringMatching(/partida/) });
    db.progress.builds.setInMatch('a', null);
    expect(db.progress.builds.swap('a', 1).ok).toBe(true);
    expect(db.progress.builds.swap('a', 0)).toMatchObject({ ok: false, error: expect.stringMatching(/hoje/) });
    clock.t += DAY;
    expect(db.progress.builds.swap('a', 0).ok).toBe(true);
  });

  it('XP manual da staff tem motivo e auditoria; ajuste de missão paga uma vez; reiniciar não paga de novo', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    db.progress.adminXp('staff', 'a', 1000, 'evento narrativo');
    db.progress.adminXp('staff', 'a', -300, 'correção');
    expect(db.getCharacter('a')!.xpTotal).toBe(700);
    expect(db.progress.auditLog(10, 'a').filter((x) => x.action === 'xp').length).toBe(2);
    const r = db.progress.adminMissionAdjust('staff', 'a', 'd_narrativa', 5);
    expect(r.ok).toBe(true);
    expect(db.getCharacter('a')!.xpTotal).toBe(825);
    const reset = db.progress.adminMissionReset('staff', 'a', 'd_narrativa');
    expect(reset.ok && reset.wasPaid).toBe(true);
    db.progress.adminMissionAdjust('staff', 'a', 'd_narrativa', 5);
    expect(db.getCharacter('a')!.xpTotal).toBe(825);
    expect(db.progress.adminMissionAdjust('staff', 'a', 'nao_existe', 1).ok).toBe(false);
  });

  it('snapshot traz o que o perfil e o site precisam', () => {
    const { db } = clockDb();
    withChars(db, 'a');
    const s = db.progress.snapshot('a')!;
    expect(s).toMatchObject({ level: 1, xp: { into: 0, need: 400, total: 0 } });
    expect(s.attrs).toHaveProperty('trained');
    expect(s.lineages[0].mastery.level).toBe(1);
    expect(s.missions.daily.missions.length).toBe(3);
    expect(s.rpGoal.goal).toBe(500);
  });
});
