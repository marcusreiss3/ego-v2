// RP automático. O bot repassa cada mensagem de servidor; aqui decidimos se ela vale e pagamos na hora: XP de
// personagem até o teto do dia, missões de Narrativa e, com N mensagens no dia, o treino do dia.
// Não depende de outros jogadores nem de tempo de cena.
//
// Tudo fica no banco (rp_message com o id da mensagem como chave): reiniciar o bot ou receber a mesma mensagem
// de novo não paga nada a mais. O texto da mensagem NÃO é guardado — só tamanho e uma assinatura para achar
// repetição.

import { createHash } from 'node:crypto';
import { RP_CONFIG, rollRpXp } from '@ego/content';
import { dayKey } from '../time';
import type { Ctx } from './ctx';
import type { MissionRow, MissionService } from './missions';
import type { TrainingService } from './training';
import type { XpService } from './xp';

export type ChannelKind = 'rp' | 'bloqueado';

export interface RpMessage {
  messageId: string;
  authorId: string;
  channelId: string;
  /** Canal pai (thread) e categoria, do mais próximo ao mais distante. */
  parents?: string[];
  content: string;
  createdAt: number;
  /** O bot já filtra, mas o serviço confere de novo. */
  isBot?: boolean;
}

export interface RpResult {
  kind: ChannelKind | null;
  valid: boolean;
  reason?: string;
  /** XP pago por esta mensagem. */
  xp: number;
  /** Esta mensagem fechou o treino do dia. */
  trainingSession: boolean;
  missions: MissionRow[];
}

// ---------- validação de texto ----------

/** Texto sem menções, links, emojis personalizados e espaços repetidos. */
export function cleanText(s: string): string {
  return s
    .replace(/<a?:\w+:\d+>/g, ' ')
    .replace(/<[@#&!]+\d+>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (s: string) => (s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1);

/** Assinatura (minhash de 16 valores) para comparar semelhança sem guardar o texto. */
export function signature(s: string): number[] {
  const ws = [...new Set(words(s))];
  const sig: number[] = [];
  for (let i = 0; i < 16; i++) {
    let min = 0xffffffff;
    for (const w of ws) {
      const h = createHash('sha1').update(`${i}:${w}`).digest().readUInt32BE(0);
      if (h < min) min = h;
    }
    sig.push(min);
  }
  return sig;
}

export const similarity = (a: number[], b: number[]) => (a.length && b.length ? a.filter((x, i) => x === b[i]).length / a.length : 0);

/** Comando de bot: prefixo colado numa letra ("!rank"). Fala com travessão, "..." ou citação ("> ") é RP normal. */
const COMANDO = /^(?:[/!.?$%&;+][a-z]|p!|tul!)/i;

/** Motivo de a mensagem não valer como RP (null = vale), sem olhar o histórico. */
export function textProblem(content: string): string | null {
  const raw = content.trim();
  if (COMANDO.test(raw)) return 'comando';
  const text = cleanText(raw);
  if (text.length < RP_CONFIG.minChars) return 'curta';
  const ws = words(text);
  if (new Set(ws).size / Math.max(1, ws.length) < RP_CONFIG.minWordVariety) return 'repetitiva';
  if (/(.)\1{9,}/u.test(text)) return 'repetitiva';
  return null;
}

export function createRp(ctx: Ctx, deps: { xp: XpService; missions: MissionService; training: TrainingService }) {
  const { db } = ctx;
  const chanStmt = db.prepare('SELECT kind FROM rp_channel WHERE channel_id = ?');
  const insMsg = db.prepare(
    'INSERT OR IGNORE INTO rp_message (message_id, discord_id, channel_id, kind, chars, valid, reason, sig, bucket, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)',
  );
  const lastValid = db.prepare('SELECT created_at AS at FROM rp_message WHERE discord_id = ? AND valid = 1 ORDER BY created_at DESC LIMIT 1');
  const recentSigs = db.prepare('SELECT sig FROM rp_message WHERE discord_id = ? ORDER BY created_at DESC LIMIT ?');
  const getDaily = db.prepare('SELECT blocks AS messages, xp, completed_at AS completedAt FROM rp_daily WHERE discord_id = ? AND day = ?');
  const upsertDaily = db.prepare(
    'INSERT INTO rp_daily (discord_id, day, blocks, xp, goal, completed_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(discord_id, day) DO UPDATE SET blocks = excluded.blocks, xp = excluded.xp, completed_at = excluded.completed_at',
  );

  /** Tipo do canal: o próprio canal manda; senão o pai (thread) ou a categoria. Bloqueado sempre vence. */
  function channelKind(channelId: string, parents: string[] = []): ChannelKind | null {
    const kinds = [channelId, ...parents].map((id) => (chanStmt.get(id) as { kind: ChannelKind } | undefined)?.kind ?? null);
    const first = kinds.find((k) => k !== null) ?? null;
    if (kinds.includes('bloqueado')) return 'bloqueado';
    return first;
  }

  type Daily = { messages: number; xp: number; completedAt: number | null };
  const dailyOf = (uid: string, day: string): Daily => (getDaily.get(uid, day) as Daily | undefined) ?? { messages: 0, xp: 0, completedAt: null };

  const rp = {
    channelKind,

    setChannel(channelId: string, kind: ChannelKind | null, by: string) {
      if (kind === null) db.prepare('DELETE FROM rp_channel WHERE channel_id = ?').run(channelId);
      else
        db.prepare('INSERT INTO rp_channel (channel_id, kind, set_by, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(channel_id) DO UPDATE SET kind = excluded.kind, set_by = excluded.set_by').run(
          channelId,
          kind,
          by,
          ctx.now(),
        );
    },

    channels(): { channelId: string; kind: ChannelKind }[] {
      return db.prepare('SELECT channel_id AS channelId, kind FROM rp_channel ORDER BY kind, channel_id').all() as unknown as { channelId: string; kind: ChannelKind }[];
    },

    /** Processa uma mensagem. Idempotente pelo id da mensagem. */
    onMessage(m: RpMessage, rng: () => number = Math.random): RpResult {
      const res: RpResult = { kind: null, valid: false, xp: 0, trainingSession: false, missions: [] };
      if (m.isBot) return res;
      const kind = channelKind(m.channelId, m.parents);
      res.kind = kind;
      if (kind !== 'rp') return res;
      if (!ctx.getChar(m.authorId)) return { ...res, reason: 'sem ficha' };
      return ctx.tx(() => {
        const text = cleanText(m.content);
        const sig = signature(text);
        let reason = textProblem(m.content);
        if (!reason) {
          const last = lastValid.get(m.authorId) as { at: number } | undefined;
          if (last && m.createdAt - last.at < RP_CONFIG.minIntervalMs && m.createdAt >= last.at) reason = 'rápida demais';
        }
        if (!reason) {
          const prev = (recentSigs.all(m.authorId, RP_CONFIG.repeatWindow) as { sig: string }[]).map((r) => JSON.parse(r.sig) as number[]);
          if (prev.some((p) => similarity(p, sig) >= RP_CONFIG.repeatSimilarity)) reason = 'repetida';
        }
        const valid = !reason;
        const ins = insMsg.run(m.messageId, m.authorId, m.channelId, kind, text.length, valid ? 1 : 0, reason, JSON.stringify(sig), m.createdAt);
        if (!ins.changes) return { ...res, reason: 'já processada' };
        res.valid = valid;
        if (reason) res.reason = reason;
        if (!valid) return res;

        const day = dayKey(m.createdAt);
        const d = dailyOf(m.authorId, day);
        const pay = Math.min(rollRpXp(rng), RP_CONFIG.dailyXp - d.xp);
        if (pay <= 0) return { ...res, reason: 'limite do dia' };
        const ref = `rp:${m.messageId}`;
        res.xp = deps.xp.award(m.authorId, pay, 'rp', ref, 'mensagem de RP', { day }).delta;
        const xp = d.xp + pay;
        const messages = d.messages + 1;
        upsertDaily.run(m.authorId, day, messages, xp, RP_CONFIG.dailyXp, xp >= RP_CONFIG.dailyXp ? m.createdAt : null);
        res.missions.push(...deps.missions.applyEvent(m.authorId, ref, 'rp-mensagem', { rpMessages: 1 }));
        // treino do dia pelo RP. Repete a tentativa depois da meta: quem escolhe o foco mais tarde ainda conta hoje
        if (messages >= RP_CONFIG.trainingMessages) {
          const treino = `treino-rp:${m.authorId}:${day}`;
          res.missions.push(...deps.missions.applyEvent(m.authorId, treino, 'treino', { trainings: 1 }));
          deps.training.recordSession(m.authorId, { source: 'rp', ref: treino });
          res.trainingSession = messages === RP_CONFIG.trainingMessages;
        }
        return res;
      });
    },

    /** RP de hoje: mensagens pagas e XP até o teto. */
    dailyGoal(discordId: string, now = ctx.now()): { day: string; xp: number; messages: number; goal: number; completed: boolean } {
      const day = dayKey(now);
      const d = dailyOf(discordId, day);
      return { day, xp: d.xp, messages: d.messages, goal: RP_CONFIG.dailyXp, completed: d.xp >= RP_CONFIG.dailyXp };
    },
  };
  return rp;
}

export type RpService = ReturnType<typeof createRp>;
