/**
 * Guild titles: who leads each board earns its title (ties share it), with the rules that keep
 * a title meaningful, and how titles show by a member's name and in the titles strip.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildMemberTitles from "@/games/wow-forever/components/guild/GuildMemberTitles";
import GuildTitlesStrip from "@/games/wow-forever/components/guild/GuildTitlesStrip";
import { GUILD_TITLE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import { awardGuildTitles, titleTieLimit } from "@mygamingassistant/api-client/wow/lib/guild/guildTitles";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMilestone } from "@mygamingassistant/api-client/wow/types/guild/guildMilestone";

function member(slug: string, extra: Partial<GuildMember> = {}): GuildMember {
  return {
    slug, name: slug, surname: "X", class_name: "Mage", level: null, item_level: null, honorable_kills: null,
    killing_blows: null, deaths_from_players: null, total_kills: null, total_deaths: null, dungeons_done: null,
    dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null, baseline: null, professions: [], talents: null, rank: 1, refreshed_at: "2026-11-12T00:00:00Z",
    blizzard_updated_at: extra.blizzard_updated_at ?? null, ...extra,
  };
}

function award(members: GuildMember[], milestones: GuildMilestone[] = []) {
  return awardGuildTitles(members, milestones);
}

function claim(key: string, slug: string, first_seen_day = "2026-12-05"): GuildMilestone {
  return { key, slug, first_seen_day };
}

function titleNames(members: GuildMember[], milestones: GuildMilestone[] = []): string[] {
  return award(members, milestones).awarded.map((t) => t.title);
}

describe("awarding titles", () => {
  it("gives a board's leader its title, and tied leaders share it", () => {
    const titles = award([
      member("a", { honorable_kills: 90 }), member("b", { honorable_kills: 90 }), member("c", { honorable_kills: 5 }),
    ]);
    const bloodletter = titles.awarded.find((t) => t.title === "Bloodletter");
    expect(bloodletter?.holders.map((m) => m.slug)).toEqual(["a", "b"]);
    expect(bloodletter?.display).toBe("90");
    expect(titles.bySlug.get("a")?.map((t) => t.title)).toContain("Bloodletter");
    expect(titles.bySlug.get("c")?.map((t) => t.title) ?? []).not.toContain("Bloodletter");
  });

  it("gives nothing for a lead of 0, or a board with fewer than three members on it", () => {
    expect(titleNames([member("a", { honorable_kills: 0 }), member("b", { honorable_kills: 0 }), member("c", { honorable_kills: 0 })]))
      .not.toContain("Bloodletter");
    expect(titleNames([member("a", { honorable_kills: 50 }), member("b", { honorable_kills: 9 }), member("c")]))
      .not.toContain("Bloodletter");
  });

  it("skips a title when too many tie for it (everyone at 60), and says so", () => {
    expect(titleTieLimit(4)).toBe(3);
    expect(titleTieLimit(40)).toBe(10);
    const tied = Array.from({ length: 12 }, (_, i) => member(`m${i}`, { exalted_reputations: 12 }));
    const titles = award(tied);
    expect(titles.awarded.map((t) => t.title)).not.toContain("Silver Tongue");
    expect(titles.skipped).toEqual([{ title: "Silver Tongue", earnedFor: "most exalted reputations" }]);
    // Three tied in a small guild still share it.
    expect(titleNames([member("a", { exalted_reputations: 12 }), member("b", { exalted_reputations: 12 }), member("c", { exalted_reputations: 12 }), member("d", { exalted_reputations: 2 })]))
      .toContain("Silver Tongue");
    // Nobody leads when everyone on the board is tied.
    const allTied = award([member("a", { exalted_reputations: 3 }), member("b", { exalted_reputations: 3 }), member("c", { exalted_reputations: 3 })]);
    expect(allTied.awarded).toEqual([]);
    expect(allTied.skipped.map((s) => s.title)).toEqual(["Silver Tongue"]);
  });

  it("counts the tie limit against the board, so a crowd tied at the top gets nothing", () => {
    const hk = (values: number[]) => values.map((v, i) => member(`m${i}`, { honorable_kills: v }));
    // Eight on the board: the limit is 3.
    expect(titleNames(hk([50, 50, 50, 9, 8, 7, 6, 5]))).toContain("Bloodletter");
    const crowd = award(hk([50, 50, 50, 50, 8, 7, 6, 5]));
    expect(crowd.awarded.map((t) => t.title)).not.toContain("Bloodletter");
    expect(crowd.skipped.map((s) => s.title)).toContain("Bloodletter");
  });

  it("gives no weekly title when nobody gained anything", () => {
    const since = { day: "2026-11-05", level: null, honorable_kills: 40, killing_blows: null, total_kills: null, dungeons_done: null };
    const flat = [0, 1, 2].map((i) => member(`m${i}`, { honorable_kills: 40, baseline: since }));
    const titles = award(flat);
    expect(titles.awarded.filter((t) => t.weekly)).toEqual([]);
    expect(titles.skipped.map((s) => s.title)).not.toContain("Bloodthirsty");
  });

  it("counts no deaths at 60 as Deathless", () => {
    const titles = award([
      member("a", { level: 60, total_deaths: 0 }), member("b", { level: 60, total_deaths: 4 }), member("c", { level: 60, total_deaths: 9 }),
      member("d", { level: 59, total_deaths: 0 }),
    ]);
    expect(titles.awarded.find((t) => t.title === "Deathless")?.holders.map((m) => m.slug)).toEqual(["a"]);
  });

  it("orders a member's titles rarest first, then all-time before this week's", () => {
    const since = { day: "2026-11-05", level: null, honorable_kills: 10, killing_blows: null, total_kills: null, dungeons_done: null };
    const titles = award([
      member("a", { honorable_kills: 90, exalted_reputations: 9, baseline: since }),
      member("b", { honorable_kills: 20, exalted_reputations: 2, baseline: since }),
      member("c", { honorable_kills: 15, exalted_reputations: 1, baseline: since }),
    ]);
    const mine = titles.bySlug.get("a") ?? [];
    // Legendary Bloodletter, epic Silver Tongue, rare Bloodthirsty.
    expect(mine.map((t) => t.title)).toEqual(["Bloodletter", "Silver Tongue", "Bloodthirsty"]);
    expect(mine.map((t) => t.weekly)).toEqual([false, false, true]);
    expect(mine.map((t) => t.tier)).toEqual(["legendary", "epic", "rare"]);
  });
});

describe("milestone titles", () => {
  const roster = [member("a", { honorable_kills: 90 }), member("b", { honorable_kills: 20 }), member("c", { honorable_kills: 15 })];

  it("gives the holder a permanent legendary title, seen on no one else, sorted before board titles", () => {
    const titles = award(roster, [claim("all-dungeons", "a", "2026-12-05")]);
    const delver = titles.awarded.find((t) => t.title === "Dungeon Delver");
    expect(delver).toMatchObject({ tier: "legendary", milestone: true, weekly: false, boardId: "all-dungeons", challenger: null });
    expect(delver?.holders.map((m) => m.slug)).toEqual(["a"]);
    expect(delver?.display).toBe("first seen Dec 5");
    expect(titles.bySlug.get("a")?.map((t) => t.title)).toEqual(["Dungeon Delver", "Bloodletter"]);
    expect(titles.bySlug.get("b")?.map((t) => t.title) ?? []).not.toContain("Dungeon Delver");
    expect(titles.awarded.findIndex((t) => t.milestone)).toBe(0);
  });

  it("is never skipped for a tie and is awarded in a tiny guild with no board titles", () => {
    const titles = award([member("a"), member("b")], [claim("all-dungeons", "b")]);
    expect(titles.awarded.map((t) => t.title)).toEqual(["Dungeon Delver"]);
    expect(titles.skipped).toEqual([]);
  });

  it("skips a holder who left the guild and a key the site does not know", () => {
    expect(titleNames(roster, [claim("all-dungeons", "gone"), claim("max-unknown", "a")])).not.toContain("Dungeon Delver");
    // A profession claim (retired, deleted by the backend) gives no title either.
    expect(award(roster, [claim("max-alchemy", "a")]).awarded.some((t) => t.milestone)).toBe(false);
    expect(award(roster, [claim("max-unknown", "a")]).awarded.some((t) => t.milestone)).toBe(false);
  });

  it("shows the First pip on a milestone's badge, never the This week one", () => {
    const titles = award(roster, [claim("all-dungeons", "a")]);
    render(<GuildMemberTitles titles={titles.bySlug.get("a")} />);
    expect(screen.getByText("Dungeon Delver")).toBeInTheDocument();
    expect(screen.getByText(GUILD_TITLE_COPY.first)).toBeInTheDocument();
    expect(screen.queryByText(GUILD_TITLE_COPY.weekly)).toBeNull();
  });

  it("lists it in the Hall of Titles with who got there first", () => {
    render(<MemoryRouter><GuildTitlesStrip titles={award(roster, [claim("all-dungeons", "c", "2026-12-09")])} /></MemoryRouter>);
    const card = within(screen.getByRole("list", { name: "Titles and who holds them" })).getAllByRole("listitem")[0];
    expect(card).toHaveTextContent("Dungeon Delver");
    expect(card).toHaveTextContent("first to clear every dungeon");
    expect(card).toHaveTextContent("first seen Dec 9");
    expect(within(card).getByRole("link")).toHaveTextContent("c X");
  });

  it("keeps the note saying these are site-given, not in-game titles", () => {
    expect(GUILD_TITLE_COPY.note).toMatch(/first to reach a milestone/);
    expect(GUILD_TITLE_COPY.note).toMatch(/Not in-game titles/);
  });
});

describe("showing titles", () => {
  const titles = award([
    member("a", { honorable_kills: 90, killing_blows: 30, total_kills: 200 }),
    member("b", { honorable_kills: 20, killing_blows: 3, total_kills: 50 }),
    member("c", { honorable_kills: 15, killing_blows: 1, total_kills: 40 }),
  ]);

  const many = award([
    member("a", { honorable_kills: 90, killing_blows: 30, total_kills: 200, exalted_reputations: 9 }),
    member("b", { honorable_kills: 20, killing_blows: 3, total_kills: 50, exalted_reputations: 2 }),
    member("c", { honorable_kills: 15, killing_blows: 1, total_kills: 40, exalted_reputations: 1 }),
  ]);

  it("shows a member's three rarest titles and '+N' for the rest, named in full for screen readers", () => {
    render(<GuildMemberTitles titles={many.bySlug.get("a")} />);
    // Legendary Bloodletter, then the epic ones in board order: Deathblow, Reaper (Silver Tongue is the fourth).
    expect(screen.getByText("Bloodletter")).toBeInTheDocument();
    expect(screen.getByText("Deathblow")).toBeVisible();
    expect(screen.getByText("Reaper")).toBeVisible();
    expect(screen.getByText("Silver Tongue")).not.toBeVisible();
    expect(screen.getAllByText(/Guild title:/)[0].parentElement).toHaveTextContent("Guild title: Bloodletter (most honorable kills)");
    const more = screen.getByRole("button", { name: "Show 1 more guild title" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveTextContent("+1");
    fireEvent.click(more);
    expect(screen.getByText("Silver Tongue")).toBeVisible();
    expect(screen.getByRole("button", { name: "Show fewer guild titles" })).toHaveAttribute("aria-expanded", "true");
    // The button controls the extra titles, hidden until opened.
    expect(document.getElementById(more.getAttribute("aria-controls") ?? "")).toHaveTextContent("Guild title: Silver Tongue (most exalted reputations)");
  });

  it("names more titles in the plural, and shows up to three with no button", () => {
    // Four board titles plus a milestone: five.
    const five = award([
      member("a", { honorable_kills: 90, killing_blows: 30, total_kills: 200, exalted_reputations: 5 }),
      member("b", { honorable_kills: 20, killing_blows: 3, total_kills: 50, exalted_reputations: 2 }),
      member("c", { honorable_kills: 15, killing_blows: 1, total_kills: 40, exalted_reputations: 1 }),
    ], [claim("all-dungeons", "a")]);
    const { unmount } = render(<GuildMemberTitles titles={five.bySlug.get("a")} />);
    expect(screen.getByRole("button", { name: "Show 2 more guild titles" })).toHaveTextContent("+2");
    unmount();
    render(<GuildMemberTitles titles={titles.bySlug.get("a")?.slice(0, 3)} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows nothing for a member without titles", () => {
    const { container } = render(<GuildMemberTitles titles={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists every title with its holders in the strip, and marks this week's", () => {
    const since = { day: "2026-11-05", level: null, honorable_kills: 10, killing_blows: null, total_kills: null, dungeons_done: null };
    const weekly = award([
      member("a", { honorable_kills: 90, baseline: since }), member("b", { honorable_kills: 20, baseline: since }),
      member("c", { honorable_kills: 15, baseline: since }),
    ]);
    render(<MemoryRouter><GuildTitlesStrip titles={weekly} /></MemoryRouter>);
    const list = screen.getByRole("list", { name: "Titles and who holds them" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards[0]).toHaveTextContent("Bloodletter");
    expect(cards[0]).toHaveTextContent("Legendary");
    expect(cards[0]).toHaveTextContent("The battlemasters know this name by heart.");
    expect(within(cards[0]).getByRole("link")).toHaveTextContent("a X");
    expect(cards[1]).toHaveTextContent(GUILD_TITLE_COPY.weekly);
    expect(cards[1]).toHaveTextContent("Bloodthirsty");
    expect(cards[1]).toHaveTextContent("most honorable kills gained · +80");
    expect(screen.getByText(GUILD_TITLE_COPY.note)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hall of Titles" })).toBeInTheDocument();
  });

  it("shows the closest challenger and how far behind on each card", () => {
    render(<MemoryRouter><GuildTitlesStrip titles={many} /></MemoryRouter>);
    const bloodletter = within(screen.getByRole("list", { name: "Titles and who holds them" }))
      .getAllByRole("listitem").find((li) => li.textContent?.includes("Bloodletter"));
    expect(bloodletter).toHaveTextContent("Closest challenger: b X, 70 HKs behind");
  });

  it("says when there are no titles yet", () => {
    render(<MemoryRouter><GuildTitlesStrip titles={award([member("a"), member("b")])} /></MemoryRouter>);
    expect(screen.getByText(GUILD_TITLE_COPY.empty)).toBeInTheDocument();
  });

  it("notes a title skipped for a big tie", () => {
    const tied = Array.from({ length: 12 }, (_, i) => member(`m${i}`, { exalted_reputations: 12 }));
    render(<MemoryRouter><GuildTitlesStrip titles={award(tied)} /></MemoryRouter>);
    expect(screen.getByText(GUILD_TITLE_COPY.skipped("Silver Tongue", "most exalted reputations"))).toBeInTheDocument();
  });
});
