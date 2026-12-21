// Contexto que os serviços de progressão dividem: banco, transação, relógio e acesso à ficha.

import type { DatabaseSync } from 'node:sqlite';
import type { MaterialId } from '@ego/content';
import type { CharacterRow } from '../character';

export interface Ctx {
  db: DatabaseSync;
  /** Transação de escrita (BEGIN IMMEDIATE: serializa a Activity e o bot, que abrem o mesmo arquivo). Aninhável. */
  tx<T>(fn: () => T): T;
  now(): number;
  getChar(discordId: string): CharacterRow | null;
  saveChar(c: CharacterRow): void;
  /** Moedas e materiais (passam pelo currency_ledger). */
  grantGoods(discordId: string, g: { coins?: number; materials?: Partial<Record<MaterialId, number>> }, reason: string): void;
  /** Aviso para o jogador (o bot entrega por DM). */
  notify(discordId: string, kind: string, data: Record<string, unknown>): void;
  setting(key: string): string | null;
  /** Evento de progressão novo (já deduplicado pela ref): alimenta o XP do Passe de Batalha. */
  progressEvent?(discordId: string, ref: string, kind: string, stats: Record<string, number | undefined>): void;
}

export const PROGRESS_MIGRATIONS = [
  // toda mudança de XP (personagem e maestria) com chave de idempotência
  `CREATE TABLE IF NOT EXISTS xp_ledger (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     lineage TEXT,
     delta INTEGER NOT NULL,
     raw INTEGER NOT NULL,
     balance INTEGER NOT NULL,
     source TEXT NOT NULL,
     ref TEXT NOT NULL,
     reason TEXT NOT NULL,
     data TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS xp_ledger_ref ON xp_ledger(kind, ref)`,
  `CREATE INDEX IF NOT EXISTS xp_ledger_user ON xp_ledger(discord_id, id)`,
  // maestria por linhagem (pelo id da linhagem, não pelo espaço)
  `CREATE TABLE IF NOT EXISTS lineage_mastery (
     discord_id TEXT NOT NULL,
     lineage TEXT NOT NULL,
     xp INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, lineage)
   )`,
  `CREATE TABLE IF NOT EXISTS mastery_daily (
     discord_id TEXT NOT NULL,
     day TEXT NOT NULL,
     activities INTEGER NOT NULL,
     drills INTEGER NOT NULL,
     xp INTEGER NOT NULL,
     drill_xp INTEGER NOT NULL,
     PRIMARY KEY (discord_id, day)
   )`,
  `CREATE TABLE IF NOT EXISTS mastery_reward (
     discord_id TEXT NOT NULL,
     lineage TEXT NOT NULL,
     reward_id TEXT NOT NULL,
     unlocked_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, lineage, reward_id)
   )`,
  // missões: uma linha por jogador × período × missão (o histórico fica)
  `CREATE TABLE IF NOT EXISTS mission_progress (
     discord_id TEXT NOT NULL,
     period TEXT NOT NULL,
     period_key TEXT NOT NULL,
     mission_id TEXT NOT NULL,
     slot INTEGER NOT NULL,
     goal INTEGER NOT NULL,
     progress INTEGER NOT NULL,
     xp INTEGER NOT NULL,
     coins INTEGER NOT NULL,
     materials TEXT NOT NULL,
     completed_at INTEGER,
     rewarded_at INTEGER,
     PRIMARY KEY (discord_id, period_key, mission_id)
   )`,
  // cada fonte (partida, mensagem de RP, treino) só alimenta as missões uma vez
  `CREATE TABLE IF NOT EXISTS progress_event (
     discord_id TEXT NOT NULL,
     ref TEXT NOT NULL,
     kind TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (discord_id, ref)
   )`,
  // treinamento especializado
  `CREATE TABLE IF NOT EXISTS training_cycle (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     attr TEXT NOT NULL,
     status TEXT NOT NULL,
     started_at INTEGER NOT NULL,
     start_day TEXT NOT NULL,
     sessions INTEGER NOT NULL,
     completed_at INTEGER,
     ended_at INTEGER,
     end_reason TEXT
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS training_cycle_open ON training_cycle(discord_id) WHERE status IN ('active', 'pending')`,
  `CREATE TABLE IF NOT EXISTS training_session (
     cycle_id INTEGER NOT NULL,
     discord_id TEXT NOT NULL,
     day TEXT NOT NULL,
     source TEXT NOT NULL,
     ref TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (cycle_id, day)
   )`,
  // RP
  `CREATE TABLE IF NOT EXISTS rp_channel (
     channel_id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,
     set_by TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS rp_message (
     message_id TEXT PRIMARY KEY,
     discord_id TEXT NOT NULL,
     channel_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     chars INTEGER NOT NULL,
     valid INTEGER NOT NULL,
     reason TEXT,
     sig TEXT NOT NULL,
     scene_id TEXT,
     session_id TEXT,
     bucket INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS rp_message_user ON rp_message(discord_id, created_at)`,
  // não existe mais canal de treino: os que estavam marcados valem como RP
  `UPDATE rp_channel SET kind = 'rp' WHERE kind = 'treino'`,
  // Narrativa passou de cenas (1 por dia, 5 por semana) para mensagens (5 e 30): acerta as missões já sorteadas
  `UPDATE mission_progress SET goal = 5 WHERE mission_id = 'd_narrativa' AND goal = 1 AND completed_at IS NULL`,
  `UPDATE mission_progress SET goal = 30, progress = progress * 6 WHERE mission_id = 'w_narrativa' AND goal = 5 AND completed_at IS NULL`,
  // aumento do XP das missões (21/12/2026): as já sorteadas do período só mudam para quem ainda não tinha começado
  `UPDATE mission_progress SET xp = 125 WHERE period = 'daily' AND period_key >= 'd:2026-12-21' AND xp = 50 AND progress = 0 AND completed_at IS NULL AND rewarded_at IS NULL`,
  `UPDATE mission_progress SET xp = 500 WHERE period = 'weekly' AND period_key >= 'w:2026-12-20' AND xp = 150 AND progress = 0 AND completed_at IS NULL AND rewarded_at IS NULL`,
  `UPDATE mission_progress SET xp = 700 WHERE period = 'weekly' AND period_key >= 'w:2026-12-20' AND xp = 200 AND progress = 0 AND completed_at IS NULL AND rewarded_at IS NULL`,
  // RP pago por dia (`blocks` = mensagens pagas; o nome é do sistema antigo, por blocos)
  `CREATE TABLE IF NOT EXISTS rp_daily (
     discord_id TEXT NOT NULL,
     day TEXT NOT NULL,
     blocks INTEGER NOT NULL,
     xp INTEGER NOT NULL,
     goal INTEGER NOT NULL,
     completed_at INTEGER,
     PRIMARY KEY (discord_id, day)
   )`,
  // quem está numa partida da Activity agora (trava a troca de build)
  `CREATE TABLE IF NOT EXISTS active_match (
     discord_id TEXT PRIMARY KEY,
     room TEXT NOT NULL,
     started_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS notification (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     discord_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     delivered_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS notification_pending ON notification(delivered_at, id)`,
  `CREATE TABLE IF NOT EXISTS admin_audit (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     staff_id TEXT NOT NULL,
     action TEXT NOT NULL,
     target TEXT,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
];
