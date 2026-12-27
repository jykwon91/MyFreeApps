import { describe, expect, it, vi } from "vitest";
import { NO_AUCTION_FILTERS } from "../wow/data/auctionHouse/noAuctionFilters";
import { LOAD_STATUS } from "../wow/data/loadStatus";
import { auctionDataFailure } from "../wow/lib/auctionHouse/auctionDataFailure";
import type { AuctionFilters } from "../wow/types/auctionHouse/auctionFilters";

const retryGear = vi.fn();
const retryPicks = vi.fn();
const retryCategories = vi.fn();
const failedWith = (retry: () => void) => ({ status: LOAD_STATUS.error, retry, retrying: true }) as const;
const loading = { status: LOAD_STATUS.loading } as const;
const data = { gear: failedWith(retryGear), bis: failedWith(retryPicks), categories: failedWith(retryCategories) };
const on = (patch: Partial<AuctionFilters>): AuctionFilters => ({ ...NO_AUCTION_FILTERS, ...patch });

describe("which failed load an Auction house filter reports", () => {
  it("is none when no filter that needs the failed data is on", () => {
    expect(auctionDataFailure(on({ query: "linen", qualities: ["rare"] }), data)).toBeNull();
  });

  it("is none while the data a filter needs is still loading", () => {
    expect(auctionDataFailure(on({ slot: "head" }), { gear: loading, bis: loading, categories: loading })).toBeNull();
  });

  it("names the gear list for a gear filter, with its retry state", () => {
    expect(auctionDataFailure(on({ slot: "head" }), data)).toEqual({ message: "Couldn't load the gear list.", retry: retryGear, retrying: true });
  });

  it("names the gear list for the top picks, which read it too", () => {
    expect(auctionDataFailure(on({ bis: "any" }), { ...data, gear: loading })).toEqual({ message: "Couldn't load the gear list.", retry: retryPicks, retrying: true });
  });

  it("names the categories for a category filter", () => {
    expect(auctionDataFailure(on({ category: "consumable" }), data)).toEqual({ message: "Couldn't load the item categories.", retry: retryCategories, retrying: true });
  });

  it("reports the gear list's retry first when the gear list and the top picks both failed", () => {
    expect(auctionDataFailure(on({ bis: "any" }), data)?.retry).toBe(retryGear);
  });

  it("reports the gear first when a gear and a category filter are both on and both failed", () => {
    expect(auctionDataFailure(on({ slot: "head", category: "consumable" }), data)?.retry).toBe(retryGear);
  });

  it("reports the category when only it failed", () => {
    expect(auctionDataFailure(on({ slot: "head", category: "consumable" }), { gear: loading, bis: loading, categories: failedWith(retryCategories) })?.retry).toBe(retryCategories);
  });
});
