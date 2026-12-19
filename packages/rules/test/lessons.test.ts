import { describe, expect, it } from 'vitest';
import { LESSONS, LESSON_PLAN, allLineages, type LessonId } from '@ego/content';
import { actionOptions, botAttrs, createLesson, getPlayer, lessonSlot, lessonTech, lessonsFor, playLesson, techProblem, type LessonPlayer, type MatchState, type RosterData, type TurnInput } from '../src/index';

/** Ficha recém-criada: atributos do nível 1 e uma única técnica. */
function novato(lineage: string, tech: string | null): LessonPlayer {
  const l = allLineages().find((x) => x.id === lineage)!;
  const keeper = l.position === 'goleiro';
  const roster: RosterData = {
    name: 'Novato', attrs: botAttrs(keeper ? 'goleiro' : 'atacante', 1, l.rarity, l), lineages: [l.id], loadout: tech ? [tech] : [], techs: tech ? { [tech]: 0 } : {},
    variants: {}, gear: {}, gearFx: {}, traits: [], flow: null, rarity: l.rarity,
  };
  return { id: 'u1', keeper, roster };
}

/** Todas as jogadas com a técnica que a tela deixa montar nesta cena (sem andar). */
function techTurns(s: MatchState, p: LessonPlayer): TurnInput[] {
  const me = getPlayer(s, s.actor), t = lessonTech(p.roster.loadout)!;
  if (t.kind === 'reacao') return techProblem(s, me, t.id, 'reacao') ? [] : [{ action: { kind: 'nada' }, arm: t.id }];
  const cells = Array.from({ length: 13 * 9 }, (_, i) => ({ x: i % 13, y: Math.floor(i / 13) }));
  const params = [{}, { zone: 1 as const }, ...s.players.map((x) => ({ target: x.id })), ...cells.map((cell) => ({ cell }))];
  const ok = params.filter((x) => techProblem(s, me, t.id, t.kind as 'acao' | 'apoio', x) === null);
  return ok.map((x) => (t.kind === 'apoio' ? { action: { kind: 'nada' }, support: { tech: t.id, ...x } } : { action: { kind: 'tecnica', tech: t.id, ...x } }));
}

const jogada: Record<Exclude<LessonId, 'tecnica'>, (s: MatchState) => TurnInput> = {
  mover: (s) => ({ move: { ...s.ball.pos }, action: { kind: 'nada' } }),
  passe: () => ({ action: { kind: 'passe', style: 'rasteiro', target: 'A2' } }),
  drible: (s) => { const d = actionOptions(s, s.actor).dribble[0]; return { action: { kind: 'drible', type: d.types[0], target: d.target } }; },
  desarme: () => ({ action: { kind: 'desarme', target: 'B1' } }),
  chute: () => ({ action: { kind: 'chute', zone: 0 } }),
  ler: () => ({ action: { kind: 'ler', zone: 2 } }),
  repor: () => ({ action: { kind: 'repor', target: 'A2' } }),
  comandar: () => ({ action: { kind: 'comandar', target: 'A3' } }),
};

describe('aula do tutorial', () => {
  it('toda lição do plano tem texto', () => {
    for (const id of [...LESSON_PLAN.linha, ...LESSON_PLAN.goleiro]) expect(LESSONS[id].text).toBeTruthy();
  });

  it('cenas sem dois jogadores na mesma casa e com a vez do jogador', () => {
    for (const lin of allLineages()) {
      const p = novato(lin.id, lin.techniques[0].id);
      for (const id of lessonsFor(p)) {
        const s = createLesson(id, p, 'x');
        expect(new Set(s.players.map((x) => `${x.pos.x},${x.pos.y}`)).size, `${lin.id}/${id}`).toBe(s.players.length);
        expect(s.actor).toBe(lessonSlot(p.keeper));
      }
    }
  });

  it('qualquer linhagem no nível 1 termina todas as lições, sem depender da sorte', () => {
    for (const lin of allLineages()) {
      const p = novato(lin.id, lin.techniques[0].id);
      for (const id of lessonsFor(p)) {
        if (id === 'tecnica') continue;
        for (let k = 0; k < 3; k++) {
          const s = createLesson(id, p, `${lin.id}-${k}`);
          expect(playLesson(id, s, jogada[id](s)), `${lin.id}/${id}/${k}`).not.toBeNull();
        }
      }
    }
  });

  it('a lição de técnica funciona com todas as técnicas do jogo (menos Despertar)', () => {
    for (const lin of allLineages())
      for (const t of lin.techniques.filter((x) => x.kind !== 'despertar')) {
        const p = novato(lin.id, t.id);
        const s = createLesson('tecnica', p, t.id);
        const turns = techTurns(s, p);
        expect(turns.length, `${t.id} (${t.kind}/${t.base}) não cabe na cena`).toBeGreaterThan(0);
        expect(turns.some((x) => playLesson('tecnica', s, x)), t.id).toBe(true);
      }
  });

  it('jogada errada não conta e não mexe na cena', () => {
    const p = novato('isagi', null);
    for (const id of lessonsFor(p)) {
      const s = createLesson(id, p, 'y');
      const before = structuredClone(s);
      expect(playLesson(id, s, { action: { kind: 'nada' } }), id).toBeNull();
      expect(s).toEqual(before);
    }
  });

  it('sem técnica montada, a lição de técnica não aparece', () => {
    expect(lessonsFor(novato('isagi', null))).not.toContain('tecnica');
  });
});
