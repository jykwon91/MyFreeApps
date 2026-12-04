/** The Recipes page's row: once opened, what one craft costs at auction prices. */
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import RecipeRow from "@/games/wow-forever/components/recipes/RecipeRow";
import itemCategoriesJson from "@mygamingassistant/api-client/wow/data/items/itemCategories.json";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { decodeItemCategories } from "@mygamingassistant/api-client/wow/lib/auctionHouse/decodeItemCategories";
import { loadRecipeBook } from "@mygamingassistant/api-client/wow/lib/recipes/loadRecipeBook";
import type { ItemCategoriesFile } from "@mygamingassistant/api-client/wow/types/auctionHouse/itemCategoriesFile";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { store } from "@/lib/store";
import { priceList, pricesFailed, pricesLoading, pricesReady } from "@/test/auctionPricesStub";

const usePricesQuery = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", async () => ({
  useGetWowPricesQuery: usePricesQuery,
  ...(await import("@/test/auctionPricesStub")).refreshApiStub,
}));

const loadItemCategories = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/lib/itemCategoriesLoader", () => ({ loadItemCategories }));

const DEMONIC_RUNE = 12662;

/** Every material of Robe of the Void at 1s, and its pattern at 5g. */
const ROWS: [number, number, string][] = [
  [14048, 100, "Bolt of Runecloth"],
  [DEMONIC_RUNE, 100, "Demonic Rune"],
  [14256, 100, "Felcloth"],
  [7078, 100, "Essence of Fire"],
  [12808, 100, "Essence of Undeath"],
  [14341, 100, "Rune Thread"],
  [249431, 100, "Viridian Dye"],
  [14514, 50000, "Pattern: Robe of the Void"],
];

async function robeOfTheVoid(): Promise<RecipeEntry> {
  loadItemCategories.mockResolvedValue(decodeItemCategories(itemCategoriesJson as unknown as ItemCategoriesFile));
  const found = (await loadRecipeBook()).find((e) => e.name === "Robe of the Void");
  if (!found) throw new Error("no Robe of the Void");
  return found;
}

async function renderRow(defaultOpen = false) {
  const entry = await robeOfTheVoid();
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ul>
          <RecipeRow match={{ entry, viaReagent: null }} place={{ faction: "A", here: null, zoneById: new Map() }} zoneId={null} level={null} defaultOpen={defaultOpen} />
        </ul>
      </MemoryRouter>
    </Provider>,
  );
  return entry;
}

describe("a recipe's craft cost", { timeout: 30000 }, () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.removeItem(PLAYER_SETTINGS_STORAGE_KEY);
    usePricesQuery.mockReset();
  });

  it("offers where to farm the materials once the recipe is open, priced or not", async () => {
    usePricesQuery.mockReturnValue(pricesFailed());
    const entry = await renderRow(true);
    expect(screen.getByRole("link", { name: /Want to farm the materials instead\?/ })).toHaveAttribute(
      "href",
      `/wow-forever/recipes/farm?r=${encodeURIComponent(entry.key)}`,
    );
  });

  it("reads no prices until the row is opened, then shows the full cost", async () => {
    usePricesQuery.mockReturnValue(pricesReady(priceList(ROWS)));
    await renderRow();
    expect(screen.queryByTestId("recipe-craft-cost")).toBeNull();
    expect(usePricesQuery).not.toHaveBeenCalled();

    await userEvent.setup().click(screen.getByText("Robe of the Void", { selector: "summary span" }));

    const cost = await screen.findByTestId("recipe-craft-cost");
    expect(within(cost).getByTestId("price-credit")).toHaveTextContent("Prices from Blizzard");
    // 12 + 20 + 40 + 8 + 8 + 2 + 10 materials at 1s.
    expect(within(cost).getByText("Materials for one craft").nextSibling).toHaveTextContent(/^~1g$/);
    expect(within(cost).getByText("(~20s for 20)")).toBeInTheDocument();
    expect(within(cost).queryByText(/Not the full cost/)).toBeNull();
    expect(within(cost).getByText(/Pattern: Robe of the Void at the auction house/).nextSibling).toHaveTextContent("~5g");
  });

  it("never shows a partial sum as the cost: it says 'at least' and names what isn't counted", async () => {
    usePricesQuery.mockReturnValue(pricesReady(priceList(ROWS.filter(([id]) => id !== DEMONIC_RUNE))));
    await renderRow(true);
    const cost = screen.getByTestId("recipe-craft-cost");
    expect(within(cost).getByText("Materials for one craft").nextSibling).toHaveTextContent("at least ~80s");
    expect(within(cost).getByText("Not the full cost. Not counted, no auction price: Demonic Rune")).toBeInTheDocument();
    expect(within(cost).queryByText(/^Cheaper to/)).toBeNull();
  });

  it("shows a skeleton line while the prices load", async () => {
    usePricesQuery.mockReturnValue(pricesLoading());
    await renderRow(true);
    expect(screen.getByTestId("price-credit-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("crafted-prices")).toBeNull();
  });

  it("offers a retry when the prices don't load", async () => {
    usePricesQuery.mockReturnValue(pricesFailed());
    await renderRow(true);
    expect(screen.getByText("Couldn't load prices — showing the recipe without prices.")).toBeInTheDocument();
    expect(screen.queryByTestId("crafted-prices")).toBeNull();
  });
});
