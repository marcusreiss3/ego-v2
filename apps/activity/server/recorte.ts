// Recorte da foto da ficha: o jogador escolhe no portal o pedaço da imagem que aparece. A imagem é a mesma que a staff
// aprovou (só esconde o resto), então não passa por análise. O corte é feito uma vez, ao salvar.

import sharp from "sharp";
import { CROP_RATIO, CROP_ZOOM_MAX, type CropPos } from "@ego/db";

/** Lado maior do recorte salvo: sobra para a tela mais nítida. */
const LADO_MAX = 1000;

/** `x`, `y` e `w` em fração da imagem já virada (EXIF). A altura sai da largura (4:5). Null: pedido inválido. */
export async function recortar(data: Uint8Array, pos: CropPos): Promise<{ data: Uint8Array; pos: CropPos } | null> {
  if (![pos.x, pos.y, pos.w].every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const src = sharp(data);
  const { width: W, height: H } = (await src.metadata()).autoOrient;
  const maior = Math.min(W, H * CROP_RATIO);
  // folga de arredondamento do navegador
  const lw = pos.w * W;
  if (lw > maior * 1.01 + 1 || lw < (maior / CROP_ZOOM_MAX) * 0.99) return null;
  const w = Math.max(1, Math.min(W, Math.round(Math.min(lw, maior))));
  const h = Math.max(1, Math.min(H, Math.round(w / CROP_RATIO)));
  const left = Math.max(0, Math.min(W - w, Math.round(pos.x * W)));
  const top = Math.max(0, Math.min(H - h, Math.round(pos.y * H)));
  const out = await sharp(data)
    .rotate()
    .extract({ left, top, width: w, height: h })
    .resize(LADO_MAX, LADO_MAX, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
  return { data: new Uint8Array(out), pos: { x: left / W, y: top / H, w: w / W } };
}
