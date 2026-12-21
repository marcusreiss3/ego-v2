// Boost do servidor: quantos boosts a conta tem agora, quantos já foram pagos (o maior número que ela já teve, para sair e
// voltar não pagar de novo), e quando cai o próximo bônus mensal. Ego Shards são da conta (caem mesmo sem ficha);
// giros grátis ficam guardados aqui até a ficha existir.

import type { DatabaseSync } from 'node:sqlite';
import { BOOST_RULES, FREE_ROLL_KINDS, addBoostRewards, boostRewardFor, type BoostReward, type FreeRolls } from '@ego/content';
import type { CharacterRow } from './character';

export const BOOST_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS boost (
     discord_id TEXT PRIMARY KEY,
     boosts INTEGER NOT NULL,
     paid INTEGER NOT NULL,
     next_month INTEGER,
     pending TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
];

export interface BoostView {
  boosts: number;
  paid: number;
  nextMonth: number | null;
  /** Giros esperando a ficha. */
  pending: Partial<FreeRolls>;
}

export interface BoostPayment {
  discordId: string;
  kind: 'boost' | 'mensal';
  boosts: number;
  reward: BoostReward;
  /** Giros que ficaram guardados por falta de ficha. */
  waiting: boolean;
}

export interface BoostTransfer {
  from: string;
  to: string;
  reward: BoostReward;
  /** Giros guardados: quem recebeu ainda não tem ficha. */
  waiting: boolean;
}

export interface BoostStore {
  view(discordId: string): BoostView;
  /** Boosts novos (mensagem de boost do Discord). Paga cada um que ainda não foi pago. */
  add(discordId: string, n?: number): BoostPayment | null;
  /** Garante pelo menos `n` boosts (o Discord só diz que a pessoa impulsiona, não quantas vezes). */
  atLeast(discordId: string, n: number): BoostPayment | null;
  /** Staff: corrige a contagem (subir paga o que falta; baixar não tira nada). 0 = parou. */
  set(discordId: string, n: number): BoostPayment | null;
  /** Parou de impulsionar: some o bônus mensal (o que já foi pago fica). */
  stop(discordId: string): void;
  /** Contas que estão impulsionando agora. */
  active(): string[];
  /** Paga os bônus mensais vencidos. */
  payMonthly(): BoostPayment[];
  /** Entrega os giros guardados de quem já tem ficha. */
  flushPending(): string[];
  /** Passa uma recompensa já paga para outra conta. Tudo ou nada: lança erro se a origem já gastou parte. */
  transfer(from: string, to: string, reward: BoostReward): BoostTransfer;
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  saveChar(c: CharacterRow): void;
  payShards(discordId: string, n: number, reason: string): void;
}

type Row = { boosts: number; paid: number; next_month: number | null; pending: string };

export function createBoostStore(d: Deps): BoostStore {
  const { db } = d;
  const ins = db.prepare("INSERT OR IGNORE INTO boost (discord_id, boosts, paid, next_month, pending, updated_at) VALUES (?, 0, 0, NULL, '{}', ?)");
  const get = db.prepare('SELECT boosts, paid, next_month, pending FROM boost WHERE discord_id = ?');
  const upd = db.prepare('UPDATE boost SET boosts = ?, paid = ?, next_month = ?, pending = ?, updated_at = ? WHERE discord_id = ?');
  const row = (uid: string): Row => {
    ins.run(uid, d.now());
    return get.get(uid) as Row;
  };
  const save = (uid: string, r: Row) => upd.run(r.boosts, r.paid, r.next_month, r.pending, d.now(), uid);

  /** Paga Shards e entrega (ou guarda) os giros. */
  const pay = (uid: string, r: Row, reward: BoostReward, reason: string): boolean => {
    if (reward.shards) d.payShards(uid, reward.shards, reason);
    const rolls = Object.entries(reward.rolls).filter(([, v]) => v) as [keyof FreeRolls, number][];
    if (!rolls.length) return false;
    const c = d.getChar(uid);
    if (c) {
      for (const [k, v] of rolls) c.freeRolls[k] += v;
      d.saveChar(c);
      return false;
    }
    const p = JSON.parse(r.pending) as Partial<FreeRolls>;
    for (const [k, v] of rolls) p[k] = (p[k] ?? 0) + v;
    r.pending = JSON.stringify(p);
    return true;
  };

  /** Sobe a contagem para `to` e paga os boosts que nunca foram pagos. */
  const raise = (uid: string, to: number): BoostPayment | null => {
    const r = row(uid);
    if (to <= r.boosts) return null;
    if (!r.boosts) r.next_month = d.now() + BOOST_RULES.monthMs;
    let reward: BoostReward = { shards: 0, rolls: {} };
    for (let n = r.paid + 1; n <= to; n++) reward = addBoostRewards(reward, boostRewardFor(n));
    r.boosts = to;
    r.paid = Math.max(r.paid, to);
    const waiting = pay(uid, r, reward, `boost do servidor (${to}º)`);
    save(uid, r);
    return { discordId: uid, kind: 'boost', boosts: to, reward, waiting };
  };

  return {
    view(uid) {
      return d.tx(() => {
        const r = row(uid);
        return { boosts: r.boosts, paid: r.paid, nextMonth: r.next_month, pending: JSON.parse(r.pending) };
      });
    },
    add: (uid, n = 1) => d.tx(() => raise(uid, row(uid).boosts + Math.max(1, Math.trunc(n)))),
    atLeast: (uid, n) => d.tx(() => raise(uid, Math.trunc(n))),
    set(uid, n) {
      return d.tx(() => {
        const to = Math.max(0, Math.trunc(n));
        const r = row(uid);
        if (to > r.boosts) return raise(uid, to);
        r.boosts = to;
        if (!to) r.next_month = null;
        save(uid, r);
        return null;
      });
    },
    stop(uid) {
      d.tx(() => {
        const r = row(uid);
        if (!r.boosts) return;
        r.boosts = 0;
        r.next_month = null;
        save(uid, r);
      });
    },
    active: () => (db.prepare('SELECT discord_id AS id FROM boost WHERE boosts > 0').all() as { id: string }[]).map((x) => x.id),
    payMonthly() {
      return d.tx(() => {
        const due = db.prepare('SELECT discord_id AS id FROM boost WHERE boosts > 0 AND next_month IS NOT NULL AND next_month <= ?').all(d.now()) as { id: string }[];
        return due.map(({ id }) => {
          const r = row(id);
          const reward: BoostReward = { shards: BOOST_RULES.monthlyPerBoost * r.boosts, rolls: {} };
          pay(id, r, reward, `boost do servidor: bônus mensal (${r.boosts}×)`);
          // atrasou (bot fora do ar)? paga um mês e marca o próximo a partir de agora
          r.next_month = Math.max(r.next_month! + BOOST_RULES.monthMs, d.now() + 86_400_000);
          save(id, r);
          return { discordId: id, kind: 'mensal' as const, boosts: r.boosts, reward, waiting: false };
        });
      });
    },
    flushPending() {
      return d.tx(() => {
        const rows = db.prepare("SELECT discord_id AS id, pending FROM boost WHERE pending <> '{}'").all() as { id: string; pending: string }[];
        const done: string[] = [];
        for (const { id, pending } of rows) {
          const c = d.getChar(id);
          if (!c) continue;
          const p = JSON.parse(pending) as Partial<FreeRolls>;
          for (const k of FREE_ROLL_KINDS) c.freeRolls[k] += p[k] ?? 0;
          d.saveChar(c);
          const r = row(id);
          r.pending = '{}';
          save(id, r);
          done.push(id);
        }
        return done;
      });
    },
    transfer(from, to, reward) {
      return d.tx(() => {
        const r = row(from);
        const c = d.getChar(from);
        const p = JSON.parse(r.pending) as Partial<FreeRolls>;
        for (const k of FREE_ROLL_KINDS) {
          const n = reward.rolls[k] ?? 0;
          // primeiro os que ainda esperam a ficha, depois os que já estão nela
          const guardados = Math.min(n, p[k] ?? 0);
          if (n - guardados > (c?.freeRolls[k] ?? 0)) throw new Error(`${from} não tem mais ${n} giro(s) de ${k}`);
          if (guardados) p[k] = p[k]! - guardados;
          if (!p[k]) delete p[k];
          if (c) c.freeRolls[k] -= n - guardados;
        }
        if (reward.shards) d.payShards(from, -reward.shards, `recompensa de boost passada para ${to}`);
        r.pending = JSON.stringify(p);
        save(from, r);
        if (c) d.saveChar(c);
        const destino = row(to);
        const waiting = pay(to, destino, reward, `recompensa de boost recebida de ${from}`);
        save(to, destino);
        return { from, to, reward, waiting };
      });
    },
  };
}
