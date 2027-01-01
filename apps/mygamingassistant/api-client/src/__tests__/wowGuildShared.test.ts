import { describe, expect, it } from "vitest";
import { GUILD_BANNER_COPY, GUILD_BANNER_FALLBACK, GUILD_BANNER_STYLES } from "../wow/data/guild/guildBannerConfig";
import { GUILD_LEVEL_BANDS } from "../wow/data/guild/guildConfig";
import { GUILD_LEVEL_CHOICES, GUILD_NOTICE_COPY, GUILD_ROSTER_COPY } from "../wow/data/guild/guildRosterCopy";
import { LEADERBOARD_COPY } from "../wow/data/guild/leaderboardConfig";
import { missingNote, noBaselineNote, noGainNote, placeLabel } from "../wow/lib/guild/leaderboardNotes";
import { GUILD_TITLE_TIER_STYLES } from "../wow/data/guild/titleTiers";
import { guildBannerChips } from "../wow/lib/guild/guildBannerChips";
import { memberDetailLine } from "../wow/lib/guild/guildMemberDetails";
import { CHARACTER_COPY } from "../wow/data/character/characterCopy";
import { guildRosterStatus, unlistedMemberDetails } from "../wow/lib/guild/guildRosterStatus";
import { guildTitleLabel } from "../wow/lib/guild/guildTitleLabel";
import type { GuildMember } from "../wow/types/guild/guildMember";
import type { GuildResponse } from "../wow/types/guild/guildResponse";
import type { GuildTitle } from "../wow/types/guild/guildTitle";

function member(patch: Partial<GuildMember>): GuildMember {
  return {
    slug: "test-character-1", name: "Test", surname: "Character 1", class_name: "Warlock", level: 60, item_level: 66, honorable_kills: null, killing_blows: null,
    deaths_from_players: null, total_kills: null, total_deaths: null, dungeons_done: null, dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null,
    exalted_reputations: null, baseline: null, professions: [], talents: null, rank: 2, refreshed_at: "2026-12-01T00:00:00Z", blizzard_updated_at: null, ...patch,
  };
}

describe("a member's detail line", () => {
  it("joins level, class, item level and rank", () => {
    expect(memberDetailLine(member({}))).toBe("Level 60 · Warlock · item level 66 · Rank 2");
    expect(memberDetailLine(member({ rank: 0 }))).toBe("Level 60 · Warlock · item level 66 · Guild master");
  });

  it("leaves out whatever Blizzard didn't send, and an item level of 0, which is missing too", () => {
    expect(memberDetailLine(member({ level: null, item_level: null, rank: null }))).toBe("Warlock");
    expect(memberDetailLine(member({ item_level: 0, class_name: null }))).toBe("Level 60 · Rank 2");
    expect(memberDetailLine(member({ level: null, item_level: null, class_name: null, rank: null }))).toBe("");
  });
});

describe("the banner's brag chips", () => {
  it("add the totals up in words, with thousands separators", () => {
    expect(guildBannerChips({ honorableKills: 12345, dungeonsCompleted: 7, atCap: 2, members: 5 })).toEqual([
      { id: "hks", text: "12,345 honorable kills" },
      { id: "dungeons", text: "7 dungeons completed" },
      { id: "cap", text: "2 of 5 at level 60" },
    ]);
  });
});

describe("the colours a screen without Tailwind reads", () => {
  it.each([...Object.entries(GUILD_BANNER_STYLES), ["fallback", GUILD_BANNER_FALLBACK] as const])("the %s banner's flat colour is its gradient's middle one", (_faction, style) => {
    const via = /via-\[(#[0-9a-f]{6})\]/i.exec(style.gradient)?.[1];
    // The fallback names a Tailwind slate, whose value is written out here.
    expect(style.color.toLowerCase()).toBe((via ?? "#334155").toLowerCase());
  });

  it.each(Object.entries(GUILD_TITLE_TIER_STYLES))("the %s medallion's rim and fill are the ones its classes draw", (_tier, style) => {
    expect(style.medallion).toContain(`border-[${style.accent}]`);
    expect(style.medallion).toMatch(new RegExp(`to-\\[${style.fill}\\]`));
  });
});

describe("the words both apps share", () => {
  it("count, sort and say what the roster shows", () => {
    expect(GUILD_ROSTER_COPY.showing(3, 31)).toBe("Showing 3 of 31 members");
    expect(GUILD_ROSTER_COPY.classOption("Mage", 4)).toBe("Mage (4)");
    expect(GUILD_ROSTER_COPY.reverseLabel(true)).toBe("Sorted highest first; reverse");
    expect(GUILD_ROSTER_COPY.reverseLabel(false)).toBe("Sorted lowest first; reverse");
    expect(GUILD_ROSTER_COPY.dataAge("3 days ago")).toBe("Blizzard data from 3 days ago · updates when they log out");
    expect(GUILD_ROSTER_COPY.updatedAgo("2 days ago")).toBe("updated 2 days ago");
  });

  it("names every level band, the first as any level", () => {
    expect(GUILD_LEVEL_CHOICES.map((choice) => choice.value)).toEqual([...GUILD_LEVEL_BANDS]);
    expect(GUILD_LEVEL_CHOICES.map((choice) => choice.label)).toEqual(["Any level", "60+", "50+", "40+", "30+", "20+", "10+"]);
  });

  it("says when the last roster update failed, with or without the one before it", () => {
    expect(GUILD_NOTICE_COPY.refreshFailed("2 hours ago")).toBe("Blizzard didn't answer the last roster update, so this list is from 2 hours ago. We'll try again soon.");
    expect(GUILD_NOTICE_COPY.refreshFailed(null)).toBe("Blizzard didn't answer the last roster update. We'll try again soon.");
  });

  it("says how many members of the roster are shown", () => {
    expect(GUILD_BANNER_COPY.shown(3, 4)).toBe("3 of 4 members shown");
  });
});

describe("a title's spoken label", () => {
  const title = { boardId: "hks", title: "Bloodletter", flavor: "x", earnedFor: "most honorable kills", icon: "Swords", tier: "legendary", weekly: false, milestone: false } as GuildTitle;

  it("names the title and what it is for", () => {
    expect(guildTitleLabel(title)).toBe("Guild title: Bloodletter (most honorable kills)");
  });

  it("says This week and First, in that order, where the badge shows them", () => {
    expect(guildTitleLabel({ ...title, weekly: true })).toBe("Guild title: This week Bloodletter (most honorable kills)");
    expect(guildTitleLabel({ ...title, milestone: true })).toBe("Guild title: First Bloodletter (most honorable kills)");
    expect(guildTitleLabel({ ...title, weekly: true, milestone: true })).toBe("Guild title: This week First Bloodletter (most honorable kills)");
  });
});

describe("the roster's completeness and age", () => {
  const guild = (patch: Partial<GuildResponse>) => ({ roster_size: 5, members: [member({}), member({ slug: "test-character-2" })], roster_updated_at: null, unlisted_members: [], ...patch }) as unknown as GuildResponse;

  it("counts who is on the roster but not the page, never below zero, and none when the size is unknown", () => {
    expect(guildRosterStatus(guild({})).missing).toBe(3);
    expect(guildRosterStatus(guild({ roster_size: 1 })).missing).toBe(0);
    expect(guildRosterStatus(guild({ roster_size: null })).missing).toBe(0);
  });

  it("is stale only after the fresh window, and never before the first fetch", () => {
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    expect(guildRosterStatus(guild({ roster_updated_at: hoursAgo(1) })).isStale).toBe(false);
    expect(guildRosterStatus(guild({ roster_updated_at: hoursAgo(5) })).isStale).toBe(true);
    expect(guildRosterStatus(guild({})).isStale).toBe(false);
  });

  it("reads an older API's missing list as none", () => {
    expect(guildRosterStatus({ ...guild({}), unlisted_members: undefined } as unknown as GuildResponse).unlisted).toEqual([]);
  });

  it("joins an unlisted member's level, rank and reason, or says nothing known", () => {
    expect(unlistedMemberDetails({ name: "Test Alt", level: 12, rank: 4, reason: "no_profile" })).toBe("Level 12 · Rank 4 · We have no profile for them yet");
    expect(unlistedMemberDetails({ name: null, level: null, rank: null, reason: "unreadable" })).toMatch(/\S/);
  });
});

describe("the guild badge's spoken label", () => {
  it("names the guild and where the badge goes", () => {
    expect(CHARACTER_COPY.guildLink("Test Guild")).toBe("Guild Test Guild: see its members");
  });
});

describe("the leaderboards' notes and spoken places, which both apps print", () => {
  it("counts the members left off a board, with the right noun", () => {
    expect(noGainNote(1)).toBe("1 member had no gain, so they're not ranked.");
    expect(noGainNote(1204)).toBe("1,204 members had no gain, so they're not ranked.");
    expect(noBaselineNote(1)).toBe("1 member needs a second lookup on another day to show a gain.");
    expect(noBaselineNote(3)).toBe("3 members need a second lookup on another day to show a gain.");
    expect(missingNote(1)).toBe("1 member has no number for this yet, so they're not ranked.");
    expect(missingNote(2)).toBe("2 members have no number for this yet, so they're not ranked.");
  });

  it("says a place aloud, tied or not", () => {
    expect(placeLabel(1, false)).toBe("1st place");
    expect(placeLabel(2, true)).toBe("2nd place (tied)");
    expect(placeLabel(11, false)).toBe("11th place");
    expect(placeLabel(23, true)).toBe("23rd place (tied)");
  });

  it("words the board list's own labels", () => {
    expect(LEADERBOARD_COPY.list.boardLabel("Honorable kills")).toBe("Honorable kills leaderboard");
    expect(LEADERBOARD_COPY.list.standingLabel("Ironforge")).toBe("Ironforge standing leaderboard");
    expect(LEADERBOARD_COPY.list.showTop).toBe("Show top 10");
    expect(LEADERBOARD_COPY.list.showAll(31)).toBe("Show all 31");
  });
});
