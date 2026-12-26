import { openDb } from "@ego/db";
import { Collection } from "discord.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../src/fixa", () => ({ ensureMessage: async () => {} }));
const { setupTag } = await import("../src/tag");

const DAY = 86_400_000;

function mundo() {
  const db = openDb(":memory:");
  const membros = new Map<string, { id: string; user: { id: string; bot: boolean; primaryGuild: unknown } }>();
  const dms: string[] = [];
  const g = { id: "g", features: ["GUILD_TAGS"], falha: false, members: { list: async () => { if (g.falha) throw new Error("fora do ar"); return new Collection(membros); } } };
  const client = {
    channels: { fetch: async () => ({ guildId: "g", isDMBased: () => false }) },
    guilds: { fetch: async () => g },
    users: { fetch: async (id: string) => ({ ...membros.get(id)!.user, send: async () => void dms.push(id) }) },
  };
  const por = (id: string, servidor: string | null, ligada: boolean | null = true) =>
    void membros.set(id, { id, user: { id, bot: false, primaryGuild: servidor && { identityGuildId: servidor, identityEnabled: ligada } } });
  return { db, g, dms, por, tag: setupTag(db, client as never) };
}

beforeEach(() => void vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 12) }));
afterEach(() => void vi.useRealTimers());

it("conta só quem está com a tag deste servidor ligada, e avisa por DM uma vez", async () => {
  const m = mundo();
  m.por("a", "g");
  m.por("outra", "x");
  m.por("desligada", "g", false);
  m.por("nenhuma", null);
  await m.tag.start();
  await vi.advanceTimersByTimeAsync(2 * DAY + 3_600_000);
  expect(m.dms).toEqual(["a"]);
  expect(["outra", "desligada", "nenhuma"].map((id) => m.db.tag.view(id).on)).toEqual([false, false, false]);
});

it("Discord fora do ar ou servidor sem a tag não quebram a sequência de ninguém", async () => {
  const m = mundo();
  m.por("a", "g");
  await m.tag.start();
  await vi.advanceTimersByTimeAsync(DAY);
  m.g.falha = true;
  await vi.advanceTimersByTimeAsync(2 * DAY);
  m.g.falha = false;
  m.g.features = [];
  m.por("a", null, null);
  await vi.advanceTimersByTimeAsync(2 * DAY);
  m.g.features = ["GUILD_TAGS"];
  m.por("a", "g");
  await vi.advanceTimersByTimeAsync(3_600_000);
  expect(m.db.tag.view("a")).toMatchObject({ on: true, days: 5 });
});

it("/tag começa a contar na hora", async () => {
  const m = mundo();
  m.por("a", null);
  await m.tag.start();
  m.por("a", "g");
  const respostas: unknown[] = [];
  await m.tag.onCommand({ user: { id: "a" }, reply: async (r: unknown) => void respostas.push(r) } as never);
  expect(m.db.tag.view("a").on).toBe(true);
  expect(respostas).toHaveLength(1);
});
