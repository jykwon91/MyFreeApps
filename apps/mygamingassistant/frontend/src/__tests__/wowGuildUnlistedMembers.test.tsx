/** The banner footer names the roster entries that have no member on the page: name, level, rank and how old the roster is. */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import GuildBannerFooter from "@/games/wow-forever/components/guild/GuildBannerFooter";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import type { GuildUnlistedMember } from "@mygamingassistant/api-client/wow/types/guild/guildUnlistedMember";

vi.mock("@/games/wow-forever/components/guild/GuildRefreshButton", () => ({ default: () => null }));

const ROSTER_AT = new Date(Date.now() - 30 * 60_000).toISOString();

function guild(unlisted: GuildUnlistedMember[], rosterSize: number | null = unlisted.length): GuildResponse {
  return {
    slug: "topdeadcenter",
    name: "TopDeadCenter",
    faction: "alliance",
    roster_size: rosterSize,
    roster_updated_at: ROSTER_AT,
    unlisted_members: unlisted,
    refresh_failed: false,
    refresh_failed_at: null,
    can_refresh: false,
    refresh_available_at: null,
    gone: false,
    gains_window_days: 7,
    members: [],
    milestones: [],
  };
}

describe("guild banner footer: unlisted members", () => {
  it("keeps the count sentence and lists each one with name, level and rank behind a 44px disclosure", () => {
    render(
      <GuildBannerFooter
        guild={guild([
          { name: "Fresh Recruit", level: 4, rank: 6, listed_twice: false },
          { name: "Tiny Alt", level: 9, rank: 5, listed_twice: true },
        ])}
        refetch={vi.fn()}
      />,
    );

    expect(screen.getByText("2 members aren't listed: Blizzard has no profile for them yet, or it couldn't be fetched.")).toBeTruthy();
    const summary = screen.getByText("Who are they?");
    expect(summary.tagName).toBe("SUMMARY");
    expect(summary.className).toContain("min-h-[44px]");
    const items = within(screen.getByTestId("guild-unlisted")).getAllByRole("listitem", { hidden: true });
    expect(items.map((li) => li.textContent)).toEqual(["Fresh Recruit · Level 4 · Rank 6", "Tiny Alt · Level 9 · Rank 5 · listed twice by Blizzard"]);
    expect(screen.getByTestId("guild-unlisted").textContent).toContain("from Blizzard's roster as of");
  });

  it("says so for an entry Blizzard listed without a name, and skips the parts it lacks", () => {
    render(
      <GuildBannerFooter
        guild={guild([{ name: null, level: null, rank: null, listed_twice: false }, { name: "Guild Boss", level: null, rank: 0, listed_twice: false }])}
        refetch={vi.fn()}
      />,
    );

    const items = within(screen.getByTestId("guild-unlisted")).getAllByRole("listitem", { hidden: true });
    expect(items.map((li) => li.textContent)).toEqual(["Unreadable entry", "Guild Boss · Guild master"]);
  });

  it("shows no list when nobody is unlisted, and only the count for a roster stored before names were kept", () => {
    const { rerender } = render(<GuildBannerFooter guild={guild([], 0)} refetch={vi.fn()} />);
    expect(screen.queryByTestId("guild-unlisted")).toBeNull();

    rerender(<GuildBannerFooter guild={guild([], 3)} refetch={vi.fn()} />);
    expect(screen.getByText("3 members aren't listed: Blizzard has no profile for them yet, or it couldn't be fetched.")).toBeTruthy();
    expect(screen.queryByTestId("guild-unlisted")).toBeNull();
  });

  it("copes with an older API that sends no unlisted_members", () => {
    const old = { ...guild([], 3), unlisted_members: undefined } as unknown as GuildResponse;
    render(<GuildBannerFooter guild={old} refetch={vi.fn()} />);

    expect(screen.getByText(/3 members aren't listed/)).toBeTruthy();
    expect(screen.queryByTestId("guild-unlisted")).toBeNull();
  });
});
