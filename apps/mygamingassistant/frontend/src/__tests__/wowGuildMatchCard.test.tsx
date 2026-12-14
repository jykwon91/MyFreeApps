/** A Help each other card: the best and 2nd best rows, what it says when there is no 2nd, and the loading sketch. */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GuildMatchCard from "@/games/wow-forever/components/guild/GuildMatchCard";
import GuildMatchCardsSkeleton from "@/games/wow-forever/components/guild/GuildMatchCardsSkeleton";
import { GUILD_HELP_SELF_MADE, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";

function match(name: string, points: number, crafterSlug = "tailor"): GuildMatch {
  return {
    type: "gear",
    crafter: {
      slug: crafterSlug, name: crafterSlug, surname: "", class_name: "Mage",
      profession_id: 197, profession_name: "Tailoring", skill: 100, max_skill: 300,
    },
    beneficiary: { slug: "mage", name: "Mage", surname: "", class_name: "Mage", level: 20 },
    slot: { blizzard_slot: "WAIST", slot_label: "Waist" },
    worn: { item_id: 5002, name: "Flimsy Chain Belt", item_level: 1 },
    proposed: {
      spell: points, name, item_id: 6000 + points, item_level: 15,
      reagents: [{ id: 100, name: `Thread ${points}`, count: 2 }], effect: null, needs: null,
    },
    upgrade: { points, stat: "intellect" },
    score: points,
    sim: null,
  };
}

function renderCard(pick: Partial<GuildHelpPick>, limitGold: number | null = null) {
  const full: GuildHelpPick = { best: match("Big Sash", 8), second: match("Small Sash", 3), sameGain: false, skippedBest: null, ...pick };
  render(
    <MemoryRouter>
      <ul><GuildMatchCard pick={full} prices={undefined} limitGold={limitGold} /></ul>
    </MemoryRouter>,
  );
}

describe("GuildMatchCard", () => {
  it("shows the worn item once, then the best and 2nd best with their own gain and crafter", () => {
    renderCard({});
    expect(screen.getAllByText("Flimsy Chain Belt")).toHaveLength(1);
    const best = within(screen.getByRole("group", { name: GUILD_HELP_TEXT.best }));
    const second = within(screen.getByRole("group", { name: GUILD_HELP_TEXT.secondBest }));
    expect(best.getByText("Worth +8 Intellect")).toBeInTheDocument();
    expect(second.getByText("Worth +3 Intellect")).toBeInTheDocument();
    expect(best.getByRole("link", { name: "tailor" })).toBeInTheDocument();
    expect(second.getByRole("link", { name: "tailor" })).toBeInTheDocument();
    expect(screen.queryByTestId("guild-match-same-gain")).toBeNull();
  });

  it("keeps the 2nd row's materials closed until asked", () => {
    renderCard({});
    const second = within(screen.getByRole("group", { name: GUILD_HELP_TEXT.secondBest }));
    expect(screen.getByRole("list", { name: "Reagents for Big Sash" })).toBeInTheDocument();
    expect(second.queryByRole("list")).toBeNull();
    fireEvent.click(second.getByRole("button", { name: GUILD_HELP_TEXT.showMaterials }));
    expect(second.getByRole("list", { name: "Reagents for Small Sash" })).toBeInTheDocument();
    fireEvent.click(second.getByRole("button", { name: GUILD_HELP_TEXT.hideMaterials }));
    expect(second.queryByRole("list")).toBeNull();
  });

  it("marks a 2nd worth the same, and says when the member can make it themselves", () => {
    renderCard({ second: match("Twin Sash", 8, "mage"), sameGain: true });
    const second = within(screen.getByRole("group", { name: GUILD_HELP_TEXT.secondBest }));
    expect(second.getByText(GUILD_HELP_TEXT.sameGain)).toBeInTheDocument();
    expect(second.getByText(GUILD_HELP_SELF_MADE)).toBeInTheDocument();
  });

  it("says there is no other option", () => {
    renderCard({ second: null });
    expect(screen.getByTestId("guild-match-no-second")).toHaveTextContent(GUILD_HELP_TEXT.noOtherOption);
  });

  it("names the limit on both rows and says once that the top option was over it", () => {
    renderCard({ skippedBest: { cost: 1_000_000 } }, 50);
    expect(screen.getByRole("group", { name: "Best within 50g" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "2nd within 50g" })).toBeInTheDocument();
    expect(screen.getAllByTestId("guild-match-skipped-best")).toHaveLength(1);
  });

  it("says when nothing else is within the limit", () => {
    renderCard({ second: null }, 50);
    expect(screen.getByTestId("guild-match-no-second")).toHaveTextContent("No 2nd option within 50g");
  });
});

describe("GuildMatchCardsSkeleton", () => {
  it("sketches two rows per card", () => {
    render(<GuildMatchCardsSkeleton />);
    expect(screen.getAllByTestId("help-skeleton-row")).toHaveLength(6);
  });
});
