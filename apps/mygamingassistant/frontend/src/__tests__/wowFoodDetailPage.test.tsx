import { Provider } from "react-redux";
import { store } from "@/lib/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import WowFoodDetailPage from "@/games/wow-forever/pages/WowFoodDetailPage";
import WowFoodPickerPage from "@/games/wow-forever/pages/WowFoodPickerPage";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { iconSources, itemIconFile } from "./wowIconFiles";

// Auction prices come from the API; these tests don't look at them, so they stay loading.
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", async () => {
  const stub = await import("@/test/auctionPricesStub");
  return { useGetWowPricesQuery: () => stub.pricesLoading() };
});

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>;
}

function renderAt(path: string) {
  return render(
    <Provider store={store}>
<MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/wow-forever/food" element={<WowFoodPickerPage />} />
        <Route path="/wow-forever/food/:foodId" element={<WowFoodDetailPage />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>
</Provider>,
  );
}

function section(name: string) {
  return screen.getByRole("heading", { level: 2, name }).closest("section") as HTMLElement;
}

describe("food detail page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // The questions here pick levels past the beta cap of 30: ask them after launch.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-05T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("opens from the picker, carrying the question, and Back returns to it", async () => {
    const user = userEvent.setup();
    renderAt("/wow-forever/food?lvl=35&class=warrior");
    await user.click(within(screen.getByRole("heading", { level: 2, name: "Poached Sunscale Salmon" })).getByRole("link"));
    expect(screen.getByRole("heading", { level: 1, name: "Poached Sunscale Salmon" })).toBeInTheDocument();
    expect(screen.getByTestId("where").textContent).toMatch(/^\/wow-forever\/food\/\d+\?.*lvl=35/);

    await user.click(screen.getByRole("link", { name: "Back to What should I eat?" }));
    expect(screen.getByTestId("where").textContent).toMatch(/^\/wow-forever\/food\?.*lvl=35/);
  });

  it("shows where to buy the recipe, the quest, and directions", () => {
    renderAt("/wow-forever/food/733");
    expect(screen.getByText("Buy the recipe from Kendor Kabonka in Stormwind City.")).toBeInTheDocument();
    const recipe = section("Learn the recipe");
    expect(within(recipe).getByText("Cooking 75 to learn · green at 115 · grey at 155")).toBeInTheDocument();
    expect(within(recipe).getByRole("link", { name: "Directions to Kendor Kabonka" })).toHaveAttribute(
      "href",
      "/wow-forever/map?to=pt%3A1453%2C77.5%2C52.7&dir=1",
    );
    expect(within(recipe).getByText(/Westfall Stew/, { selector: "span" })).toBeInTheDocument();
  });

  it("lists each ingredient with where it drops", () => {
    renderAt("/wow-forever/food/733");
    const need = section("What you need");
    expect(within(need).getByRole("heading", { level: 3, name: "1× Goretusk Snout" })).toBeInTheDocument();
    expect(within(need).getByText(/^Goretusk \(level 14–15\)/)).toBeInTheDocument();
    expect(within(need).getByText("Moonbrook, Westfall · 45.6, 57.4")).toBeInTheDocument();
    expect(within(need).getByRole("link", { name: "Directions to Goretusk" })).toHaveAttribute(
      "href",
      "/wow-forever/map?to=pt%3A1436%2C45.6%2C57.4&dir=1",
    );
  });

  it("puts the player's faction first and hides the other faction's vendors until asked", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      PLAYER_SETTINGS_STORAGE_KEY,
      JSON.stringify({ faction: "H", classId: "warrior", zoneId: null, level: 10, position: null }),
    );
    renderAt("/wow-forever/food/733");
    expect(screen.getByText("Only the other faction's vendors sell the recipe.")).toBeInTheDocument();
    const recipe = section("Learn the recipe");
    expect(within(recipe).getByText("Only Alliance vendors sell it.")).toBeInTheDocument();
    await user.click(within(recipe).getByRole("button", { name: "Show 1 Alliance vendor" }));
    expect(within(recipe).getByText("— you can't buy from these")).toBeInTheDocument();
    expect(within(within(recipe).getByRole("list", { name: "Alliance vendor" })).getByText("Kendor Kabonka")).toBeInTheDocument();
  });

  it("says when a Forever recipe's source isn't known, and names the Iron Oven", () => {
    renderAt("/wow-forever/food/250070");
    const learn = section("Learn the recipe");
    expect(within(learn).getByText("New in Forever — where to get the recipe isn't known yet.")).toBeInTheDocument();
    expect(within(learn).queryByRole("link")).toBeNull();
    expect(within(section("Where to cook it")).getByText(/Iron Oven/)).toBeInTheDocument();
  });

  it("sends trainer recipes to the Cooking guide", () => {
    renderAt("/wow-forever/food/5527");
    expect(screen.getByRole("link", { name: "Find a Cooking trainer in the Cooking guide" })).toHaveAttribute(
      "href",
      "/wow-forever/professions",
    );
  });

  it("handles a link to no food", () => {
    renderAt("/wow-forever/food/999");
    expect(screen.getByRole("heading", { level: 1, name: "Food not found" })).toBeInTheDocument();
  });
});

describe("Worth training for, when just healing", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // The questions here pick levels past the beta cap of 30: ask them after launch.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-05T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("describes the heal, not a stat buff", () => {
    renderAt("/wow-forever/food?lvl=60&class=warrior&act=healing&skill=1");
    const train = section("Worth training for");
    const line = within(train).getByText(/is better, but your Cooking is/).textContent ?? "";
    expect(line).toMatch(/\([\d,]+ health over \d+ sec\) is better/);
  });
});

describe("food detail icons", () => {
  it("shows the dish's icon in the title and an icon on each ingredient", () => {
    renderAt("/wow-forever/food/733");
    const title = screen.getByRole("heading", { level: 1 });
    expect(iconSources(title)[0]).toContain(`/${itemIconFile(733)}.webp`);
    const need = section("What you need");
    expect(within(need).getAllByTestId("game-icon").length).toBeGreaterThan(0);
  });
});
