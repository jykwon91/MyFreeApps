import { describe, expect, it } from "vitest";
import { auctionPriceTag } from "../wow/prices/auctionPriceTag";
import { mapPriceList } from "../wow/prices/auctionPrices";

const prices = mapPriceList({
  region: "us",
  server: "pvp",
  faction: "alliance",
  source_updated_at: "2026-12-07T09:00:00Z",
  fetched_at: "2026-12-07T09:00:00Z",
  columns: ["item_id", "market_value", "min_buyout", "quantity", "listings", "name"],
  items: [[2589, 120, 120, 40, 5, "Linen Cloth"]],
});

describe("a material's price tag", () => {
  it("is each for one", () => {
    expect(auctionPriceTag(prices, 2589, 1)).toEqual({ copper: 120, suffix: "each" });
  });

  it("is the total for several", () => {
    expect(auctionPriceTag(prices, 2589, 4)).toEqual({ copper: 480, suffix: "for 4" });
  });

  it("has no price for an item nobody sells, never 0", () => {
    expect(auctionPriceTag(prices, 1, 2).copper).toBeUndefined();
  });
});
