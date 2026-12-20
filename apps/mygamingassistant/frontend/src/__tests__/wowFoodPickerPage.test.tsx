import { Provider } from "react-redux";
import { store } from "@/lib/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import WowFoodPickerPage from "@/games/wow-forever/pages/WowFoodPickerPage";
import { FOOD_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/useFoodPickerSettings";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";

// Auction prices come from the API; these tests don't look at them, so they stay loading.
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", async () => {
  const stub = await import("@/test/auctionPricesStub");
  return { useGetWowPricesQuery: () => stub.pricesLoading() };
});

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderAt(path: string) {
  return render(
    <Provider store={store}>
<MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/wow-forever/food"
          element={
            <>
              <WowFoodPickerPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
</Provider>,
  );
}

function topPick() {
  return screen.getByRole("heading", { level: 2, name: (_, el) => el.id === "food-top-pick" });
}

/** These tests pick levels past the beta cap: run them after launch. */
const AFTER_LAUNCH = new Date("2026-11-05T12:00:00Z");
const IN_BETA = new Date("2026-10-05T12:00:00Z");

function at(date: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date);
}

describe("What should I eat? page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    at(AFTER_LAUNCH);
  });
  afterEach(() => vi.useRealTimers());

  it("in the beta, stops at level 30 and says why", () => {
    at(IN_BETA);
    renderAt("/wow-forever/food?lvl=45&class=warlock&act=leveling");
    expect(screen.getByLabelText("Level")).toHaveValue(30);
    expect(screen.getByText(/Best food for a level 30 Warlock leveling\./)).toBeInTheDocument();
    expect(screen.getByText(/Stops at level 30 until launch/)).toBeInTheDocument();
    expect(screen.queryByText(/Next upgrade at level/)).not.toBeInTheDocument();
  });

  it("asks for a level first", () => {
    renderAt("/wow-forever/food");
    expect(screen.getByText("Enter a level to see what to cook.")).toBeInTheDocument();
  });

  it("answers from the URL", () => {
    renderAt("/wow-forever/food?lvl=35&class=warrior&act=leveling");
    expect(topPick()).toHaveTextContent("Poached Sunscale Salmon");
    expect(screen.getByText(/Best food for a level 35 Warrior leveling\./)).toBeInTheDocument();
    expect(screen.getByText(/Next upgrade at level 55/)).toBeInTheDocument();
  });

  it("gives a level 59 Warlock a Food and a Drink section, the Mage's free one first", () => {
    renderAt("/wow-forever/food?lvl=59&class=warlock&act=leveling");
    const food = within(screen.getByTestId("restore-food"));
    const drink = within(screen.getByTestId("restore-drink"));
    expect(food.getByTestId("restore-mage")).toHaveTextContent("Free from a Mage");
    expect(drink.getByTestId("restore-mage")).toHaveTextContent("Free from a Mage");
    expect(drink.getByTestId("restore-mage")).toHaveTextContent(/mana over 30 sec/);
    expect(food.getByTestId("restore-mage")).toHaveTextContent(/health over 30 sec/);
    expect(food.getAllByTestId("restore-option").length).toBeGreaterThan(0);
    expect(drink.getAllByTestId("restore-option").length).toBeGreaterThan(0);
  });

  it("gives a Warrior food but no Drink section", () => {
    renderAt("/wow-forever/food?lvl=59&class=warrior&act=leveling");
    expect(screen.getByTestId("restore-food")).toBeInTheDocument();
    expect(screen.queryByTestId("restore-drink")).not.toBeInTheDocument();
  });

  it("changes the answer with the activity and keeps it in the URL", async () => {
    const user = userEvent.setup();
    renderAt("/wow-forever/food?lvl=35&class=warrior");
    await user.click(screen.getByRole("radio", { name: "Fishing" }));
    expect(topPick()).toHaveTextContent("Filet of Redgill");
    expect(screen.getByTestId("search")).toHaveTextContent("act=fishing");
    expect(JSON.parse(window.localStorage.getItem(FOOD_SETTINGS_STORAGE_KEY) ?? "{}").activity).toBe("fishing");
  });

  it("shows what's worth training for when Cooking skill is too low", () => {
    renderAt("/wow-forever/food?lvl=35&class=warrior&skill=100");
    expect(screen.getByRole("heading", { name: "Worth training for" })).toBeInTheDocument();
    expect(screen.getByText(/your Cooking is 100/)).toBeInTheDocument();
  });

  it("starts from the World Map's level and class", () => {
    window.localStorage.setItem(
      PLAYER_SETTINGS_STORAGE_KEY,
      JSON.stringify({ faction: "H", classId: "mage", zoneId: null, level: 20, position: null }),
    );
    renderAt("/wow-forever/food");
    expect(screen.getByLabelText("Level")).toHaveValue(20);
    expect(screen.getByLabelText("Class")).toHaveValue("mage");
  });

  it("lists a food that is both bought and cookable once per way, with distinct keys (Longjaw Mud Snapper at level 5)", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderAt("/wow-forever/food?lvl=5&class=warrior&act=healing");
    expect(errors.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    errors.mockRestore();
  });
});
