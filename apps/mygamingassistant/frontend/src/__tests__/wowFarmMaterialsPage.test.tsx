/** The farm page: a section per material, the ranked mobs and what's left out, and an unknown recipe. */
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import itemCategoriesJson from "@mygamingassistant/api-client/wow/data/items/itemCategories.json";
import { decodeItemCategories } from "@mygamingassistant/api-client/wow/lib/auctionHouse/decodeItemCategories";
import WowFarmMaterialsPage from "@/games/wow-forever/pages/WowFarmMaterialsPage";
import type { ItemCategoriesFile } from "@mygamingassistant/api-client/wow/types/auctionHouse/itemCategoriesFile";
import { store } from "@/lib/store";

const loadItemCategories = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader", () => ({ loadItemCategories }));

const ROBE = "/wow-forever/recipes/farm?r=tailoring%3A18458";

function renderAt(url: string) {
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <WowFarmMaterialsPage />
      </MemoryRouter>
    </Provider>,
  );
}

async function sectionOf(name: string): Promise<HTMLElement> {
  return screen.findByRole("region", { name: new RegExp(`^${name}`) }, { timeout: 20000 });
}

describe("the farm materials page", { timeout: 60000 }, () => {
  beforeEach(() => {
    window.localStorage.clear();
    loadItemCategories.mockResolvedValue(decodeItemCategories(itemCategoriesJson as unknown as ItemCategoriesFile));
  });

  it("gives every material a section, with the best mobs for the farmed ones", async () => {
    renderAt(ROBE);
    const rune = await sectionOf("Demonic Rune");
    expect(screen.getByRole("heading", { level: 1, name: "Farm the materials" })).toBeInTheDocument();
    expect(screen.getAllByTestId("farm-material")).toHaveLength(10);
    const mobs = within(rune).getByRole("list", { name: "Mobs that drop Demonic Rune" });
    expect(within(mobs).getAllByRole("listitem")).toHaveLength(5);
    expect(within(rune).getByRole("link", { name: /on the World Map/ }).getAttribute("href")).toContain("/wow-forever/map?m=");

    await userEvent.setup().click(within(rune).getByRole("button", { name: /^Show all \d+$/ }));
    expect(within(mobs).getAllByRole("listitem").length).toBeGreaterThan(5);

    const nav = screen.getByRole("navigation", { name: "Materials" });
    expect(within(nav).getByRole("link", { name: /Rune Thread ×2.*Vendor/ })).toHaveAttribute("href", "#mat-14341");
    expect(screen.getByRole("link", { name: "Back to the recipe" }).getAttribute("href")).toContain("/wow-forever/recipes?q=");
  });

  it("flags a drop rate far above the rest, and links a crafted material to its ingredients", async () => {
    renderAt(ROBE);
    const undeath = await sectionOf("Essence of Undeath");
    expect(within(undeath).getByText(/hasn't been checked in game/)).toBeInTheDocument();
    const dye = await sectionOf("Viridian Dye");
    expect(within(dye).getByRole("link", { name: /Stranglevine/ })).toHaveAttribute("href", "#mat-249274");
    const vine = await sectionOf("Stranglevine");
    expect(within(vine).getByRole("link", { name: "Herbalism guide" })).toBeInTheDocument();
    expect(within(vine).queryByRole("list")).toBeNull();
  });

  it("can leave out the mobs that are too high for your level", async () => {
    renderAt(ROBE);
    await sectionOf("Demonic Rune");
    const user = userEvent.setup();
    expect(screen.queryByRole("checkbox", { name: "Only mobs I can farm at my level" })).toBeNull();
    await user.type(screen.getByRole("spinbutton", { name: "Your level" }), "10");
    await user.tab();
    await user.click(screen.getByRole("checkbox", { name: "Only mobs I can farm at my level" }));
    expect(within(await sectionOf("Demonic Rune")).getByText(/You can't farm any of these at level 10 yet\. The first one opens up at level \d+\./)).toBeInTheDocument();
  });

  it("says so when the address names no recipe", async () => {
    renderAt("/wow-forever/recipes/farm?r=tailoring%3A0");
    expect(await screen.findByText("We couldn't find that recipe.", undefined, { timeout: 20000 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search recipes" })).toHaveAttribute("href", "/wow-forever/recipes");
  });
});
