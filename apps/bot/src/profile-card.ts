// Foto do jogador para o cartão do /perfil (src/art/telas.ts): imagem da ficha aprovada, senão o avatar do Discord,
// senão uma silhueta.

import sharp from "sharp";
import type { CharacterRow, Repo } from "@ego/db";
import { criarMemoria } from "./fila";

export const SILHOUETTE = Buffer.from(`<svg width="258" height="344" xmlns="http://www.w3.org/2000/svg"><rect width="258" height="344" fill="#111a3a"/><circle cx="129" cy="130" r="56" fill="#22305f"/><path d="M24 344c0-72 47-120 105-120s105 48 105 120z" fill="#22305f"/></svg>`);

/** Avatares baixados, por 10 min (avatar novo tem outro endereço). */
const avatares = criarMemoria<Buffer>(100, 10 * 60_000);
const baixar = (url: string) =>
  avatares(url, async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error(`avatar: ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  });

/** `avatar` pode ser uma função: só é chamada se a ficha não tiver foto. */
export async function photoOf(repo: Repo, c: Pick<CharacterRow, "discordId">, avatar: string | null | (() => Promise<string | null>)): Promise<Buffer> {
  const f = repo.fichas.approvedOf(c.discordId);
  const img = f ? repo.fichas.photo(f.id) : null;
  let src: Buffer | null = img ? Buffer.from(img.data) : null;
  if (!src && avatar) {
    try {
      const url = typeof avatar === "function" ? await avatar() : avatar;
      if (url) src = await baixar(url.replace(/size=\d+/, "size=512"));
    } catch {
      /* sem avatar: silhueta */
    }
  }
  // confere se abre (arquivo corrompido não pode derrubar o perfil)
  if (src) await sharp(src).metadata().catch(() => (src = null));
  return src ?? SILHOUETTE;
}
