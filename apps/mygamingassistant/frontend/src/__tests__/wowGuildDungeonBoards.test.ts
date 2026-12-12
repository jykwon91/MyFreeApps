import { describe, expect, it } from "vitest";
import { findBoard, rankBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { dungeonCompletions } from "@mygamingassistant/api-client/wow/lib/character/characterDungeons";
import type { CharacterDungeons } from "@mygamingassistant/api-client/wow/types/character/characterDungeons";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

function member(slug: string, extra: Partial<GuildMember>): GuildMember {
  return { slug, name: slug, surname: "X", level: 60, ...extra } as GuildMember;
}

const members = [
  member("a", { dungeon_kills: 12, top_boss_kills: 9, top_boss_dungeon: "The Deadmines" }),
  member("b", { dungeon_kills: 20, top_boss_kills: 4, top_boss_dungeon: "Stratholme: Undead" }),
  member("c", { dungeon_kills: 0, top_boss_kills: 0, top_boss_dungeon: null }),
  member("d", { dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null }),
];

describe("the dungeon boards", () => {
  it("rank completed runs", () => {
    const ranked = rankBoard(members, findBoard("dungeons-completed"));
    expect(ranked.map((e) => [e.member.slug, e.value])).toEqual([["b", 20], ["a", 12], ["c", 0]]);
  });

  it("rank the most-farmed boss, naming the dungeon; no kill isn't ranked", () => {
    const ranked = rankBoard(members, findBoard("most-farmed-boss"));
    expect(ranked.map((e) => [e.member.slug, e.value, e.detail])).toEqual([
      ["a", 9, "The Deadmines"],
      ["b", 4, "Stratholme: Undead"],
    ]);
  });

  it("add a character's final-boss kills, skipping what Blizzard doesn't track", () => {
    const dungeons = { runs: 99, dungeons: [{ kills: 10 }, { kills: null }, { kills: 2 }] } as CharacterDungeons;
    expect(dungeonCompletions(dungeons)).toBe(12);
  });
});
