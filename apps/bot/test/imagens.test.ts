import sharp from 'sharp';
import { expect, it } from 'vitest';
import { REGIONAL_TEAMS, TRAITS, allLineages } from '@ego/content';
import { openDb } from '@ego/db';
import { ACADEMIAS, campanhaArt, capaArt } from '../src/academias';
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

it('ficha das academias: as oito escolas, imagens na largura certa e resultados que batem entre rivais', async () => {
  expect(ACADEMIAS.map((a) => a.id).sort()).toEqual(REGIONAL_TEAMS.map((t) => t.id).sort());
  for (const a of ACADEMIAS)
    for (const j of a.jogos) {
      const volta = ACADEMIAS.find((x) => x.id === j.rival)!.jogos.find((x) => x.rival === a.id && x.fase === j.fase);
      expect(volta?.venceu, `${a.id} x ${j.rival}`).toBe(!j.venceu);
    }
  await enche((await Promise.all(ACADEMIAS.map(async (a) => [await capaArt(a), await campanhaArt(a)]))).flat());
}, 60_000);
