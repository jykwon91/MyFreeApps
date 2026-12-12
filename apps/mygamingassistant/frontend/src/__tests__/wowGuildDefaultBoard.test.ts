/** The Arena opens on the first board that ranks anyone, never an empty one. */
import { describe, expect, it } from "vitest";
import { LEADERBOARDS } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { defaultBoard, resolveBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

function member(slug: string, overrides: Partial<GuildMember> = {}): GuildMember {
  return {
    slug, name: slug, surname: "X", class_name: "Mage", level: 60, item_level: null, honorable_kills: null,
    killing_blows: null, deaths_from_players: null, total_kills: null, total_deaths: null, dungeons_done: null,
    dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null, baseline: null, professions: [], talents: null, rank: 1, refreshed_at: "2026-11-12T00:00:00Z",
    blizzard_updated_at: null, ...overrides,
  };
}

describe("default Arena board", () => {
  it("skips item level when nobody has one and opens on fewest deaths", () => {
    const members = [member("a", { total_deaths: 5 }), member("b", { total_deaths: 9 })];
    expect(defaultBoard(members).id).toBe("fewest-deaths");
  });

  it("opens on item level when members have one", () => {
    expect(defaultBoard([member("a", { item_level: 40 })]).id).toBe("item-level");
  });

  it("falls back to the first board when no board ranks anyone", () => {
    expect(defaultBoard([member("a")])).toBe(LEADERBOARDS[0]);
    expect(defaultBoard([])).toBe(LEADERBOARDS[0]);
  });

  it("keeps a board the URL names, even an empty one, and defaults an unknown id", () => {
    const members = [member("a", { total_deaths: 5 })];
    expect(resolveBoard("item-level", members).id).toBe("item-level");
    expect(resolveBoard("nope", members).id).toBe("fewest-deaths");
    expect(resolveBoard(null, members).id).toBe("fewest-deaths");
  });
});
