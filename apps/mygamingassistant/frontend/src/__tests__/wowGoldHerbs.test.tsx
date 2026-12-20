import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { store } from "@/lib/store";
import WowGoldPage from "@/games/wow-forever/pages/WowGoldPage";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { HERBS_SHOWN } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { priceList, pricesFailed, pricesLoading, pricesReady } from "@/test/auctionPricesStub";

const usePricesQuery = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", () => ({ useGetWowPricesQuery: usePricesQuery }));

const GOLDTHORN = 3821;
const KHADGARS_WHISKER = 3358;
const PEACEBLOOM = 2447;
const AFTER_LAUNCH = new Date("2026-11-05T12:00:00Z");

function renderGold(url = "/wow-forever/gold") {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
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

function herbRows() {
  return Array.from(document.querySelectorAll<HTMLElement>("#herbs [data-herb]"));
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
    const rows = herbRows();
    expect(rows[0]).toHaveAttribute("data-herb", String(GOLDTHORN));
    expect(rows[0]).toHaveTextContent("Goldthorn");
    expect(rows[0]).toHaveTextContent("~2g 50s each");
    expect(rows[0]).toHaveTextContent(/Stranglethorn Vale \(\d+, \d+\)/);
    expect(rows[1]).toHaveAttribute("data-herb", String(KHADGARS_WHISKER));
    expect(within(rows[0]).getByRole("link", { name: "Directions to Goldthorn in Stranglethorn Vale" })).toHaveAttribute("href", expect.stringContaining("/wow-forever/map"));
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

  it("shows a skeleton with one card per herb shown, and none without a skill", async () => {
    save(40, 200);
    usePricesQuery.mockReturnValue(pricesLoading());
    const { unmount } = renderGold();
    const skeleton = await screen.findByTestId("gold-herbs-skeleton");
    expect(within(skeleton).getAllByRole("listitem")).toHaveLength(HERBS_SHOWN);
    unmount();
    window.localStorage.clear();
    save(40, null);
    renderGold();
    expect(await herbs().findByLabelText("Your skill")).toBeInTheDocument();
    expect(screen.queryByTestId("gold-herbs-skeleton")).not.toBeInTheDocument();
  });

  it("lists the herbs by spawns with no price slot, and says so, when the prices fail to load", async () => {
    save(40, 200);
    usePricesQuery.mockReturnValue(pricesFailed());
    renderGold();
    const list = await herbs().findByRole("list", { name: "Best herbs for gold" });
    expect(within(list).getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(herbs().queryByText("no auction price")).not.toBeInTheDocument();
    expect(within(list).queryByTestId("herb-price")).not.toBeInTheDocument();
    expect(herbs().getByText(/Ranked by spawns until prices load/)).toBeInTheDocument();
    expect(screen.queryByTestId("herb-verdict-summary")).not.toBeInTheDocument();
    expect(herbs().queryByText("Not worth the trip")).not.toBeInTheDocument();
    expect(herbs().getByText("Couldn't load prices — showing the herbs without prices.")).toBeInTheDocument();
  });

  it("says which herbs to look for and skip, and dims the cheap ones without hiding them", async () => {
    usePricesQuery.mockReturnValue(pricesReady(priceList([[GOLDTHORN, 25_000, "Goldthorn"], [KHADGARS_WHISKER, 15_000, "Khadgar's Whisker"], [PEACEBLOOM, 500, "Peacebloom"]])));
    save(40, 200);
    renderGold();
    await herbs().findByRole("list", { name: "Best herbs for gold" });
    expect(screen.getByTestId("herb-verdict-summary")).toHaveTextContent("Look for: Goldthorn, Khadgar's Whisker. Skip: Peacebloom (sell cheap).");
    const cheap = herbRows().find((r) => r.getAttribute("data-herb") === String(PEACEBLOOM));
    expect(cheap).toHaveAttribute("data-verdict", "cheap");
    expect(within(cheap as HTMLElement).getByText("Not worth the trip")).toBeInTheDocument();
    expect(herbRows()[0]).toHaveAttribute("data-verdict", "worth");
    expect(within(herbRows()[0]).queryByText("Not worth the trip")).not.toBeInTheDocument();
    // Unpriced herbs are labelled as such, and are neither recommended nor called cheap.
    const unpriced = herbRows().filter((r) => r.getAttribute("data-verdict") === "unpriced");
    expect(unpriced.length).toBeGreaterThan(0);
    for (const row of unpriced) expect(within(row).queryByText("Not worth the trip")).not.toBeInTheDocument();
  });

  it("gives each other spot its own coordinates and Directions", async () => {
    save(40, 200);
    renderGold();
    await herbs().findByRole("list", { name: "Best herbs for gold" });
    const spots = herbs().getAllByTestId("herb-other-spot");
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) {
      expect(spot).toHaveTextContent(/\(\d+, \d+\)/);
      expect(within(spot).getByRole("link", { name: /^Directions to / })).toHaveAttribute("href", expect.stringContaining("/wow-forever/map"));
    }
  });

  it("names the level that hid every zone", async () => {
    save(1, 300);
    renderGold();
    expect(await herbs().findByText(/above level 1\. Raise "Your level" above to see them/)).toBeInTheDocument();
  });

  it("starts at the skill in the link, and hides the Black Lotus note at a low skill", async () => {
    save(40, null);
    renderGold("/wow-forever/gold?skill=1");
    await herbs().findByRole("list", { name: "Best herbs for gold" });
    expect(herbRows()).toHaveLength(2);
    expect(herbs().queryByText(/Black Lotus/)).not.toBeInTheDocument();
  });

  it("follows your skill", async () => {
    save(40, 200);
    renderGold();
    await herbs().findByRole("list", { name: "Best herbs for gold" });
    const skill = herbs().getByLabelText("Your skill");
    await userEvent.clear(skill);
    await userEvent.type(skill, "1");
    await waitFor(() => {
      const rows = herbRows();
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent(/Peacebloom|Silverleaf/);
    });
  });
});
