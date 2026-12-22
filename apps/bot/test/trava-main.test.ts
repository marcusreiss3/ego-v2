import { describe, expect, it } from "vitest";
// @ts-expect-error script sem tipos
import { confirmado, publica } from "../../../.claude/hooks/trava-main.mjs";
// @ts-expect-error script sem tipos
import { jogosAbertos } from "../../../scripts/jogos-oficiais.mjs";

const T0 = Date.parse("2026-12-22T18:00:00Z");
const msg = (min: number, content: string, description?: string) => ({
  author: { id: "1554843097672974396" },
  timestamp: new Date(T0 + min * 60_000).toISOString(),
  components: [{ type: 17, components: [{ type: 10, content }, ...(description ? [{ type: 12, items: [{ description }] }] : [])] }],
});
const jogo = (a: string, b: string) => `<:bola:1> **<t:1797962400:t>** — <:escola_x:1> **${a}** <:confronto_vs:15> <:escola_y:2> **${b}** · \`Grupo A\``;
const chamada = msg(0, `## 1ª RODADA DE CONFRONTOS — JOGOS REGIONAIS\n${jogo("Hakuho", "Ichigan")}\n${jogo("Aomori", "Matsukaze")}`);

describe("trava da main", () => {
  it("rodada chamada fica aberta até sair o resultado de cada jogo", () => {
    const agora = T0 + 2 * 3_600_000;
    expect(jogosAbertos([chamada], agora)).toEqual(["Hakuho × Ichigan", "Aomori × Matsukaze"]);
    const r1 = msg(60, "Vitória da **Hakuho**", "Hakuho 1 × 0 Ichigan");
    expect(jogosAbertos([r1, chamada], agora)).toEqual(["Aomori × Matsukaze"]);
    expect(jogosAbertos([msg(90, "Empate", "Aomori 1 × 1 Matsukaze"), r1, chamada], agora)).toEqual([]);
    // resultado de antes da chamada não vale (as escolas podem se reencontrar)
    expect(jogosAbertos([msg(-60, "Empate", "Aomori 1 × 1 Matsukaze"), r1, chamada], agora)).toEqual(["Aomori × Matsukaze"]);
  });

  it("Blue Lock: aberto até uma hora depois do limite", () => {
    const m = msg(0, `## Rivais: salas abertas\nSala 1 · até <t:${T0 / 1000 + 7200}:t>`);
    expect(jogosAbertos([m], T0 + 2.5 * 3_600_000)).toHaveLength(1);
    expect(jogosAbertos([m], T0 + 3.5 * 3_600_000)).toEqual([]);
  });

  it("exceção: só com os jogos abertos citados e o Discord conferido", () => {
    const r = { estado: "aberto", jogos: "A × B, C × D" };
    const c = (v: string) => `cd x && EGO_NINGUEM_EM_CAMPO="${v}" git push origin HEAD:main`;
    expect(publica(c("A × B, C × D"), "x")).toBe(true);
    expect(confirmado(c("A × B, C × D"), r)).toBe(true);
    expect(confirmado(c("A × B"), r)).toBe(false);
    expect(confirmado("git push origin HEAD:main", r)).toBe(false);
    expect(confirmado(c("A × B, C × D"), { estado: "erro" })).toBe(false);
  });

  it("reconhece o que publica na main ou reinicia o servidor", () => {
    for (const c of ["git push origin HEAD:main", "git push origin main 2>&1 | tail -2", "cd x && git push -q origin +HEAD:refs/heads/main", "git -C /x push --all", "gh api -X PUT repos/a/b/pulls/6/merge", "gh api -X POST repos/a/b/actions/runs/51/rerun", "corepack pnpm square", "node scripts/square.mjs --reiniciar"]) expect(publica(c, "claude/x"), c).toBe(true);
    for (const c of ["git push -u origin claude/main-menu", "git push", "git fetch origin main", "git merge origin/main", "git log origin/main", "gh api repos/a/b/pulls/6", "corepack pnpm square -- --log", "node scripts/jogos-oficiais.mjs"]) expect(publica(c, "claude/x"), c).toBe(false);
    expect(publica("git push", "main")).toBe(true);
    expect(publica("git push origin HEAD", "main")).toBe(true);
    expect(publica("git push origin claude/x", "main")).toBe(false);
  });
});
