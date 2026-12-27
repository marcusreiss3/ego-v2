// Tutorial (/tutorial): etapa atual, exercícios concluídos e o resgate da recompensa inicial.
// A tabela é por conta do Discord e NÃO é apagada ao resetar/recriar a ficha: a recompensa sai uma vez por conta.
// O resgate é um UPDATE condicional dentro da transação (clique duplo, bot e site ao mesmo tempo: só um paga),
// e o XP ainda passa pelo xp_ledger com chave fixa por conta.

import type { DatabaseSync } from 'node:sqlite';
import { TUTORIAL_CHECKS, TUTORIAL_REWARD_DEFAULT, TUTORIAL_REWARD_MAX, TUTORIAL_STEPS, type TutorialCheck, type TutorialReward } from '@ego/content';
import type { CharacterRow } from './character';

export const TUTORIAL_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS tutorial (
     discord_id TEXT PRIMARY KEY,
     step INTEGER NOT NULL,
     checks TEXT NOT NULL,
     claimed_at INTEGER,
     reward TEXT,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
];

export interface TutorialView {
  /** Etapa atual (índice de TUTORIAL_STEPS). */
  step: number;
  /** Exercício feito → quando. */
  checks: Partial<Record<TutorialCheck, number>>;
  /** Quantos exercícios feitos e o total. */
  done: number;
  total: number;
  /** Aula da Activity feita (é ela que libera a recompensa; as outras etapas são opcionais). */
  ready: boolean;
  claimedAt: number | null;
  /** O que foi pago no resgate (ou null). */
  paid: TutorialReward | null;
  /** Recompensa configurada agora. */
  reward: TutorialReward;
}

export type TutorialClaim = { ok: true; reward: TutorialReward; view: TutorialView } | { ok: false; error: string };

export interface TutorialStore {
  view(discordId: string): TutorialView;
  /** Já jogou na Activity alguma vez (partida ou treino focado)? O treino pelo RP não conta. */
  played(discordId: string): boolean;
  /** Marca um exercício como feito (idempotente). Só conta para quem tem ficha aprovada. */
  mark(discordId: string, check: TutorialCheck): boolean;
  setStep(discordId: string, step: number): TutorialView;
  claim(discordId: string): TutorialClaim;
  reward(): TutorialReward;
  setReward(r: Partial<TutorialReward>): TutorialReward;
}

interface Deps {
  db: DatabaseSync;
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  getSetting(key: string): string | null;
  setSetting(key: string, value: string): void;
  payCoins(discordId: string, coins: number, reason: string): void;
  payXp(discordId: string, xp: number, ref: string, reason: string): void;
  payShards(discordId: string, shards: number, reason: string): void;
}

const REWARD_KEY = 'tutorial.reward';

type Row = { step: number; checks: string; claimed_at: number | null; reward: string | null };

const clampReward = (r: Partial<TutorialReward>, base: TutorialReward): TutorialReward => {
  const out = { ...base };
  for (const k of ['xp', 'coins', 'shards'] as const) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(0, Math.min(TUTORIAL_REWARD_MAX[k], Math.trunc(v)));
  }
  return out;
};

export function createTutorialStore(d: Deps): TutorialStore {
  const { db } = d;
  const get = db.prepare('SELECT step, checks, claimed_at, reward FROM tutorial WHERE discord_id = ?');
  const ins = db.prepare('INSERT OR IGNORE INTO tutorial (discord_id, step, checks, created_at, updated_at) VALUES (?, 0, ?, ?, ?)');
  const updChecks = db.prepare('UPDATE tutorial SET checks = ?, updated_at = ? WHERE discord_id = ?');
  const updStep = db.prepare('UPDATE tutorial SET step = ?, updated_at = ? WHERE discord_id = ?');
  const claimStmt = db.prepare('UPDATE tutorial SET claimed_at = ?, reward = ?, updated_at = ? WHERE discord_id = ? AND claimed_at IS NULL');
  // já jogou na Activity? (partida de qualquer tipo ou treino focado; o treino pelo RP, "treino-rp:", não conta)
  const playedEvent = db.prepare("SELECT 1 FROM progress_event WHERE discord_id = ? AND (kind IN ('partida', 'partida-oficial') OR (kind = 'treino' AND ref LIKE 'treino:%')) LIMIT 1");
  const playedMatch = db.prepare('SELECT 1 FROM match_player WHERE discord_id = ? LIMIT 1');

  const row = (uid: string): Row => {
    const t = d.now();
    ins.run(uid, '{}', t, t);
    return get.get(uid) as Row;
  };
  const checksOf = (r: Row) => JSON.parse(r.checks) as Partial<Record<TutorialCheck, number>>;

  /** Quem ainda não tem linha: a gravação cria. */
  const NOVO: Row = { step: 0, checks: '{}', claimed_at: null, reward: null };

  const store: TutorialStore = {
    view(uid) {
      // só leitura: o saguão chama isto para cada pessoa, e uma transação aqui esperaria o bot soltar a trava de escrita
      const r = (get.get(uid) as Row | undefined) ?? NOVO;
      const checks = checksOf(r);
      const done = TUTORIAL_CHECKS.filter((c) => checks[c]).length;
      return {
        step: Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, r.step)),
        checks,
        done,
        total: TUTORIAL_CHECKS.length,
        ready: !!checks.aula,
        claimedAt: r.claimed_at,
        paid: r.reward ? (JSON.parse(r.reward) as TutorialReward) : null,
        reward: store.reward(),
      };
    },

    played: (uid) => !!(playedEvent.get(uid) || playedMatch.get(uid)),

    mark(uid, check) {
      if (!TUTORIAL_CHECKS.includes(check)) return false;
      return d.tx(() => {
        if (!d.getChar(uid)) return false;
        const r = row(uid);
        const checks = checksOf(r);
        if (checks[check]) return false;
        checks[check] = d.now();
        updChecks.run(JSON.stringify(checks), d.now(), uid);
        return true;
      });
    },

    setStep(uid, step) {
      d.tx(() => {
        row(uid);
        updStep.run(Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, Math.trunc(step) || 0)), d.now(), uid);
      });
      return store.view(uid);
    },

    claim(uid) {
      return d.tx((): TutorialClaim => {
        if (!d.getChar(uid)) return { ok: false, error: 'Você precisa de uma ficha aprovada.' };
        const v = store.view(uid);
        if (v.claimedAt) return { ok: false, error: 'Você já resgatou a recompensa do tutorial.' };
        if (!v.ready) return { ok: false, error: 'Termine o tutorial guiado na Activity (/jogar) para receber a recompensa.' };
        const reward = store.reward();
        const t = d.now();
        // só uma chamada passa daqui (clique duplo, bot e site): quem não mudou a linha não paga
        if (!claimStmt.run(t, JSON.stringify(reward), t, uid).changes) return { ok: false, error: 'Você já resgatou a recompensa do tutorial.' };
        if (reward.coins) d.payCoins(uid, reward.coins, 'tutorial');
        if (reward.xp) d.payXp(uid, reward.xp, `tutorial:${uid}`, 'recompensa do tutorial');
        if (reward.shards) d.payShards(uid, reward.shards, 'tutorial');
        return { ok: true, reward, view: store.view(uid) };
      });
    },

    reward() {
      const raw = d.getSetting(REWARD_KEY);
      if (!raw) return { ...TUTORIAL_REWARD_DEFAULT };
      try {
        return clampReward(JSON.parse(raw) as Partial<TutorialReward>, TUTORIAL_REWARD_DEFAULT);
      } catch {
        return { ...TUTORIAL_REWARD_DEFAULT };
      }
    },

    setReward(r) {
      const next = clampReward(r, store.reward());
      d.setSetting(REWARD_KEY, JSON.stringify(next));
      return next;
    },
  };
  return store;
}
