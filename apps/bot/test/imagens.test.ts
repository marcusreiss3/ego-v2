import sharp from 'sharp';
import { expect, it } from 'vitest';
import { TRAITS, allLineages } from '@ego/content';
import { openDb } from '@ego/db';
import { atributosArt, giroArt, linhagensArt, linhagemArt, missoesArt, perfilArt, tracosArt } from '../src/art/telas';

/** O Discord encolhe a imagem até 350 px de altura: bloco mais alto que isto deixa o container sobrando. */
const enche = async (blocos: Buffer[]) => {
  for (const b of blocos) {
    const m = await sharp(b).metadata();
    expect(m.width! / m.height!).toBeGreaterThan(1.61);
  }
};

it('todo bloco de imagem ocupa a largura do container', async () => {
  const repo = openDb(':memory:');
  const c = repo.createCharacter({ discordId: '100000000000000001', name: 'Teste', lineage: 'isagi' });
  for (const l of allLineages()) c.owned[l.id] = 2;
  const p = repo.progress.missions.view(c.discordId).daily;
  const longos = [...TRAITS].sort((a, b) => b.desc.length - a.desc.length).slice(0, 3).map((t) => t.id);
  for (const blocos of await Promise.all([
    perfilArt(repo, c, null),
    atributosArt(c),
    giroArt(c),
    linhagensArt(c),
    linhagemArt('loki', { rotulo: 'x' }),
    tracosArt(longos, { titulo: 'x', rotulo: 'x', livres: 3 }),
    missoesArt(c, p.missions, p.bonus, true),
    missoesArt(c, [...p.missions, ...p.missions], p.bonus, false),
  ]))
    await enche(blocos);
}, 60_000);
