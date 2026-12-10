// RP automático. O bot repassa cada mensagem de servidor; aqui decidimos se ela vale, pagamos os blocos de
// 10 minutos (50 XP, até 10 por dia), registramos a meta diária interna, detectamos cenas (missão Narrativa) e
// sessões narradas nos canais de treino (missão Treinamento + ciclo especializado).
//
// Tudo fica no banco (rp_message com o id da mensagem como chave): reiniciar o bot ou receber a mesma mensagem
// de novo não paga nada a mais. O texto da mensagem NÃO é guardado — só tamanho e uma assinatura para achar
// repetição.

import { createHash } from 'node:crypto';
import { RP_CONFIG, RP_TRAINING_CONFIG, SCENE_CONFIG } from '@ego/content';
import { dayKey } from '../time';
import type { Ctx } from './ctx';
import type { MissionRow, MissionService } from './missions';
import type { TrainingService } from './training';
import type { XpService } from './xp';

export type ChannelKind = 'rp' | 'treino' | 'bloqueado';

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
  /** XP do bloco pago por esta mensagem (0 se não fechou bloco). */
  xp: number;
  /** Jogadores que completaram a cena com esta mensagem. */
  sceneCredits: string[];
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

/** Motivo de a mensagem não valer como RP (null = vale), sem olhar o histórico. */
export function textProblem(content: string): string | null {
  const raw = content.trim();
  const low = raw.toLowerCase();
  if (RP_CONFIG.commandPrefixes.some((p) => low.startsWith(p))) return 'comando';
  const text = cleanText(raw);
  if (text.length < RP_CONFIG.minChars) return 'curta';
  const ws = words(text);
  const distinct = new Set(ws).size;
  if (distinct < RP_CONFIG.minDistinctWords) return 'poucas palavras';
  if (distinct / Math.max(1, ws.length) < RP_CONFIG.minWordVariety) return 'repetitiva';
  if (/(.)\1{9,}/u.test(text)) return 'repetitiva';
  return null;
}

export function createRp(ctx: Ctx, deps: { xp: XpService; missions: MissionService; training: TrainingService }) {
  const { db } = ctx;
  const chanStmt = db.prepare('SELECT kind FROM rp_channel WHERE channel_id = ?');
  const insMsg = db.prepare(
    'INSERT OR IGNORE INTO rp_message (message_id, discord_id, channel_id, kind, chars, valid, reason, sig, scene_id, session_id, bucket, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)',
  );
  const lastValid = db.prepare('SELECT created_at AS at FROM rp_message WHERE discord_id = ? AND valid = 1 ORDER BY created_at DESC LIMIT 1');
  const recentSigs = db.prepare('SELECT sig FROM rp_message WHERE discord_id = ? ORDER BY created_at DESC LIMIT ?');
  const bucketStats = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(chars), 0) AS chars FROM rp_message WHERE discord_id = ? AND bucket = ? AND valid = 1 AND kind = 'rp'");
  const getDaily = db.prepare('SELECT blocks, xp, goal, completed_at AS completedAt FROM rp_daily WHERE discord_id = ? AND day = ?');
  const upsertDaily = db.prepare(
    'INSERT INTO rp_daily (discord_id, day, blocks, xp, goal, completed_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(discord_id, day) DO UPDATE SET blocks = excluded.blocks, xp = excluded.xp, completed_at = excluded.completed_at',
  );
  const openScene = db.prepare('SELECT id, messages FROM rp_scene WHERE channel_id = ? AND last_at >= ? ORDER BY last_at DESC LIMIT 1');
  const insScene = db.prepare('INSERT INTO rp_scene (id, channel_id, started_at, last_at, messages) VALUES (?, ?, ?, ?, 1)');
  const touchScene = db.prepare('UPDATE rp_scene SET last_at = MAX(last_at, ?), messages = messages + 1 WHERE id = ?');
  const setMsgScene = db.prepare('UPDATE rp_message SET scene_id = ? WHERE message_id = ?');
  const sceneMsgs = db.prepare('SELECT discord_id AS author FROM rp_message WHERE scene_id = ? AND valid = 1 ORDER BY created_at, message_id');
  const openSession = db.prepare('SELECT id, messages, completed_at AS completedAt FROM rp_training_session WHERE discord_id = ? AND channel_id = ? AND last_at >= ? ORDER BY last_at DESC LIMIT 1');
  const insSession = db.prepare('INSERT INTO rp_training_session (id, discord_id, channel_id, started_at, last_at, messages) VALUES (?, ?, ?, ?, ?, 1)');
  const touchSession = db.prepare('UPDATE rp_training_session SET last_at = MAX(last_at, ?), messages = messages + 1 WHERE id = ?');
  const doneSession = db.prepare('UPDATE rp_training_session SET completed_at = ? WHERE id = ?');
  const setMsgSession = db.prepare('UPDATE rp_message SET session_id = ? WHERE message_id = ?');
  const seenEvent = db.prepare('SELECT 1 FROM progress_event WHERE discord_id = ? AND ref = ?');

  /** Tipo do canal: o próprio canal manda; senão o pai (thread) ou a categoria. Bloqueado vence treino, treino vence RP. */
  function channelKind(channelId: string, parents: string[] = []): ChannelKind | null {
    const kinds = [channelId, ...parents].map((id) => (chanStmt.get(id) as { kind: ChannelKind } | undefined)?.kind ?? null);
    const first = kinds.find((k) => k !== null) ?? null;
    if (kinds.includes('bloqueado')) return 'bloqueado';
    return first;
  }

  function payBlock(uid: string, bucket: number, at: number): number {
    const st = bucketStats.get(uid, bucket) as { n: number; chars: number };
    if (st.n < RP_CONFIG.blockMinMessages || st.chars < RP_CONFIG.blockMinChars) return 0;
    const ref = `rp:${uid}:${bucket}`;
    if (deps.xp.paid('char', ref)) return 0;
    const day = dayKey(at);
    const d = (getDaily.get(uid, day) as { blocks: number; xp: number; goal: number; completedAt: number | null } | undefined) ?? { blocks: 0, xp: 0, goal: RP_CONFIG.dailyGoalXp, completedAt: null };
    if (d.blocks >= RP_CONFIG.maxBlocksPerDay || d.xp >= RP_CONFIG.maxBlocksPerDay * RP_CONFIG.blockXp) return 0;
    const r = deps.xp.award(uid, RP_CONFIG.blockXp, 'rp', ref, 'RP automático (bloco de 10 min)', { day, bucket });
    if (r.applied) ctx.progressEvent?.(uid, ref, 'rp-bloco', {});
    if (!r.applied) return 0;
    const xp = d.xp + RP_CONFIG.blockXp;
    // meta diária interna: acompanha o progresso até 500; concluir não paga nada a mais
    upsertDaily.run(uid, day, d.blocks + 1, xp, d.goal, d.completedAt ?? (xp >= d.goal ? at : null));
    return RP_CONFIG.blockXp;
  }

  /** Cena: só conta quem respondeu a outra pessoa (interação real), com 3+ mensagens válidas e 2+ participantes. */
  function sceneStep(sceneId: string): { credited: string[]; missions: MissionRow[] } {
    const authors = (sceneMsgs.all(sceneId) as { author: string }[]).map((r) => r.author);
    const participants = new Set(authors);
    if (authors.length < SCENE_CONFIG.minMessages || participants.size < SCENE_CONFIG.minParticipants) return { credited: [], missions: [] };
    const replied = new Set<string>();
    for (let i = 1; i < authors.length; i++) if (authors.slice(0, i).some((a) => a !== authors[i])) replied.add(authors[i]);
    const credited: string[] = [];
    const missions: MissionRow[] = [];
    for (const uid of replied) {
      // a mesma cena conta uma vez por jogador
      if (seenEvent.get(uid, `cena:${sceneId}`) || !ctx.getChar(uid)) continue;
      missions.push(...deps.missions.applyEvent(uid, `cena:${sceneId}`, 'cena', { scenes: 1 }));
      credited.push(uid);
    }
    return { credited, missions };
  }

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
    onMessage(m: RpMessage): RpResult {
      const res: RpResult = { kind: null, valid: false, xp: 0, sceneCredits: [], trainingSession: false, missions: [] };
      if (m.isBot) return res;
      const kind = channelKind(m.channelId, m.parents);
      res.kind = kind;
      if (kind !== 'rp' && kind !== 'treino') return res;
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
        const bucket = Math.floor(m.createdAt / RP_CONFIG.blockMs);
        const ins = insMsg.run(m.messageId, m.authorId, m.channelId, kind, text.length, valid ? 1 : 0, reason, JSON.stringify(sig), bucket, m.createdAt);
        if (!ins.changes) return { ...res, reason: 'já processada' };
        res.valid = valid;
        if (reason) res.reason = reason;
        if (!valid) return res;

        if (kind === 'rp') {
          res.xp = payBlock(m.authorId, bucket, m.createdAt);
          // cena do canal (ou da thread)
          const open = openScene.get(m.channelId, m.createdAt - SCENE_CONFIG.gapMs) as { id: string } | undefined;
          const sceneId = open?.id ?? `${m.channelId}:${m.messageId}`;
          if (open) touchScene.run(m.createdAt, sceneId);
          else insScene.run(sceneId, m.channelId, m.createdAt, m.createdAt);
          setMsgScene.run(sceneId, m.messageId);
          const s = sceneStep(sceneId);
          res.sceneCredits = s.credited;
          res.missions.push(...s.missions);
        } else {
          // sessão narrada no canal de treino: N mensagens válidas sem pausa longa
          const open = openSession.get(m.authorId, m.channelId, m.createdAt - RP_TRAINING_CONFIG.gapMs) as { id: string; messages: number; completedAt: number | null } | undefined;
          let id = open?.id;
          let count = 1;
          if (open && !open.completedAt) {
            touchSession.run(m.createdAt, open.id);
            count = open.messages + 1;
          } else {
            id = `${m.channelId}:${m.messageId}`;
            insSession.run(id, m.authorId, m.channelId, m.createdAt, m.createdAt);
          }
          setMsgSession.run(id!, m.messageId);
          if (count >= RP_TRAINING_CONFIG.minMessages) {
            doneSession.run(m.createdAt, id!);
            res.trainingSession = true;
            res.missions.push(...deps.missions.applyEvent(m.authorId, `treino-rp:${id}`, 'treino', { trainings: 1 }));
            deps.training.recordSession(m.authorId, { source: 'rp', ref: `treino-rp:${id}` });
          }
        }
        return res;
      });
    },

    /** Meta diária de RP (interna: preparada para o perfil/site, não aparece no /missoes). */
    dailyGoal(discordId: string, now = ctx.now()): { day: string; xp: number; blocks: number; goal: number; completed: boolean } {
      const day = dayKey(now);
      const d = getDaily.get(discordId, day) as { blocks: number; xp: number; goal: number; completedAt: number | null } | undefined;
      return { day, xp: d?.xp ?? 0, blocks: d?.blocks ?? 0, goal: d?.goal ?? RP_CONFIG.dailyGoalXp, completed: !!d?.completedAt };
    },
  };
  return rp;
}

export type RpService = ReturnType<typeof createRp>;
