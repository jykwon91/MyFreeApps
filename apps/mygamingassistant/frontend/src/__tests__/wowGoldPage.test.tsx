import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { store } from "@/lib/store";
import { MemoryRouter } from "react-router-dom";
import WowGoldPage from "@/games/wow-forever/pages/WowGoldPage";
import { GOLD_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { BAND_TIPS, CLASS_GOLD_TIPS, GOLD_DONT_DO, SELL_ITEMS, VENDOR_ITEMS } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import {
  auctionGoldPerHour,
  clothPerHour,
  FARM_SORT,
  farmsFor,
  formatMoney,
  goldPerHour,
} from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { goldFarms } from "@mygamingassistant/api-client/wow/gold/goldFarmsData";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { iconSources, itemIconFile } from "./wowIconFiles";

// Auction prices come from the API; these tests don't look at them, so they stay loading.
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", async () => {
  const stub = await import("@/test/auctionPricesStub");
  return { useGetWowPricesQuery: () => stub.pricesLoading() };
});

function renderAt(path: string) {
  return render(
    <Provider store={store}>
    <MemoryRouter initialEntries={[path]}>
      <WowGoldPage />
    </MemoryRouter>
</Provider>,
  );
}

function section(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no ${id} section`);
  return within(el);
}

function savePlayer(level: number | null, classId: string) {
  window.localStorage.setItem(
    PLAYER_SETTINGS_STORAGE_KEY,
    JSON.stringify({ faction: "A", classId, zoneId: null, level, position: null }),
  );
}

describe("goldFarms", () => {
  const farms = goldFarms();

  it("formats copper the way the game does", () => {
    expect(formatMoney(45)).toBe("45c");
    expect(formatMoney(320)).toBe("3s 20c");
    expect(formatMoney(300)).toBe("3s");
    expect(formatMoney(124_049)).toBe("12g 40s");
    expect(formatMoney(19_999)).toBe("2g");
  });

  it("puts mobs from 3 under to 1 over your level, one per place, best first", () => {
    for (const level of [5, 15, 30, 45, 58]) {
      const shown = farmsFor(farms, level, { skinning: false, sort: FARM_SORT.gold });
      expect(shown.length).toBeGreaterThanOrEqual(3);
      for (const f of shown) {
        expect(f.maxLevel).toBeGreaterThanOrEqual(level - 3);
        expect(f.minLevel).toBeLessThanOrEqual(level + 1);
      }
      const places = shown.map((f) => `${f.zoneId}:${f.subzone || f.npcId}`);
      expect(new Set(places).size).toBe(places.length);
      const gold = shown.map((f) => goldPerHour(f, false));
      expect([...gold].sort((a, b) => b - a)).toEqual(gold);
    }
  });

  it("finds Runecloth camps at 58 when sorted by cloth", () => {
    const shown = farmsFor(farms, 58, { skinning: false, sort: FARM_SORT.cloth });
    expect(shown[0].cloth).toBe("Runecloth");
    expect(clothPerHour(shown[0])).toBeGreaterThan(20);
  });

  it("values cloth and leather at the auction house, after the cut, only when that beats a vendor", () => {
    const farm = farms.find((f) => f.cloth && f.clothPerKill > 0);
    if (!farm) throw new Error("no cloth farm");
    const at = (copper: number) =>
      ({ faction: "alliance", byName: new Map([[farm.cloth.toLowerCase(), { marketValue: copper }]]) }) as unknown as AuctionPrices;
    const extra = (10_000 * 0.95 - farm.clothVendor) * farm.clothPerKill * farm.killsPerHour;
    expect(auctionGoldPerHour(farm, false, at(10_000))).toBeCloseTo(goldPerHour(farm, false) + extra);
    expect(auctionGoldPerHour(farm, false, at(1))).toBe(goldPerHour(farm, false));
    expect(auctionGoldPerHour(farm, false, null)).toBe(goldPerHour(farm, false));
  });

  it("ranks farm spots by auction value when prices are in", () => {
    const prices = { faction: "horde", byName: new Map([["runecloth", { marketValue: 100_000 }]]) } as unknown as AuctionPrices;
    const shown = farmsFor(farms, 58, { skinning: false, sort: FARM_SORT.gold, prices });
    expect(shown[0].cloth).toBe("Runecloth");
    const values = shown.map((f) => auctionGoldPerHour(f, false, prices));
    expect([...values].sort((a, b) => b - a)).toEqual(values);
  });

  it("counts Skinning only when you have it", () => {
    const beast = farms.find((f) => f.skinVendor > 0);
    if (!beast) throw new Error("no skinnable farm");
    expect(goldPerHour(beast, true)).toBeGreaterThan(goldPerHour(beast, false));
  });
});

/** These tests pick levels past the beta cap: run them after launch. */
const AFTER_LAUNCH = new Date("2026-11-05T12:00:00Z");
const IN_BETA = new Date("2026-10-05T12:00:00Z");

function at(date: Date) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(date);
}

describe("Making gold page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    at(AFTER_LAUNCH);
  });
  afterEach(() => vi.useRealTimers());

  it("in the beta, reads a saved level past 30 as 30", () => {
    at(IN_BETA);
    savePlayer(45, "warlock");
    renderAt("/wow-forever/gold");
    expect(screen.getByLabelText("Your level")).toHaveValue(30);
    expect(screen.getByText(/Stops at level 30 until launch/)).toBeInTheDocument();
  });

  it("starts at the 1–20 plan, says farms are ranked by auction prices, and asks for a level to list farms", () => {
    renderAt("/wow-forever/gold");
    expect(screen.getByRole("heading", { name: "Making gold" })).toBeInTheDocument();
    expect(screen.getByText(/ranked by your faction.s auction-house prices/)).toBeInTheDocument();
    expect(screen.queryByText(/aren't listed|economy is brand new/)).not.toBeInTheDocument();
    expect(section("now").getByText("Quest, and loot every mob you kill")).toBeInTheDocument();
    expect(section("farm").getByText(/Enter your level/)).toBeInTheDocument();
  });

  it("uses the saved level for the plan and the farm list, and saves a new one", async () => {
    savePlayer(45, "mage");
    renderAt("/wow-forever/gold");
    expect(section("now").getByRole("heading", { name: "Your plan for levels 40–60" })).toBeInTheDocument();
    expect(section("farm").getAllByRole("link", { name: "Directions on the World Map" }).length).toBeGreaterThanOrEqual(3);
    const level = screen.getByLabelText("Your level");
    await userEvent.clear(level);
    await userEvent.type(level, "25");
    expect(section("now").getByRole("heading", { name: "Your plan for levels 20–40" })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}")).toMatchObject({ level: 25 });
  });

  it("re-sorts the farm list by cloth and adds Skinning to gold an hour", async () => {
    savePlayer(58, "warlock");
    renderAt("/wow-forever/gold");
    const farm = section("farm");
    expect(farm.getAllByText(/Skinnable:/).length).toBeGreaterThan(0);
    await userEvent.click(farm.getByLabelText("I have Skinning"));
    expect(farm.queryByText(/Skinnable:/)).not.toBeInTheDocument();
    await userEvent.click(farm.getByRole("radio", { name: "Most cloth" }));
    expect(farm.getAllByText(/Runecloth/).length).toBeGreaterThan(0);
  });

  it("shows tips for the saved class, or every class", async () => {
    savePlayer(null, "rogue");
    renderAt("/wow-forever/gold");
    expect(section("class").getByText("Pick pockets before you kill")).toBeInTheDocument();
    expect(section("class").queryByText("Sell portals")).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Class"), "all");
    expect(section("class").getByText("Sell portals")).toBeInTheDocument();
  });

  it("saves a picked class as yours, shared with the World Map", async () => {
    savePlayer(20, "mage");
    renderAt("/wow-forever/gold");
    expect(screen.getByLabelText("Class")).toHaveValue("mage");
    await userEvent.selectOptions(screen.getByLabelText("Class"), "warlock");
    expect(section("class").getByText("Summon players for tips")).toBeInTheDocument();
    expect(section("class").queryByText("Sell portals")).not.toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(PLAYER_SETTINGS_STORAGE_KEY) ?? "{}");
    expect(saved).toMatchObject({ classId: "warlock", level: 20 });
  });

  it("marks Forever-only and unknown tips", () => {
    savePlayer(25, "mage");
    renderAt("/wow-forever/gold");
    const now = section("now");
    expect(now.getByText("Unconfirmed")).toBeInTheDocument();
  });

  it("saves the checklist under its own key", async () => {
    renderAt("/wow-forever/gold");
    await userEvent.click(section("dont").getByLabelText(/Don't buy gold/));
    expect(section("dont").getByText(`1 of ${GOLD_DONT_DO.length} done`)).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(GOLD_CHECKLIST_STORAGE_KEY) ?? "[]")).toEqual(["no-buying-gold"]);
  });

  it("has well-formed data", () => {
    const ids = [
      ...BAND_TIPS.flatMap((b) => [...b.top, ...b.more]),
      ...CLASS_GOLD_TIPS.flatMap((c) => c.tips),
      ...SELL_ITEMS,
      ...VENDOR_ITEMS,
    ].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of BAND_TIPS) expect(b.top).toHaveLength(3);
    expect(new Set(CLASS_GOLD_TIPS.map((c) => c.classId))).toEqual(new Set(WOW_CLASSES.map((c) => c.id)));
    // No prices before launch.
    const text = JSON.stringify([BAND_TIPS, CLASS_GOLD_TIPS, SELL_ITEMS, VENDOR_ITEMS, GOLD_DONT_DO]);
    expect(text).not.toMatch(/\d+\s*(g|gold|s|silver)\b/i);
  });
});

describe("Making gold farm icons", () => {
  it("shows an icon before the cloth and skin a farm drops", () => {
    savePlayer(58, "warlock");
    renderAt("/wow-forever/gold");
    expect(screen.getAllByTestId("game-icon").length).toBeGreaterThan(0);
    expect(iconSources().some((s) => s.includes(`/${itemIconFile(14047)}.webp`))).toBe(true);
  });
});
