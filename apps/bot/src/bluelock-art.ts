// Imagens do Blue Lock geradas na hora (molde de src/art/kit.ts): pôster do anúncio, times do bloco, Ranking do Ego e convocação.
// As capas de cada dia usam a arte `bl-<fase>` se ela existir em assets/art; sem ela, a faixa do molde com o ícone da fase.

import { LINEUP_TAG, blTeam, blTeamIcon, isBotRef, type BlRole } from "@ego/content";
import type { BlEdition, BlPlayer, BlRank } from "@ego/db";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { COR, Tela, hex } from "./art/kit";
import { faixaArt, type Faixa } from "./art/telas";
import { capa, rodapePoster } from "./event-art";

const LARG = 1000;
const MARG = 36;
export const temArte = (nome: string) => existsSync(fileURLToPath(new URL(`../assets/art/${nome}.webp`, import.meta.url)));
export const corTime = (id: string) => hex(blTeam(id).color);

/** Pôster do anúncio. */
export async function posterBlueLockArt(o: { faixa: string; quando: string; inscritos: number }): Promise<Buffer[]> {
  const t = new Tela(LARG, 772, COR.neon).cortar(612);
  capa(t, "banner-bluelock");
  t.txt(`ETAPA 2 · ${o.faixa.toUpperCase()}`, LARG / 2, 418, 27, { a: "c", fonte: "rotulo", esp: 7, cor: COR.neon });
  t.metal("Blue Lock", LARG / 2, 514, 166, { a: "c", tilt: 0.12, max: LARG - 100, tom: "gelo" });
  rodapePoster(t, 640, [{ icone: "calendario-evento", rotulo: "Início", valor: o.quando }, { icone: "area-trancada", rotulo: "Quem entra", valor: "Regionais ou nível 10" }, { icone: "check-in", rotulo: "Inscritos", valor: String(o.inscritos) }], COR.neon);
  return t.render();
}

/** Capa do dia: ilustração própria, quando existe, ou a faixa do molde. */
export async function capaDoDia(arte: string, f: Faixa, tom: "gelo" | "ouro" | "prata" = "gelo"): Promise<Buffer[]> {
  if (!temArte(arte)) return faixaArt(f);
  const cor = f.cor ?? COR.neon;
  const t = new Tela(LARG, 612, cor);
  capa(t, arte);
  t.txt([f.rotulo, f.resumo].filter(Boolean).join(" · ").toUpperCase(), LARG / 2, 428, 27, { a: "c", fonte: "rotulo", esp: 6, cor });
  t.metal(f.titulo, LARG / 2, 516, 116, { a: "c", tilt: 0.1, max: LARG - 90, min: 60, tom });
  return t.render();
}

/** Os cinco times de um bloco: um cartão por time, com quem joga em cada função. */
export async function timesArt(ed: BlEdition, bloco: number, nome: (ref: string) => string): Promise<Buffer[]> {
  const ids = ed.data.groups![bloco - 1];
  const varios = ed.data.groups!.length > 1;
  const t = new Tela(LARG, 1010, COR.neon).cortar(481).cenario("bg-ranking", { escuro: 0.6 }).cabecalho("trofeu-bluelock", varios ? `1ª Seleção · bloco ${bloco}` : "1ª Seleção", "Times V a Z");
  ids.forEach((id, i) => {
    const y = 156 + i * 166, cor = corTime(id), team = ed.data.teams![id];
    t.painel(MARG, y, LARG - MARG * 2, 152, { cor, corte: 20, faixa: cor, op: 0.9 });
    t.icone(blTeamIcon(id), MARG + 80, y + 76, 142);
    [...team.line.map((m) => [m.role, m.ref] as [BlRole, string]), ["G", team.keeper] as [BlRole, string]].forEach(([r, ref], k) => {
      const x = MARG + 170 + (k % 3) * 254, yy = y + 46 + Math.floor(k / 3) * 60, bot = isBotRef(ref);
      t.txt(LINEUP_TAG[r], x, yy, 23, { fonte: "rotulo", cor: bot ? COR.apagado : cor }).txt(nome(ref).replace(/ \(BOT\)$/, "").split(" - ")[0], x + 52, yy, 27, { max: 186, min: 17, cor: bot ? COR.apagado : COR.texto });
    });
  });
  return t.render();
}

/** Ranking do Ego: um número por pessoa, com a linha de corte. */
export async function rankingBlArt(lista: BlRank[], o: { rotulo: string; quem?: string; fora: (p: BlPlayer) => boolean }): Promise<Buffer[]> {
  const top = lista.slice(0, 20);
  const linhas = Math.ceil(top.length / 2);
  const H = 176 + Math.max(1, linhas) * 78 + 24;
  const t = new Tela(LARG, H, COR.neon).cortar(...(H > 612 ? [160 + 5 * 78 - 5] : [])).cenario("bg-ranking", { escuro: 0.55 }).cabecalho("ranking", o.rotulo, "Ranking do Ego");
  const w = (LARG - MARG * 2 - 16) / 2;
  top.forEach((r, i) => {
    const x = MARG + Math.floor(i / linhas) * (w + 16), y = 160 + (i % linhas) * 78, fora = o.fora(r.player), eu = r.player.discordId === o.quem;
    const cor = fora ? COR.fio : r.rank <= 3 ? [COR.ouro, COR.prata, COR.bronze][r.rank - 1] : COR.neon;
    t.painel(x, y, w, 68, { corte: 14, cor: eu ? COR.neon : cor, faixa: fora ? undefined : cor, fundo: eu ? COR.royal : COR.painel });
    t.txt(r.rank, x + 48, y + 34, 38, { a: "c", fonte: "titulo", cor: fora ? COR.apagado : cor, max: 60 });
    t.txt(r.player.name, x + 88, y + 34, 28, { max: w - 230, min: 17, cor: fora ? COR.apagado : COR.texto });
    t.txt(LINEUP_TAG[r.player.role], x + w - 104, y + 34, 22, { a: "d", fonte: "rotulo", cor: COR.suave });
    t.txt(r.games ? Math.round(r.nota) : "—", x + w - 20, y + 34, 34, { a: "d", fonte: "titulo", cor: fora ? COR.apagado : COR.texto });
  });
  if (!top.length) t.txt("Ninguém inscrito ainda.", LARG / 2, 210, 30, { a: "c", cor: COR.suave });
  return t.render();
}

/** Convocados para a final: quem começa e quem entra no 2º tempo. */
export async function convocacaoArt(ed: BlEdition, nome: (ref: string) => string): Promise<Buffer[]> {
  const s = ed.data.squad!;
  const t = new Tela(LARG, 612, COR.neon).cenario("bg-vestiario", { escuro: 0.5 }).cabecalho("trofeu-bluelock", "Blue Lock × Sub-20 do Japão", "Os 12 convocados");
  const w = (LARG - MARG * 2 - 20) / 2;
  ([["1º TEMPO", s.first], ["2º TEMPO", s.second]] as const).forEach(([rot, time], k) => {
    const x = MARG + k * (w + 20), cor = k ? COR.neon : COR.ouro;
    t.txt(rot, x + 6, 172, 32, { fonte: "titulo", tilt: 0.12, cor });
    ["1", "2", "3", "4", "5", "G"].forEach((slot, i) => {
      const y = 198 + i * 66, ref = time[slot], bot = isBotRef(ref);
      t.painel(x, y, w, 58, { corte: 12, cor: bot ? COR.fio : cor, faixa: bot ? undefined : cor });
      t.txt(LINEUP_TAG[slot as BlRole], x + 52, y + 29, 25, { a: "c", fonte: "rotulo", cor }).txt(nome(ref).replace(/ \(BOT\)$/, "").split(" - ")[0], x + 100, y + 29, 29, { max: w - 124, min: 18, cor: bot ? COR.apagado : COR.texto });
    });
  });
  return t.render();
}
