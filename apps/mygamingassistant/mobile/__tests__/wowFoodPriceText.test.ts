import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { mapPriceList } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { foodPriceLine, restoreAuctionText } from "../src/utils/foodPriceText";
import { auctionPriceText, materialsPriceText } from "../src/utils/priceText";
import { priceList } from "../test-support/wowPriceFixtures";

const NONE = "No auction price";

function prices(rows: readonly [number, number, string][]): AuctionPrices {
  return mapPriceList(priceList(rows));
}

const FOOD = { id: 1, name: "Stew", reagents: [{ id: 10, name: "Meat", count: 2 }, { id: 11, name: "Spice", count: 1 }] } as unknown as FoodRecord;

describe("the price line under a pick", () => {
  it("says what cooking and buying cost, in words a screen reader can say", () => {
    const line = foodPriceLine(FOOD, prices([[1, 5_000, "Stew"], [10, 1_000, "Meat"], [11, 500, "Spice"]]));
    expect(line.text).toBe(`Cook ${formatCost(2_500)} · Buy ${formatCost(5_000)}`);
    expect(line.spoken).toBe("Cook about 25 silver, Buy about 50 silver");
  });

  it("names the ingredients it left out of the cost, never counting them as free", () => {
    const line = foodPriceLine(FOOD, prices([[1, 5_000, "Stew"], [10, 1_000, "Meat"]]));
    expect(line.text).toBe(`Cook ${formatCost(2_000)} + 1 item with no auction price · Buy ${formatCost(5_000)}`);
  });

  it("says there is no price for what has none, never 0", () => {
    expect(foodPriceLine(FOOD, prices([])).text).toBe(`Cook ${NONE} · Buy ${NONE}`);
  });
});

describe("what the ingredients come to", () => {
  it("says at least when some have no price, and that none has one when none does", () => {
    expect(materialsPriceText({ total: 2_000, missing: ["Spice"], materials: 2 }).text).toBe(`at least ${formatCost(2_000)}`);
    expect(materialsPriceText({ total: 0, missing: ["Meat", "Spice"], materials: 2 }).text).toBe(NONE);
    expect(materialsPriceText({ total: 2_500, missing: [], materials: 2 }).text).toBe(formatCost(2_500));
  });

  it("reads a single price, or that there is none", () => {
    expect(auctionPriceText(undefined)).toEqual({ text: NONE, spoken: NONE });
    expect(auctionPriceText(5_000).spoken).toBe("about 50 silver");
  });

  it("labels a restore option's price as the auction house's, or says it has none", () => {
    expect(restoreAuctionText(5_000).text).toBe(`Auction house ${formatCost(5_000)}`);
    expect(restoreAuctionText(undefined).text).toBe("No auction price");
  });
});
