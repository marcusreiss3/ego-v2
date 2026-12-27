import { afterEach, expect, it, vi } from "vitest";
import { pedirToken } from "../../activity/client/entrar";

const resposta = (status: number, corpo: unknown) => new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), { status });
const square = () => resposta(503, { status: "error", code: "APP_ERROR" });
afterEach(() => vi.unstubAllGlobals());

function preparar(...respostas: (() => Response)[]) {
  const codigos: string[] = [];
  let n = 0;
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    codigos.push(JSON.parse(String(init.body)).code);
    return (respostas[codigos.length - 1] ?? respostas.at(-1)!)();
  });
  const aoEsperar = vi.fn();
  return { codigos, aoEsperar, entrar: () => pedirToken({ autorizar: async () => `c${++n}`, aoEsperar, dormir: async () => {} }) };
}

it("servidor fora do ar: tenta de novo, com código novo, até entrar", async () => {
  const t = preparar(square, () => { throw new TypeError("Failed to fetch"); }, () => resposta(502, "<html>"), () => resposta(200, { access_token: "ok" }));
  expect(await t.entrar()).toBe("ok");
  expect(t.codigos).toEqual(["c1", "c2", "c3", "c4"]);
  expect(t.aoEsperar).toHaveBeenCalledTimes(3);
});

it("recusa do nosso servidor aparece na hora", async () => {
  const t = preparar(() => resposta(400, { error: "code ausente" }));
  await expect(t.entrar()).rejects.toThrow("code ausente");
  expect(t.codigos).toHaveLength(1);
});

it("servidor que não volta: desiste com uma mensagem clara", async () => {
  const t = preparar(square);
  await expect(t.entrar()).rejects.toThrow("o servidor não respondeu");
  expect(t.codigos).toHaveLength(7);
});
