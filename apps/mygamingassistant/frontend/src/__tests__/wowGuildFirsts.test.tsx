/**
 * The Firsts showcase: milestones everyone reaches in the end are won once, permanently, by whoever got there first.
 * The Race to 60 sits in the same showcase, with no date (none was recorded).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildFirsts from "@/games/wow-forever/components/guild/GuildFirsts";
import GuildFirstsSkeleton from "@/games/wow-forever/components/guild/GuildFirstsSkeleton";
import { FINISHED_RACES } from "@mygamingassistant/api-client/wow/data/guild/finishedRaces";
import { GUILD_FIRSTS_SKELETON_CARDS, GUILD_FIRSTS_SKELETON_CHIPS } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { GUILD_FIRST_NEW_DAYS, GUILD_MILESTONES } from "@mygamingassistant/api-client/wow/data/guild/guildMilestones";
import { LEADERBOARDS } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { anyNewFirst, guildFirsts, isNewFirst } from "@mygamingassistant/api-client/wow/lib/guild/guildFirsts";
import { heldMilestones } from "@mygamingassistant/api-client/wow/lib/guild/guildMilestoneHolders";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMilestone } from "@mygamingassistant/api-client/wow/types/guild/guildMilestone";

function member(slug: string, name: string): GuildMember {
  return {
    slug, name, surname: "X", class_name: "Mage", level: 60, item_level: null, honorable_kills: null, killing_blows: null,
    deaths_from_players: null, total_kills: null, total_deaths: null, dungeons_done: null, dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null,
    baseline: null, professions: [], talents: null, rank: 1, refreshed_at: "2026-12-10T00:00:00Z", blizzard_updated_at: null,
  };
}

const NOW = new Date("2026-12-11T12:00:00Z");
const MEMBERS = [member("ann-x", "Ann"), member("bob-x", "Bob")];
const CLAIMS: GuildMilestone[] = [{ key: "all-dungeons", slug: "ann-x", first_seen_day: "2026-12-08" }];
/** A claim of a profession milestone, which the site no longer gives (the backend deleted them). */
const RETIRED_CLAIM: GuildMilestone = { key: "max-fishing", slug: "bob-x", first_seen_day: "2026-11-20" };

function renderFirsts(milestones: GuildMilestone[], members: GuildMember[] = MEMBERS) {
  return render(<MemoryRouter><GuildFirsts milestones={milestones} members={members} /></MemoryRouter>);
}

describe("the milestone list", () => {
  it("has one definition per backend key (only the dungeon milestone: professions earn no title), none reusing an in-game title", () => {
    expect(GUILD_MILESTONES.map((d) => d.key)).toEqual(["all-dungeons"]);
    expect(new Set(GUILD_MILESTONES.map((d) => d.title)).size).toBe(GUILD_MILESTONES.length);
  });

  it("no longer has a leaderboard for any of them", () => {
    expect(LEADERBOARDS.some((b) => b.id === "dungeons" || b.id.startsWith("prof-"))).toBe(false);
  });
});

describe("guildFirsts", () => {
  it("lists claimed milestones newest first, then the finished races, and the goals nobody has claimed", () => {
    const { claimed, unclaimed } = guildFirsts(CLAIMS, MEMBERS, FINISHED_RACES, NOW);
    expect(claimed.map((f) => f.id)).toEqual(["all-dungeons", "race-to-60"]);
    expect(claimed[0]).toMatchObject({ title: "Dungeon Delver", day: "2026-12-08", isNew: true, earnedFor: "first to clear every dungeon" });
    expect(claimed[1]).toMatchObject({ title: "Race to 60", day: null, isNew: false });
    expect(unclaimed).toEqual([]);
    expect(guildFirsts([], MEMBERS, FINISHED_RACES, NOW).unclaimed).toEqual(["Every dungeon cleared"]);
  });

  it("keeps a claim whose holder left the guild claimed, so it is never offered again, but shows no card", () => {
    const { claimed, unclaimed } = guildFirsts([{ key: "all-dungeons", slug: "gone-x", first_seen_day: "2026-12-01" }], MEMBERS, [], NOW);
    expect(claimed).toEqual([]);
    expect(unclaimed).not.toContain("Every dungeon cleared");
  });

  it("holds a milestone only for a holder on the roster and a key the site knows", () => {
    const held = heldMilestones([...CLAIMS, RETIRED_CLAIM, { key: "max-unknown", slug: "ann-x", first_seen_day: "2026-12-01" }], MEMBERS);
    expect(held.map((h) => [h.def.key, h.member.slug, h.day])).toEqual([["all-dungeons", "ann-x", "2026-12-08"]]);
  });

  it("calls a first new for a week and no longer, and never one without a day", () => {
    expect(GUILD_FIRST_NEW_DAYS).toBe(7);
    expect(isNewFirst("2026-12-05", NOW)).toBe(true);
    expect(isNewFirst("2026-12-04", NOW)).toBe(false);
    expect(isNewFirst(null, NOW)).toBe(false);
  });
});

describe("anyNewFirst", () => {
  it("is true only while a first with a day is within the New window", () => {
    expect(anyNewFirst(CLAIMS, MEMBERS, FINISHED_RACES, NOW)).toBe(true);
    expect(anyNewFirst([{ ...CLAIMS[0], first_seen_day: "2026-11-20" }], MEMBERS, FINISHED_RACES, NOW)).toBe(false);
    expect(anyNewFirst([], MEMBERS, FINISHED_RACES, NOW)).toBe(false);
  });
});

describe("the Firsts section", () => {
  // "New" is judged against today, so the cards see the same day as NOW.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a big card per first with the title, what it was for, the holder and the day first seen", () => {
    renderFirsts(CLAIMS);
    const section = screen.getByTestId("guild-firsts");
    expect(within(section).getByRole("heading", { name: "Firsts" })).toBeInTheDocument();
    const cards = within(within(section).getByRole("list", { name: "Guild firsts" })).getAllByTestId("guild-first");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Dungeon Delver");
    expect(cards[0]).toHaveTextContent("first to clear every dungeon");
    expect(cards[0]).toHaveTextContent("First seen Dec 8");
    expect(within(cards[0]).getByRole("link")).toHaveTextContent("Ann X");
    expect(within(cards[0]).getByRole("link")).toHaveAttribute("href", "/wow-forever/character/ann-x");
    expect(within(cards[0]).getByText("New")).toBeInTheDocument();
    expect(within(cards[1]).queryByText("New")).toBeNull();
    expect(within(cards[0]).getByRole("heading", { level: 3 })).toHaveTextContent("Dungeon Delver");
    expect(cards[1]).toHaveTextContent("Race to 60");
    expect(screen.getByText(/not in-game titles/)).toBeInTheDocument();
  });

  it("shows the Race to 60 in the same showcase, with no date because none was recorded", () => {
    renderFirsts([]);
    const card = screen.getByTestId("guild-first");
    expect(card).toHaveTextContent("Race to 60");
    expect(card).toHaveTextContent("first to level 60");
    expect(card).not.toHaveTextContent("First seen");
    expect(within(card).queryByText("New")).toBeNull();
  });

  it("lists the unclaimed goals as up for grabs, and drops one once claimed", () => {
    const { unmount } = renderFirsts([]);
    const grabs = screen.getByRole("list", { name: "Not yet claimed" });
    expect(within(grabs).getAllByRole("listitem")).toHaveLength(GUILD_MILESTONES.length);
    expect(within(grabs).getByText("Every dungeon cleared")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Up for grabs" })).toBeInTheDocument();
    unmount();
    renderFirsts(CLAIMS);
    expect(screen.queryByRole("list", { name: "Not yet claimed" })).toBeNull();
  });

  it("ignores a retired profession claim: no card, nothing up for grabs from it", () => {
    renderFirsts([RETIRED_CLAIM]);
    expect(screen.getAllByTestId("guild-first")).toHaveLength(FINISHED_RACES.length);
    expect(screen.queryByText("Lake Lurker")).toBeNull();
  });

  it("stacks a card's parts: the title and label share the header, the holder and render sit on their own row", () => {
    renderFirsts(CLAIMS);
    const card = screen.getAllByTestId("guild-first")[0];
    expect(card.className).toContain("flex-col");
    const header = within(card).getByRole("heading", { level: 3 }).closest("div")?.parentElement;
    expect(header).toHaveTextContent("first to clear every dungeon");
    const holder = within(card).getByRole("link", { name: /Ann/ }).closest("div")?.parentElement;
    expect(holder?.querySelector("img, [data-testid='guild-podium-render-missing']")).not.toBeNull();
    expect(holder).not.toHaveTextContent("Dungeon Delver");
  });

  it("hides the up-for-grabs list when everything is claimed", () => {
    const all = GUILD_MILESTONES.map((d) => ({ key: d.key, slug: "ann-x", first_seen_day: "2026-12-01" }));
    renderFirsts(all);
    expect(screen.queryByRole("heading", { name: "Up for grabs" })).toBeNull();
    expect(screen.getAllByTestId("guild-first")).toHaveLength(GUILD_MILESTONES.length + FINISHED_RACES.length);
  });
});

describe("the Firsts skeleton", () => {
  it("wears the section's frame, with placeholder cards and chips and no text", () => {
    render(<GuildFirstsSkeleton />);
    const skeleton = screen.getByTestId("guild-firsts-skeleton");
    renderFirsts([]);
    expect(skeleton.className).toBe(screen.getByTestId("guild-firsts").className);
    expect(skeleton.querySelectorAll(".animate-pulse")).toHaveLength(2 + GUILD_FIRSTS_SKELETON_CARDS + 1 + GUILD_FIRSTS_SKELETON_CHIPS);
    expect(skeleton.textContent).toBe("");
  });
});
