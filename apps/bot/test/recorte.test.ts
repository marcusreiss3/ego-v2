import sharp from 'sharp';
import { expect, it } from 'vitest';
import { recortar } from '../../activity/server/recorte';

/** 400 × 1000: metade de cima vermelha, metade de baixo azul. */
const foto = () =>
  sharp({ create: { width: 400, height: 1000, channels: 3, background: '#f00' } }).composite([{ input: { create: { width: 400, height: 500, channels: 3, background: '#00f' } }, left: 0, top: 500 }]);
const cor = async (d: Uint8Array) => {
  const { dominant: c } = await sharp(d).stats();
  return c.r > 128 ? 'vermelho' : 'azul';
};

it('recorta em 4:5 o pedaço escolhido', async () => {
  const png = await foto().png().toBuffer();
  const r = (await recortar(png, { x: 0, y: 0, w: 1 }))!;
  expect(await sharp(r.data).metadata()).toMatchObject({ width: 400, height: 500, format: 'webp' });
  expect(await cor(r.data)).toBe('vermelho');
  expect(await cor((await recortar(png, { x: 0.25, y: 0.6, w: 0.5 }))!.data)).toBe('azul');
  // passou da borda: encosta nela
  expect((await recortar(png, { x: 0.9, y: 0.9, w: 0.5 }))!.pos).toEqual({ x: 0.5, y: 0.75, w: 0.5 });
});

it('foto de celular deitada (EXIF): vale a posição que a pessoa vê', async () => {
  const deitada = await sharp(await foto().png().toBuffer()).rotate(270).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const r = (await recortar(deitada, { x: 0, y: 0, w: 1 }))!;
  expect(await sharp(r.data).metadata()).toMatchObject({ width: 400, height: 500 });
  expect(await cor(r.data)).toBe('vermelho');
});

it('recusa números inválidos', async () => {
  const png = await foto().png().toBuffer();
  for (const p of [{ x: NaN, y: 0, w: 1 }, { x: 0, y: 0, w: 0 }, { x: 0, y: 0, w: 3 }, { x: 0, y: 0, w: 0.01 }, { x: '0', y: 0, w: 1 }]) expect(await recortar(png, p as never)).toBeNull();
});
