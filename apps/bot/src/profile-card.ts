// Foto do jogador para o cartão do /perfil (src/art/telas.ts): imagem da ficha aprovada, senão o avatar do Discord,
// senão uma silhueta.

import sharp from "sharp";
import type { CharacterRow, Repo } from "@ego/db";

export const SILHOUETTE = Buffer.from(`<svg width="258" height="344" xmlns="http://www.w3.org/2000/svg"><rect width="258" height="344" fill="#111a3a"/><circle cx="129" cy="130" r="56" fill="#22305f"/><path d="M24 344c0-72 47-120 105-120s105 48 105 120z" fill="#22305f"/></svg>`);

export async function photoOf(repo: Repo, c: Pick<CharacterRow, "discordId">, avatar: string | null): Promise<Buffer> {
  const f = repo.fichas.approvedOf(c.discordId);
  const img = f ? repo.fichas.image(f.id) : null;
  let src: Buffer | null = img ? Buffer.from(img.data) : null;
  if (!src && avatar) {
    try {
      const r = await fetch(avatar.replace(/size=\d+/, "size=512"), { signal: AbortSignal.timeout(3000) });
      if (r.ok) src = Buffer.from(await r.arrayBuffer());
    } catch {
      /* sem avatar: silhueta */
    }
  }
  // confere se abre (arquivo corrompido não pode derrubar o perfil)
  if (src) await sharp(src).metadata().catch(() => (src = null));
  return src ?? SILHOUETTE;
}
