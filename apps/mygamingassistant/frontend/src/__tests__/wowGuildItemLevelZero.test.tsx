/** The guild pages leave out an item level of 0 (Blizzard's "none" for Forever), as the character sheet does. */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildMemberCard from "@/games/wow-forever/components/guild/GuildMemberCard";
import GuildMemberTable from "@/games/wow-forever/components/guild/GuildMemberTable";
import { GUILD_SORT_KEYS } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { findBoard, rankBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { sortMembers } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

function member(itemLevel: number | null, slug = "a-b"): GuildMember {
  return {
    slug, name: "A", surname: "B", class_name: "Mage", level: 60, item_level: itemLevel, honorable_kills: null,
    killing_blows: null, deaths_from_players: null, total_kills: null, total_deaths: null, dungeons_done: null,
    dungeon_kills: null, top_boss_kills: null, top_boss_dungeon: null, exalted_reputations: null, baseline: null, professions: [], talents: null, rank: 1, refreshed_at: "2026-11-12T00:00:00Z",
    blizzard_updated_at: null,
  };
}

function renderCard(itemLevel: number | null) {
  render(
    <MemoryRouter>
      <ul><GuildMemberCard member={member(itemLevel)} rosterUpdatedAt={null} titles={undefined} profession="" /></ul>
    </MemoryRouter>,
  );
}

function renderTable(itemLevel: number | null) {
  render(
    <MemoryRouter>
      <GuildMemberTable
        members={[member(itemLevel)]} rosterUpdatedAt={null} titles={new Map()} profession=""
        sort={GUILD_SORT_KEYS.name} descending={false} onSort={() => {}}
      />
    </MemoryRouter>,
  );
}

describe("guild item level", () => {
  it("card: hides 0 and null, shows a real level", () => {
    renderCard(0);
    expect(screen.queryByText(/item level/)).toBeNull();
  });

  it("card: shows a real level", () => {
    renderCard(42);
    expect(screen.getByText(/item level 42/)).toBeTruthy();
  });

  it("table: a 0 reads as missing, a real level shows", () => {
    renderTable(0);
    expect(screen.queryByText("0", { selector: "td" })).toBeNull();
  });

  it("table: shows a real level", () => {
    renderTable(42);
    expect(screen.getByText("42", { selector: "td" })).toBeTruthy();
  });
});

describe("guild item level ordering", () => {
  const zero = member(0, "zero-x");
  const five = member(5, "five-x");

  it.each([false, true])("sorts a 0 last (descending: %s)", (descending) => {
    const sorted = sortMembers([zero, five], { sort: GUILD_SORT_KEYS.itemLevel, descending, profession: "" });
    expect(sorted.map((m) => m.slug)).toEqual(["five-x", "zero-x"]);
  });

  it("leaves a 0 off the item level board", () => {
    const entries = rankBoard([zero, five, member(null, "none-x")], findBoard("item-level"));
    expect(entries.map((e) => e.member.slug)).toEqual(["five-x"]);
  });
});
