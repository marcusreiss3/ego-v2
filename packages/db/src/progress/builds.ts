// Espaços de build: o 2º libera no nível 40. Salvar é guardar a configuração atual (linhagens, pontos
// distribuídos, árvore e montagem); trocar carrega a outra. Sem desconto de redistribuição: editar depois de
// trocar custa o mesmo de sempre. Regras: 1 troca por dia, nada durante evento competitivo, nada no meio de partida.
// Pontos treinados não fazem parte da build (ficam com o personagem).

import { BUILD_SLOT2_LEVEL, getLineage, loadoutProblem, techPointsFree, type AttrKey } from '@ego/content';
import { autoLoadout, autoSpend, capsOf, lineageSlotsAt, refundSpent, roomOf, sumAttrs, syncDerived, totalPoints, zeroAttrs, type BuildSnapshot, type CharacterRow } from '../character';
import { dayKey } from '../time';
import type { Ctx } from './ctx';

/** Partida da Activity sem sinal por mais que isso deixa de travar a troca. */
const MATCH_STALE_MS = 2 * 3600_000;

export function createBuilds(ctx: Ctx) {
  const { db } = ctx;

  const snap = (c: CharacterRow): BuildSnapshot => ({
    lineages: [...c.lineages],
    spent: { ...c.spent },
    tree: [...c.tree],
    loadout: [...c.loadout],
    autoAttrs: c.autoAttrs,
    autoTree: c.autoTree,
    savedAt: ctx.now(),
  });

  /** Carrega a build validando tudo de novo (linhagens que tem, espaços do nível, tetos, pontos e árvore). */
  function load(c: CharacterRow, b: BuildSnapshot) {
    const lins = b.lineages.filter((id, i) => getLineage(id) && c.owned[id] && (i > 0 || getLineage(id)!.position === c.position)).slice(0, lineageSlotsAt(c.level));
    if (lins.length && lins[0] === b.lineages[0]) c.lineages = lins;
    c.autoAttrs = b.autoAttrs;
    c.autoTree = b.autoTree;
    // árvore: só nós das linhagens equipadas e dentro dos pontos do nível
    c.tree = b.tree.filter((id) => c.lineages.includes(id.split('.')[0]));
    if (techPointsFree(c) < 0) c.tree = [];
    c.loadout = loadoutProblem(c, b.loadout) ? [] : [...b.loadout];
    autoLoadout(c);
    // pontos distribuídos: precisam caber no total e nos tetos de agora
    c.spent = zeroAttrs();
    syncDerived(c);
    const caps = capsOf(c);
    const fits = sumAttrs(b.spent) <= totalPoints(c) && (Object.keys(b.spent) as AttrKey[]).every((k) => b.spent[k] <= roomOf({ spent: zeroAttrs(), trained: c.trained }, caps, k));
    if (fits) c.spent = { ...b.spent };
    else refundSpent(c);
    syncDerived(c);
    if (c.autoAttrs) autoSpend(c);
  }

  const builds = {
    slotsAt: (level: number) => (level >= BUILD_SLOT2_LEVEL ? 2 : 1),

    inMatch(discordId: string): boolean {
      const r = db.prepare('SELECT started_at AS at FROM active_match WHERE discord_id = ?').get(discordId) as { at: number } | undefined;
      return !!r && ctx.now() - r.at < MATCH_STALE_MS;
    },
    setInMatch(discordId: string, room: string | null) {
      if (room === null) db.prepare('DELETE FROM active_match WHERE discord_id = ?').run(discordId);
      else db.prepare('INSERT INTO active_match (discord_id, room, started_at) VALUES (?, ?, ?) ON CONFLICT(discord_id) DO UPDATE SET room = excluded.room, started_at = excluded.started_at').run(discordId, room, ctx.now());
    },
    competitiveLock: () => ctx.setting('competitive_lock') === '1',

    /** Motivo de não poder trocar agora (null = pode). */
    swapProblem(c: CharacterRow, slot: number): string | null {
      if (builds.slotsAt(c.level) < 2) return `O 2º espaço de build libera no nível ${BUILD_SLOT2_LEVEL}`;
      if (slot !== 0 && slot !== 1) return 'Espaço inválido';
      if (slot === c.builds.active) return 'Essa build já está em uso';
      if (!c.builds.slots[slot]) return 'Esse espaço está vazio: salve uma build nele primeiro';
      if (c.builds.lastSwapDay === dayKey(ctx.now())) return 'Você já trocou de build hoje';
      if (builds.competitiveLock()) return 'Trocas de build estão bloqueadas durante o evento competitivo';
      if (builds.inMatch(c.discordId)) return 'Você está numa partida da Activity agora';
      return null;
    },

    /** Guarda a configuração atual no espaço (o espaço em uso acompanha a ficha). */
    save(discordId: string, slot: number): { ok: true; character: CharacterRow } | { ok: false; error: string } {
      return ctx.tx(() => {
        const c = ctx.getChar(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        if (slot < 0 || slot >= builds.slotsAt(c.level)) return { ok: false as const, error: `O 2º espaço de build libera no nível ${BUILD_SLOT2_LEVEL}` };
        if (slot !== c.builds.active && builds.inMatch(discordId)) return { ok: false as const, error: 'Você está numa partida da Activity agora' };
        c.builds.slots[slot] = snap(c);
        ctx.saveChar(c);
        return { ok: true as const, character: c };
      });
    },

    swap(discordId: string, slot: number): { ok: true; character: CharacterRow } | { ok: false; error: string } {
      return ctx.tx(() => {
        const c = ctx.getChar(discordId);
        if (!c) return { ok: false as const, error: 'Sem ficha' };
        const prob = builds.swapProblem(c, slot);
        if (prob) return { ok: false as const, error: prob };
        c.builds.slots[c.builds.active] = snap(c);
        load(c, c.builds.slots[slot]!);
        c.builds.active = slot;
        c.builds.lastSwapDay = dayKey(ctx.now());
        ctx.saveChar(c);
        return { ok: true as const, character: c };
      });
    },
  };
  return builds;
}

export type BuildService = ReturnType<typeof createBuilds>;
