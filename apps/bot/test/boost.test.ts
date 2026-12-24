import { aplicarLancamentos, openDb } from "@ego/db";
import { Collection, MessageType, SnowflakeUtil } from "discord.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../src/fixa", () => ({ ensureMessage: async () => {} }));
const { setupBoost } = await import("../src/boost");

const T0 = Date.UTC(2026, 11, 20, 12);
const MIN = 60_000;

function mundo() {
  const db = openDb(":memory:");
  const membros = new Map<string, { id: string; premiumSinceTimestamp: number | null }>();
  const msgs: { id: string; type: MessageType; author: { id: string }; content: string; createdTimestamp: number }[] = [];
  const log: string[] = [];
  const dms: [string, string][] = [];
  const g = {
    id: "g",
    premiumSubscriptionCount: 0,
    members: { list: async () => new Collection(membros) },
    systemChannelFlags: { has: () => false },
    systemChannel: {
      messages: {
        fetch: async ({ after, limit }: { after: string; limit: number }) =>
          new Collection(msgs.filter((m) => BigInt(m.id) > BigInt(after)).slice(0, limit).reverse().map((m) => [m.id, m] as const)),
      },
    },
  };
  const canal = { guildId: "g", isDMBased: () => false, isSendable: () => true, send: async (m: unknown) => void log.push(JSON.stringify(m)) };
  const client = { channels: { fetch: async () => canal }, guilds: { fetch: async () => g }, users: { fetch: async (id: string) => ({ send: async (m: unknown) => void dms.push([id, JSON.stringify(m)]) }) } };
  const boost = setupBoost(db, client as never);
  return {
    db, g, membros, log, dms, boost,
    boosta(id: string, n = 1, juntos = false) {
      if (!membros.get(id)?.premiumSinceTimestamp) membros.set(id, { id, premiumSinceTimestamp: Date.now() });
      for (let i = 0; i < (juntos ? 1 : n); i++) msgs.push({ id: SnowflakeUtil.generate({ timestamp: Date.now() }).toString(), type: MessageType.GuildBoost, author: { id }, content: juntos ? String(n) : "", createdTimestamp: Date.now() });
      g.premiumSubscriptionCount += n;
    },
    n: (id: string) => db.boost.view(id).boosts,
  };
}

beforeEach(() => void vi.useFakeTimers({ now: T0 }));
afterEach(() => void vi.useRealTimers());

it("conta pelo histórico, inclusive o que veio com o bot desligado, e nunca duas vezes", async () => {
  const m = mundo();
  m.boosta("a", 2);
  m.db.boost.atLeast("a", 1); // a versão antiga tinha contado só 1
  await vi.advanceTimersByTimeAsync(5 * MIN);
  await m.boost.start();
  expect(m.n("a")).toBe(2);
  expect(m.db.shards("a").balance).toBe(500);
  m.boosta("a");
  m.boosta("b");
  await vi.advanceTimersByTimeAsync(30 * MIN);
  expect([m.n("a"), m.n("b")]).toEqual([3, 1]);
  expect(m.db.shards("a").balance).toBe(750);
});

it("dois boosts de uma vez chegam numa mensagem só, com a quantidade no texto", async () => {
  const m = mundo();
  m.boosta("a", 2, true);
  await vi.advanceTimersByTimeAsync(5 * MIN);
  await m.boost.start();
  m.boosta("b", 2, true);
  await vi.advanceTimersByTimeAsync(30 * MIN);
  expect([m.n("a"), m.n("b")]).toEqual([2, 2]);
  expect([m.db.shards("a").balance, m.db.shards("b").balance]).toEqual([500, 500]);
});

it("percebe quem tirou tudo, quem saiu do servidor e quem tirou só um", async () => {
  const m = mundo();
  m.boosta("a", 2);
  m.boosta("b");
  m.boosta("c");
  await vi.advanceTimersByTimeAsync(5 * MIN);
  await m.boost.start();
  m.membros.get("b")!.premiumSinceTimestamp = null;
  m.membros.delete("c");
  m.g.premiumSubscriptionCount = 1;
  await vi.advanceTimersByTimeAsync(30 * MIN);
  expect([m.n("a"), m.n("b"), m.n("c")]).toEqual([1, 0, 0]);
  expect(m.log.some((x) => x.includes("<@b> tirou o boost"))).toBe(true);
  expect(m.log.some((x) => x.includes("<@c> saiu do servidor"))).toBe(true);
  expect(m.log.some((x) => x.includes("<@a> tirou parte"))).toBe(true);
  // voltou a impulsionar: conta de novo, sem pagar outra vez
  const antes = m.db.shards("b").balance;
  m.boosta("b");
  await vi.advanceTimersByTimeAsync(20 * MIN);
  expect(m.n("b")).toBe(1);
  expect(m.db.shards("b").balance).toBe(antes);
});

it("sem saber de quem é a diferença, avisa a staff uma vez e não mexe em ninguém", async () => {
  const m = mundo();
  m.boosta("a", 2);
  m.boosta("b", 2);
  await vi.advanceTimersByTimeAsync(5 * MIN);
  await m.boost.start();
  m.g.premiumSubscriptionCount = 3;
  await vi.advanceTimersByTimeAsync(60 * MIN);
  expect([m.n("a"), m.n("b")]).toEqual([2, 2]);
  expect(m.log.filter((x) => x.includes("contagem do bot")).length).toBe(1);
});

it("transferência de recompensa: só quem recebeu ganha a DM, uma vez, e a staff vê no log", async () => {
  const m = mundo();
  m.db.boost.add("1558336268587372608", 2);
  aplicarLancamentos(m.db);
  await m.boost.start();
  await m.boost.start();
  const avisos = m.dms.filter(([, t]) => t.includes("recompensas de boost"));
  expect(avisos.map(([id]) => id)).toEqual(["1520315448791662644"]);
  expect(avisos[0][1]).toContain("500");
  expect(m.log.filter((l) => l.includes("passadas para"))).toHaveLength(1);
});

it("/admin boost-passar: liga as contas, avisa quem recebe e os próximos boosts caem na principal", async () => {
  const m = mundo();
  m.boosta("alt", 2);
  await vi.advanceTimersByTimeAsync(5 * MIN);
  await m.boost.start();
  const respostas: string[] = [];
  const usar = (desfazer = false) =>
    m.boost.onAdminLink(
      { options: { getUser: (n: string) => ({ id: n === "de" ? "alt" : "main", bot: false }), getBoolean: () => desfazer }, reply: async (r: unknown) => void respostas.push(JSON.stringify(r)) } as never,
      () => {},
    );
  await usar();
  expect(respostas[0]).toContain("Passou agora");
  expect([m.db.shards("alt").balance, m.db.shards("main").balance]).toEqual([0, 500]);
  expect(m.dms.at(-1)![0]).toBe("main");
  m.boosta("alt");
  await vi.advanceTimersByTimeAsync(30 * MIN);
  expect(m.db.shards("main").balance).toBe(750);
  expect(m.dms.at(-1)![0]).toBe("main");
  expect(m.log.at(-1)).toContain("→ <@main>");
  await usar(true);
  expect(m.db.boost.linkedTo("alt")).toBeNull();
});
