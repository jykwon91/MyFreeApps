import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { store } from "@/lib/store";
import WowGoldPage from "@/games/wow-forever/pages/WowGoldPage";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { priceList, pricesFailed, pricesLoading, pricesReady } from "@/test/auctionPricesStub";

const usePricesQuery = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", () => ({ useGetWowPricesQuery: usePricesQuery }));

const GOLDTHORN = 3821;
const KHADGARS_WHISKER = 3358;
const AFTER_LAUNCH = new Date("2026-11-05T12:00:00Z");

function renderGold() {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/wow-forever/gold"]}>
        <WowGoldPage />
      </MemoryRouter>
    </Provider>,
  );
}

function save(level: number | null, herbalism: number | null) {
  window.localStorage.setItem(
    PLAYER_SETTINGS_STORAGE_KEY,
    JSON.stringify({ faction: "A", classId: "warlock", zoneId: null, level, position: null }),
  );
  if (herbalism !== null) window.localStorage.setItem(CRAFT_SKILL_STORAGE_KEY, JSON.stringify({ herbalism }));
}

function herbs() {
  const el = document.getElementById("herbs");
  if (!el) throw new Error("no herbs section");
  return within(el);
}

describe("Making gold: gold from herbs", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(AFTER_LAUNCH);
    usePricesQuery.mockReturnValue(pricesReady(priceList([[GOLDTHORN, 25_000, "Goldthorn"], [KHADGARS_WHISKER, 12_000, "Khadgar's Whisker"]])));
  });
  afterEach(() => vi.useRealTimers());

  it("asks for your Herbalism skill first", async () => {
    save(40, null);
    renderGold();
    expect(herbs().getByText("Type your Herbalism skill to see which herbs you can pick.")).toBeInTheDocument();
    expect(await herbs().findByLabelText("Your skill")).toBeInTheDocument();
    expect(herbs().queryByRole("list", { name: "Best herbs for gold" })).not.toBeInTheDocument();
  });

  it("ranks herbs by their auction price with the subzone, coordinates and Directions", async () => {
    save(40, 200);
    renderGold();
    expect(await herbs().findByRole("list", { name: "Best herbs for gold" })).toBeInTheDocument();
    const rows = herbs().getAllByRole("listitem");
    expect(rows[0]).toHaveAttribute("data-herb", String(GOLDTHORN));
    expect(rows[0]).toHaveTextContent("Goldthorn");
    expect(rows[0]).toHaveTextContent("~2g 50s each");
    expect(rows[0]).toHaveTextContent(/Stranglethorn Vale \(\d+, \d+\)/);
    expect(rows[1]).toHaveAttribute("data-herb", String(KHADGARS_WHISKER));
    expect(within(rows[0]).getByRole("link", { name: /Directions to Goldthorn/ })).toHaveAttribute("href", expect.stringContaining("/wow-forever/map"));
    // Every herb without a price is labelled, never shown as free.
    const unpriced = rows.slice(2);
    expect(unpriced.length).toBeGreaterThan(0);
    for (const row of unpriced) expect(within(row).getByText("no auction price")).toBeInTheDocument();
  });

  it("shows the list's skeleton while prices load, then the herbs", async () => {
    save(40, 200);
    usePricesQuery.mockReturnValue(pricesLoading());
    renderGold();
    expect(await screen.findByTestId("gold-herbs-skeleton")).toBeInTheDocument();
    expect(herbs().queryByRole("list", { name: "Best herbs for gold" })).not.toBeInTheDocument();
  });

  it("still lists the herbs, all unpriced, when the prices fail to load", async () => {
    save(40, 200);
    usePricesQuery.mockReturnValue(pricesFailed());
    renderGold();
    const list = await herbs().findByRole("list", { name: "Best herbs for gold" });
    const rows = within(list).getAllByRole("listitem");
    for (const row of rows) expect(within(row).getByText("no auction price")).toBeInTheDocument();
    expect(herbs().getByText("Couldn't load prices — showing the herbs without prices.")).toBeInTheDocument();
  });

  it("follows your skill", async () => {
    save(40, 200);
    renderGold();
    await herbs().findByRole("list", { name: "Best herbs for gold" });
    const skill = herbs().getByLabelText("Your skill");
    await userEvent.clear(skill);
    await userEvent.type(skill, "1");
    await waitFor(() => {
      const rows = herbs().getAllByRole("listitem");
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent(/Peacebloom|Silverleaf/);
    });
  });
});
