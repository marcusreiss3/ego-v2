// Tag do servidor: desde quando a conta usa a tag sem parar e o que já foi pago. O Discord não diz há quanto tempo a
// pessoa usa a tag, então a contagem começa na primeira vez que o bot vê. Ego Shards são da conta; giros grátis esperam
// aqui até a ficha existir.

import type { DatabaseSync } from 'node:sqlite';
import { FREE_ROLL_KINDS, TAG_RULES, tagDue, type BoostReward, type FreeRolls } from '@ego/content';
import type { CharacterRow } from './character';

export const TAG_MIGRATIONS = [
  // desde: início da sequência (null = sem sequência). saiu: quando o bot viu a conta sem a tag (null = está usando).
  // pago: maior marca já paga na volta atual. voltas: voltas de 30 dias fechadas na sequência atual
  `CREATE TABLE IF NOT EXISTS tag_servidor (
     discord_id TEXT PRIMARY KEY,
     desde INTEGER,
     saiu INTEGER,
     pago INTEGER NOT NULL,
     voltas INTEGER NOT NULL,
     pending TEXT NOT NULL
   )`,
];

export interface TagView {
  /** Está com a tag agora. */
  on: boolean;
  /** Início da sequência (continua valendo durante a tolerância). */
  since: number | null;
  /** Dias completos seguidos. */
  days: number;
  paid: number;
  laps: number;
}

export interface TagPayment {
  discordId: string;
  days: number;
  reward: BoostReward;
  /** Giros que ficaram guardados por falta de ficha. */
  waiting: boolean;
}

export interface TagStore {
  view(discordId: string): TagView;
  /** Conferência de todo mundo: `using` = contas com a tag agora. Quem não está na lista está sem ela. */
  sync(using: ReadonlySet<string>): TagPayment[];
  /** Conferência de uma conta só. */
  check(discordId: string, on: boolean): TagPayment | null;
  /** Entrega os giros guardados de quem já tem ficha. */
  flushPending(): string[];
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  saveChar(c: CharacterRow): void;
  payShards(discordId: string, n: number, reason: string): void;
}

type Row = { desde: number | null; saiu: number | null; pago: number; voltas: number; pending: string };

export function createTagStore(d: Deps): TagStore {
  const { db } = d;
  const get = db.prepare('SELECT desde, saiu, pago, voltas, pending FROM tag_servidor WHERE discord_id = ?');
  const put = db.prepare(
    `INSERT INTO tag_servidor (discord_id, desde, saiu, pago, voltas, pending) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (discord_id) DO UPDATE SET desde = excluded.desde, saiu = excluded.saiu, pago = excluded.pago, voltas = excluded.voltas, pending = excluded.pending`,
  );
  const row = (uid: string): Row => (get.get(uid) as Row | undefined) ?? { desde: null, saiu: null, pago: 0, voltas: 0, pending: '{}' };
  const save = (uid: string, r: Row) => put.run(uid, r.desde, r.saiu, r.pago, r.voltas, r.pending);
  const daysOf = (r: Row) => (r.desde === null ? 0 : Math.max(0, Math.floor((d.now() - r.desde) / TAG_RULES.dayMs)));
  const expired = (r: Row) => r.saiu !== null && d.now() - r.saiu > TAG_RULES.graceMs;

  /** Paga os Shards e entrega os giros; sem ficha, guarda em `r.pending`. */
  const pay = (uid: string, r: Row, reward: BoostReward, reason: string): boolean => {
    if (reward.shards) d.payShards(uid, reward.shards, reason);
    const rolls = FREE_ROLL_KINDS.filter((k) => reward.rolls[k]);
    if (!rolls.length) return false;
    const c = d.getChar(uid);
    if (c) {
      for (const k of rolls) c.freeRolls[k] += reward.rolls[k]!;
      d.saveChar(c);
      return false;
    }
    const p = JSON.parse(r.pending) as Partial<FreeRolls>;
    for (const k of rolls) p[k] = (p[k] ?? 0) + reward.rolls[k]!;
    r.pending = JSON.stringify(p);
    return true;
  };

  const step = (uid: string, on: boolean): TagPayment | null => {
    const r = row(uid);
    if (!on) {
      if (r.desde === null) return null;
      if (r.saiu === null) r.saiu = d.now();
      else if (expired(r)) {
        r.desde = null;
        r.saiu = null;
        r.voltas = 0;
      } else return null;
      save(uid, r);
      return null;
    }
    const mudou = r.desde === null || r.saiu !== null;
    if (r.desde === null || expired(r)) {
      r.desde = d.now();
      r.voltas = 0;
    }
    r.saiu = null;
    const days = daysOf(r);
    const due = tagDue({ paid: r.pago, laps: r.voltas }, days);
    if (!due) {
      if (mudou) save(uid, r);
      return null;
    }
    r.pago = due.paid;
    r.voltas = due.laps;
    const waiting = pay(uid, r, due.reward, `tag do servidor: ${days} dias seguidos`);
    save(uid, r);
    return { discordId: uid, days, reward: due.reward, waiting };
  };

  return {
    view(uid) {
      const r = row(uid);
      const vale = r.desde !== null && !expired(r);
      return { on: vale && r.saiu === null, since: vale ? r.desde : null, days: vale ? daysOf(r) : 0, paid: r.pago, laps: vale ? r.voltas : 0 };
    },
    sync(using) {
      return d.tx(() => {
        const seguindo = db.prepare('SELECT discord_id AS id FROM tag_servidor WHERE desde IS NOT NULL').all() as { id: string }[];
        for (const { id } of seguindo) if (!using.has(id)) step(id, false);
        return [...using].flatMap((id) => step(id, true) ?? []);
      });
    },
    check: (uid, on) => d.tx(() => step(uid, on)),
    flushPending() {
      return d.tx(() => {
        const rows = db.prepare("SELECT discord_id AS id FROM tag_servidor WHERE pending <> '{}'").all() as { id: string }[];
        return rows.flatMap(({ id }) => {
          const c = d.getChar(id);
          if (!c) return [];
          const r = row(id);
          const p = JSON.parse(r.pending) as Partial<FreeRolls>;
          for (const k of FREE_ROLL_KINDS) c.freeRolls[k] += p[k] ?? 0;
          d.saveChar(c);
          r.pending = '{}';
          save(id, r);
          return [id];
        });
      });
    },
  };
}
