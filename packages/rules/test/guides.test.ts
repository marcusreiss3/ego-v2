import { COMMAND_REFERENCE, GUIDES, GUIDE_CATEGORIES, TUTORIAL_STEPS, foldText, getGuide, guideSearchText, guideUrl } from '@ego/content';
import { describe, expect, it } from 'vitest';

describe('guias do portal', () => {
  it('slugs únicos, categorias válidas e todo guia com resumo, onde acessar e corpo', () => {
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const cats = new Set(GUIDE_CATEGORIES.map((c) => c.id));
    for (const g of GUIDES) {
      expect(cats.has(g.cat), g.slug).toBe(true);
      expect(g.summary.length, g.slug).toBeGreaterThan(10);
      expect(g.where.length, g.slug).toBeGreaterThan(3);
      expect(g.body.length, g.slug).toBeGreaterThan(0);
      expect(g.slug).toMatch(/^[a-z0-9-]+$/);
    }
    // toda categoria tem pelo menos um guia
    for (const c of GUIDE_CATEGORIES) expect(GUIDES.some((g) => g.cat === c.id), c.id).toBe(true);
  });

  it('links internos apontam para guias que existem', () => {
    for (const g of GUIDES) for (const r of g.related ?? []) expect(getGuide(r), `${g.slug} → ${r}`).toBeTruthy();
    for (const c of COMMAND_REFERENCE) expect(getGuide(c.guide), c.name).toBeTruthy();
    for (const s of TUTORIAL_STEPS) expect(getGuide(s.guide), s.id).toBeTruthy();
  });

  it('nenhum número ficou como NaN/undefined no texto', () => {
    for (const g of GUIDES) expect(guideSearchText(g), g.slug).not.toMatch(/\b(nan|undefined|null)\b/);
  });

  it('Progressão abre pelo resumo, com link para cada sistema', () => {
    expect(GUIDES.find((g) => g.cat === 'progressao')?.slug).toBe('evoluir');
    expect(getGuide('evoluir')!.related).toEqual(expect.arrayContaining(['xp-e-niveis', 'treino', 'maestria', 'atributos', 'arvore', 'linhagens']));
  });

  it('busca acha por comando e por nome sem acento', () => {
    const find = (q: string) => GUIDES.filter((g) => guideSearchText(g).includes(foldText(q))).map((g) => g.slug);
    expect(find('/treino')).toContain('treino');
    expect(find('folego')).toContain('folego');
    expect(find('Ego Shards')).toContain('ego-shards');
  });

  it('link direto do guia', () => {
    expect(guideUrl('https://x.trycloudflare.com/', 'giros')).toBe('https://x.trycloudflare.com/site/#guias/giros');
    expect(guideUrl('https://x.trycloudflare.com')).toBe('https://x.trycloudflare.com/site/#guias');
  });
});
