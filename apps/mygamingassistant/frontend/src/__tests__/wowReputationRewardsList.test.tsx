import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import ReputationRewardsList from "@/games/wow-forever/components/reputation/ReputationRewardsList";
import { REPUTATION_PROFESSIONS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { FactionEarn } from "@mygamingassistant/api-client/wow/types/reputation/factionEarn";
import type { ReputationData } from "@mygamingassistant/api-client/wow/types/reputation/reputationData";
import type { ReputationReward } from "@mygamingassistant/api-client/wow/types/reputation/reputationReward";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { fixtureList } from "./wowClientItemsFixture";

function reward(overrides: Partial<ReputationReward>): ReputationReward {
  return {
    id: 1, name: "Reward", quality: "rare", factionId: 59, rank: "Honored", rankIndex: 5, itemClass: 4, inventoryType: 0,
    classes: null, side: FACTION.neutral, price: null, bindOnPickup: true, skillLine: null, skill: null, teaches: null,
    classicOnly: false, vendors: [], quests: [], ...overrides,
  };
}

const EARN: FactionEarn = {
  quests: [{ id: 7, title: "Gaining Acceptance", level: 55, side: FACTION.neutral, value: 75 }],
  questCount: { A: 12, H: 12 },
  kills: [{ npcId: 8, name: "Fireguard", levelMin: 52, levelMax: 53, value: 5, maxRank: "Friendly", side: FACTION.neutral, spot: { zoneId: 1428, zoneName: "Burning Steppes", x: 40, y: 50 } }],
  killCount: { A: 3, H: 3 },
  instances: [{ name: "Molten Core", creatures: 20, value: 100, maxRank: "Exalted" }],
};

const DATA: ReputationData = {
  rewards: [
    reward({
      id: 17017, name: "Pattern: Flarecore Mantle", itemClass: 9, skillLine: 197, skill: 300, price: 180000,
      teaches: { spellId: 20848, name: "Flarecore Mantle", itemId: 16980 },
      vendors: [{ npcId: 12944, name: "Lokhtos Darkbargainer", title: "The Thorium Brotherhood", spot: null, instance: "Blackrock Depths", faction: FACTION.neutral, stock: 0, restockMinutes: 0 }],
    }),
    reward({
      id: 9005, name: "Twin Ring", rank: "Revered", rankIndex: 6,
      vendors: [{ npcId: 14624, name: "Master Smith Burninate", title: "", spot: { zoneId: 1427, zoneName: "Searing Gorge", subzone: "Thorium Point", x: 38.6, y: 28.6 }, instance: "", faction: FACTION.neutral, stock: 1, restockMinutes: 120 }],
    }),
    reward({ id: 3, name: "Pattern: Leather Thing", itemClass: 9, skillLine: 165, skill: 300 }),
    reward({ id: 4, name: "Highlander's Bag", factionId: 509, itemClass: 1 }),
    reward({ id: 5, name: "Defiler's Bag", factionId: 510, itemClass: 1 }),
  ],
  factions: new Map([
    [59, { id: 59, name: "Thorium Brotherhood", side: FACTION.neutral }],
    [509, { id: 509, name: "The League of Arathor", side: FACTION.alliance }],
    [510, { id: 510, name: "The Defilers", side: FACTION.horde }],
  ]),
  earn: new Map([[59, EARN]]),
  clientBuild: "test",
};

function Location() {
  return <output data-testid="location-search">{useLocation().search}</output>;
}

function search(): string {
  return screen.getByTestId("location-search").textContent ?? "";
}

function renderList(path = "/wow-forever/reputation") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReputationRewardsList data={DATA} items={fixtureList()} equipStats={new Map()} />
      <Location />
    </MemoryRouter>,
  );
}

function row(name: string): HTMLElement {
  const found = screen.getAllByTestId("reputation-reward").find((el) => el.textContent?.includes(name));
  if (!found) throw new Error(`no row for ${name}`);
  return found;
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("ReputationRewardsList", () => {
  it("shows what's good for a warlock tailor-enchanter and hides the Horde's rewards", () => {
    renderList();
    expect(screen.getByTestId("reputation-count")).toHaveTextContent("3 rewards · 1 reward only the other side can earn is hidden.");
    expect(within(row("Flarecore Mantle")).getByTestId("reward-fit")).toHaveTextContent("Tailoring");
    expect(within(row("Twin Ring")).getByTestId("reward-fit")).toHaveTextContent("Warlock");
    expect(within(row("Highlander's Bag")).getByTestId("reward-fit")).toHaveTextContent("Anyone");
    expect(screen.queryByText("Pattern: Leather Thing")).toBeNull();
    expect(screen.queryByText("Defiler's Bag")).toBeNull();
  });

  it("gives the standing, price, vendor place and directions — and an instance vendor without a map link", () => {
    renderList();
    const ring = row("Twin Ring");
    expect(within(ring).getByTestId("reward-standing")).toHaveTextContent("Revered");
    expect(ring).toHaveTextContent("Thorium Point, Searing Gorge · 38.6, 28.6");
    expect(within(ring).getByRole("link", { name: "Directions to Master Smith Burninate" })).toHaveAttribute(
      "href",
      expect.stringContaining("/wow-forever/map?to="),
    );
    const mantle = row("Flarecore Mantle");
    expect(mantle).toHaveTextContent("18g");
    expect(mantle).toHaveTextContent("Blackrock Depths · Inside the instance");
    expect(within(mantle).queryByRole("link", { name: /Directions/ })).toBeNull();
    expect(within(row("Highlander's Bag")).getByTestId("reward-no-source")).toBeInTheDocument();
  });

  it("says how to earn the faction, and when that isn't known", () => {
    renderList();
    const earn = screen.getByTestId("faction-earn");
    expect(earn).toHaveTextContent("Gaining Acceptance");
    expect(earn).toHaveTextContent("Fireguard");
    expect(earn).toHaveTextContent("Molten Core");
    expect(screen.getByTestId("faction-earn-unknown")).toBeInTheDocument();
  });

  it("re-tags when professions change, and remembers them", async () => {
    renderList();
    await userEvent.click(screen.getByRole("button", { name: "Leatherworking" }));
    expect(within(row("Leather Thing")).getByTestId("reward-fit")).toHaveTextContent("Leatherworking");
    expect(JSON.parse(window.localStorage.getItem(REPUTATION_PROFESSIONS_STORAGE_KEY) ?? "[]")).toContain("leatherworking");
  });

  it("follows the class picker", async () => {
    renderList();
    await userEvent.selectOptions(screen.getByLabelText("Your class"), "mage");
    expect(screen.queryByText("Twin Ring")).not.toBeNull();
    expect(within(row("Twin Ring")).getByTestId("reward-fit")).toHaveTextContent("Mage");
  });

  it("keeps the Show and Faction filters in the URL", async () => {
    renderList();
    await userEvent.click(screen.getByRole("radio", { name: /Everything/ }));
    expect(search()).toContain("show=all");
    expect(screen.getByText("Pattern: Leather Thing")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Faction"), "509");
    expect(search()).toContain("faction=509");
    expect(screen.getAllByTestId("reputation-faction")).toHaveLength(1);
  });

  it("reads filters from a shared link", () => {
    renderList("/wow-forever/reputation?show=profession");
    expect(screen.getAllByTestId("reputation-reward")).toHaveLength(1);
  });
});
