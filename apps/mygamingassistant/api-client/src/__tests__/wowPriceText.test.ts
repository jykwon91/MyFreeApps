import { describe, expect, it } from "vitest";
import { spokenCost, spokenPrice } from "../wow/prices/spokenPrice";
import { priceCreditText } from "../wow/prices/priceCreditText";
import { PRICE_STALE_HOURS } from "../wow/prices/priceFreshness";

const HOUR_MS = 3_600_000;
const NOW = Date.parse("2026-12-07T12:00:00Z");
const HOUSE = { server: "pvp", faction: "alliance" } as const;

function hoursBefore(hours: number, extraMs = 0): string {
  return new Date(NOW - hours * HOUR_MS - extraMs).toISOString();
}

describe("priceCreditText", () => {
  it("names the house, the region and how old Blizzard's snapshot is", () => {
    const { text, old } = priceCreditText(HOUSE, hoursBefore(3), true, NOW);
    expect(text).toBe("Prices from Blizzard (PvP · Alliance AH, US) · updated 3 hours ago");
    expect(old).toBe(false);
  });

  it("is not old at exactly the stale limit, and old one millisecond past it", () => {
    expect(priceCreditText(HOUSE, hoursBefore(PRICE_STALE_HOURS), true, NOW).old).toBe(false);
    expect(priceCreditText(HOUSE, hoursBefore(PRICE_STALE_HOURS, 1), true, NOW).old).toBe(true);
  });

  it("reads the age from the clock it is given", () => {
    const { text } = priceCreditText(HOUSE, hoursBefore(5), true, NOW);
    expect(text).toContain("updated 5 hours ago");
  });

  it("says there are no prices yet, and never old, when the house has no rows", () => {
    const none = priceCreditText(HOUSE, null, false, NOW);
    expect(none.text).toBe("No PvP · Alliance auction prices yet. They come from Blizzard's auction house and fill in within a few hours.");
    expect(none.old).toBe(false);
    expect(priceCreditText(HOUSE, hoursBefore(1), false, NOW).text).toBe(none.text);
    expect(priceCreditText(HOUSE, null, true, NOW).text).toBe(none.text);
  });
});

describe("spokenPrice", () => {
  it("speaks each unit out so a screen reader doesn't read letters", () => {
    expect(spokenPrice(12005)).toBe("1 gold 20 silver 5 copper");
    expect(spokenPrice(50)).toBe("50 copper");
    expect(spokenPrice(10000)).toBe("1 gold");
    expect(spokenPrice(0)).toBe("0 copper");
  });

  it("speaks an expected cost as 'about', rounded like the written cost", () => {
    expect(spokenCost(12005)).toBe("about 1 gold 20 silver");
    expect(spokenCost(75)).toBe("about 75 copper");
  });
});
