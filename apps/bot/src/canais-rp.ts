// Canais de RP do servidor oficial. A categoria vale para todos os canais, posts de fórum e threads dentro dela, então
// canal novo em Tokyo ou Kyoto já entra sozinho. Cada categoria é marcada uma vez só: o que a staff mudar depois em
// /admin canal fica como está.

import type { Repo } from "@ego/db";
import type { Client } from "discord.js";

export const CATEGORIAS_RP: Record<string, string> = {
  Tokyo: "1580211488424202440",
  "Caminho Kyoto": "1580213191940767776",
  Kyoto: "1580213388502499468",
  "Caminho Tokyo": "1580213807156822036",
  "Complexo Blue Lock": "1580218876577185874",
  "Caminho Blue Lock": "1580644470993584138",
};

const KEY = "rp.categorias_marcadas";

export function marcarCanaisRp(repo: Repo, client: Client<true>) {
  const feitas = new Set((repo.getSetting(KEY) ?? "").split(",").filter(Boolean));
  const novas = Object.entries(CATEGORIAS_RP).filter(([, id]) => !feitas.has(id) && client.channels.cache.has(id));
  if (!novas.length) return;
  const marcadas = new Set(repo.progress.rp.channels().map((x) => x.channelId));
  for (const [, id] of novas) {
    if (!marcadas.has(id)) repo.progress.adminChannel(client.user.id, id, "rp");
    feitas.add(id);
  }
  repo.setSetting(KEY, [...feitas].join(","));
  console.log(`canais de RP marcados: ${novas.map(([nome]) => nome).join(", ")}`);
}
