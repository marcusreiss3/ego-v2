// Cada painel do jogador com a imagem: junta o desenho (src/art/telas.ts) com os textos e botões da tela
// (src/screens.ts e src/progress-screens.ts). Se o desenho falhar, `comArte` monta a versão só em texto.

import { createHash } from "node:crypto";
import { ATTR_LABEL, getLineage, itemName, type AttrKey, type Item } from "@ego/content";
import type { CharacterRow, Repo, SpinResult } from "@ego/db";
import { atributosArt, buildsArt, giroArt, itemArt, linhagemArt, linhagensArt, missoesArt, mochilaArt, rankingArt, resultadoGiroArt, tracosDaFicha, treinoArt } from "./art/telas";
import { criarMemoria } from "./fila";
import { finalScene } from "./giro-linhagem";
import { SILHOUETTE, photoOf } from "./profile-card";
import { buildsScreen, missionsScreen, trainingScreen, type MissionTab } from "./progress-screens";
import { RANK_LABEL, attributes, backpack, gacha, gachaResult, itemDetail, lineages, ranking, traitsScreen, type RankKind } from "./screens";
import { comArte, num, type Cena } from "./ui";

export const attributesScene = (c: CharacterRow, amount: number, msg = ""): Promise<Cena> =>
  comArte("atributos", `Atributos, ${c.freePoints} ponto(s) livre(s): ${(Object.keys(c.attrs) as AttrKey[]).map((k) => `${ATTR_LABEL[k]} ${c.attrs[k]}`).join(", ")}`, () => atributosArt(c), (art) => attributes(c, amount, msg, art));

export const gachaScene = (c: CharacterRow): Promise<Cena> => comArte("giro", `Giro de linhagem: chances e garantias. Saldo de ${num(c.coins)} moedas`, () => giroArt(c), (art) => gacha(c, art));

/** Resultado do giro. Com linhagem animada, o final da animação abre a tela (no giro de 10, seguido dos dez resultados). */
export async function gachaResultScene(c: CharacterRow, rs: SpinResult[], animada: string | null = null): Promise<Cena> {
  if (!animada) return resultadoScene(c, rs);
  const fim = finalScene(animada);
  if (rs.length === 1) return { parts: gachaResult(c, rs, fim.parts[0], true), files: fim.files };
  const todos = await resultadoScene(c, rs);
  return { parts: [...fim.parts, ...todos.parts], files: [...fim.files, ...todos.files] };
}

const resultadoScene = (c: CharacterRow, rs: SpinResult[]): Promise<Cena> =>
  comArte("resultado", `Resultado do giro: ${rs.map((r) => `${r.lineage.name}${r.isNew ? " (nova)" : ""}`).join(", ")}`, () => resultadoGiroArt(c, rs), (art) => gachaResult(c, rs, art));

export function lineagesScene(repo: Repo, c: CharacterRow, picked: string | null, msg = ""): Promise<Cena> {
  const l = picked ? getLineage(picked) : null;
  const slot = l ? c.lineages.indexOf(l.id) : -1;
  const draw = () => (l ? linhagemArt(l.id, { rotulo: "Sua coleção", estado: slot === 0 ? "Principal" : slot > 0 ? `No espaço ${slot + 1}` : undefined, cenario: "bg-linhagens" }) : linhagensArt(c));
  return comArte("linhagens", l ? `Linhagem ${l.name}` : `Linhagens equipadas e coleção (${Object.keys(c.owned).length})`, draw, (art) => lineages(repo, c, picked, msg, art));
}

export const backpackScene = (repo: Repo, c: CharacterRow, msg = ""): Promise<Cena> => {
  const itens = repo.items(c.discordId);
  return comArte("mochila", `Mochila com ${itens.length} item(ns) e ${num(c.coins)} moedas`, () => mochilaArt(c, ordenar(itens)), (art) => backpack(repo, c, msg, art));
};
const ORDEM = ["lendaria", "epica", "rara", "comum"];
const ordenar = (xs: Item[]) => [...xs].sort((a, b) => ORDEM.indexOf(a.rarity) - ORDEM.indexOf(b.rarity) || b.plus - a.plus);

export const itemScene = (repo: Repo, c: CharacterRow, it: Item, msg = "", confirm = false): Promise<Cena> => comArte("item", `${itemName(it)}, qualidade ${it.quality}%`, () => itemArt(c, it), (art) => itemDetail(repo, c, it, msg, confirm, art));

export function missionsScene(repo: Repo, c: CharacterRow, msg = "", tab: MissionTab = "diaria"): Promise<Cena> {
  const v = repo.progress.missions.view(c.discordId);
  const p = tab === "diaria" ? v.daily : v.weekly;
  return comArte("missoes", `Missões ${tab === "diaria" ? "diárias" : "semanais"}: ${p.missions.map((m) => `${m.def.name} ${Math.min(m.goal, m.progress)}/${m.goal}`).join(", ")}`, () => missoesArt(c, p.missions, p.bonus, tab === "diaria"), (art) => missionsScreen(repo, c, msg, tab, art));
}

export const trainingScene = (repo: Repo, c: CharacterRow, opts: { msg?: string; confirm?: AttrKey } = {}): Promise<Cena> => comArte("treino", "Treino especializado: foco, sessões e dias do ciclo", () => treinoArt(repo, c), (art) => trainingScreen(repo, c, { ...opts, art }));

export const buildsScene = (repo: Repo, c: CharacterRow, msg = ""): Promise<Cena> => comArte("builds", `Builds: usando a ${c.builds.active + 1}`, () => buildsArt(repo, c), (art) => buildsScreen(repo, c, msg, art));

export const traitsScene = (c: CharacterRow, msg = ""): Promise<Cena> => comArte("tracos", "Traços do jogador", () => tracosDaFicha(c), (art) => traitsScreen(c, msg, art));

/** Avatar do Discord de alguém (null se não achar). */
export type AvatarOf = (discordId: string) => Promise<string | null>;

/** Rankings já desenhados. A chave leva tudo que aparece na imagem: mudou a lista ou uma foto, desenha de novo. */
const rankings = criarMemoria<Buffer[]>(24);

export function rankingScene(repo: Repo, kind: RankKind, viewer: string, avatarOf?: AvatarOf): Promise<Cena> {
  const lista = repo.ranking(kind, 10);
  // top 3: foto da ficha aprovada, senão o avatar do Discord (as três buscadas juntas); sem nenhuma, fica a gema
  const fotos = () =>
    Promise.all(lista.slice(0, 3).map(async (p) => {
      const b = await photoOf(repo, p, async () => (await avatarOf?.(p.discordId).catch(() => null)) ?? repo.getSetting(`avatar:${p.discordId}`));
      return b === SILHOUETTE ? null : b;
    }));
  const un = (p: (typeof lista)[number]) => (kind === "nivel" ? `nível ${p.level}` : `${num(p.value)} ${kind === "gols" ? (p.value === 1 ? "gol" : "gols") : p.value === 1 ? "vitória" : "vitórias"}`);
  const desenhar = async () => {
    const fs = await fotos();
    // só quem está na lista aparece destacado; para os outros a imagem é a mesma
    const quem = lista.some((p) => p.discordId === viewer) ? viewer : "";
    const chave = JSON.stringify([kind, quem, lista, fs.map((f) => f && createHash("sha1").update(f).digest("hex"))]);
    return rankings(chave, () => rankingArt(lista, RANK_LABEL[kind], un, quem, fs));
  };
  return comArte("ranking", `Ranking de ${RANK_LABEL[kind]}: ${lista.map((p, i) => `${i + 1}º ${p.name} (${un(p)})`).join(", ")}`, desenhar, (art) => ranking(repo, kind, viewer, art));
}
