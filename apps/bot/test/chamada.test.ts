import { describe, expect, it } from "vitest";
import type { EventMatch, EventRow, Repo } from "@ego/db";
import { CARGO_ESCOLA } from "../src/cargos";
import { lastCallScreen, roundCallScreen } from "../src/event-screens";

describe("avisos dos Regionais", () => {
  const ev = { id: 1, cfg: { startHour: 15, windowMin: 300 } } as unknown as EventRow;
  const repo = { events: { windowMs: () => 5 * 3_600_000, entries: () => [{ team: "akudo", discordId: "123456789012345678" }] } } as unknown as Repo;
  const ms = [{ id: 1, eventId: 1, stage: "A", round: 1, home: "akudo", away: "kanau", scheduledAt: Date.now(), status: "agendada" }] as unknown as EventMatch[];

  it.each([["chamada da rodada", roundCallScreen], ["última chamada", lastCallScreen]])("%s marca só as escolas em campo", (_, tela) => {
    const s = tela(repo, ev, ms);
    const json = JSON.stringify(s.parts.map((p) => p.toJSON()));
    expect(s.roles).toEqual([CARGO_ESCOLA.akudo, CARGO_ESCOLA.kanau]);
    expect(json).toContain(`<@&${CARGO_ESCOLA.akudo}>`);
    expect(json).not.toMatch(/<@!?\d/);
  });
});
