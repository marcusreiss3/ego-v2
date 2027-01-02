import { buyProblem, getLineage } from '@ego/content';
import { describe, expect, it } from 'vitest';

describe('talentos da árvore', () => {
  it('pedem qualquer técnica da linhagem, não só a primeira', () => {
    const l = getLineage('isagi')!;
    const tecnicas = l.tree.filter((n) => n.type === 'tecnica').map((n) => n.id);
    const talento = l.tree.find((n) => n.type === 'talento')!;
    const dono = (tree: string[]) => ({ level: 20, lineages: ['isagi'], tree });
    expect(buyProblem(dono([]), talento.id)).toMatch(/técnica desta linhagem/);
    expect(tecnicas.length).toBeGreaterThan(1);
    for (const t of tecnicas) expect(buyProblem(dono([t]), talento.id)).toBeNull();
  });
});
