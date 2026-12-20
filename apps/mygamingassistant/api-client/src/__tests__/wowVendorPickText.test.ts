import { describe, expect, it } from "vitest";
import { VENDOR_TEXT } from "../wow/data/vendors/vendorPageConfig";
import { spotText } from "../wow/lib/vendors/spotText";
import { vendorCountText, vendorEmptyText, vendorPriceText, vendorWhy } from "../wow/lib/vendors/vendorPickText";
import type { VendorPick } from "../wow/types/vendors/vendorPick";

const GROUP = { id: "waist", label: "Waist", slots: ["waist"], note: null } as const;
const pick = (patch: Partial<Pick<VendorPick, "upgrade" | "pctOfBest">>): Pick<VendorPick, "upgrade" | "pctOfBest" | "group"> => ({ upgrade: null, pctOfBest: 75, group: GROUP, ...patch });

describe("why a vendor item is worth buying", () => {
  it("names the skill an item needs", () => {
    expect(vendorWhy(pick({ upgrade: { kind: "needs-skill", needs: "Needs Engineering 225" } }))).toEqual({ text: "Needs Engineering 225", over: null });
  });

  it("says nothing is worn in the slot", () => {
    expect(vendorWhy(pick({ upgrade: { kind: "slot-empty", needs: null } }))).toEqual({ text: "Waist: you have nothing there", over: null });
  });

  it("gives the verdict and the worn item it compares with", () => {
    const why = vendorWhy(pick({ upgrade: { kind: "verdict", verdict: { kind: "upgrade", pct: 12, statsOnly: false, bothHands: false }, equippedItemId: 7, equippedName: "Old Belt", needs: null } }));
    expect(why.text).toMatch(/^Upgrade .*over your$/);
    expect(why.over).toEqual({ itemId: 7, name: "Old Belt" });
  });

  it("falls back to how it ranks for the slot, and says so when nothing beats it", () => {
    expect(vendorWhy(pick({ pctOfBest: 75 })).text).toBe(VENDOR_TEXT.pctOfBest(75, "Waist"));
    expect(vendorWhy(pick({ pctOfBest: 100 })).text).toBe(VENDOR_TEXT.bestThere);
    expect(vendorWhy(pick({ upgrade: { kind: "cant-use" }, pctOfBest: 100 })).text).toBe(VENDOR_TEXT.bestThere);
  });
});

describe("a vendor item's price", () => {
  it("is the gold, silver and copper, or says the game files give none", () => {
    expect(vendorPriceText(15000)).toBe("1g 50s");
    expect(vendorPriceText(0)).toBe(VENDOR_TEXT.noPrice);
  });
});

describe("the count line", () => {
  it("counts items and vendors, and the weaker items left out", () => {
    expect(vendorCountText({ itemCount: 9, vendorCount: 4, hiddenCount: 85 })).toBe("9 items at 4 vendors · 85 weaker items not listed");
    expect(vendorCountText({ itemCount: 1, vendorCount: 1, hiddenCount: 1 })).toBe("1 item at 1 vendor · 1 weaker item not listed");
    expect(vendorCountText({ itemCount: 0, vendorCount: 0, hiddenCount: 0 })).toBe("0 items at 0 vendors");
  });

  it("explains an empty list by whether weaker items were left out", () => {
    expect(vendorEmptyText({ hiddenCount: 3 })).toBe(VENDOR_TEXT.none);
    expect(vendorEmptyText({ hiddenCount: 0 })).toBe(VENDOR_TEXT.noneAll);
  });
});

describe("a place", () => {
  it("is the subzone and zone with its map coordinates to one decimal", () => {
    expect(spotText({ subzone: "The Headland", zoneName: "Alterac Mountains", x: 39.44, y: 81.7 })).toBe("The Headland, Alterac Mountains · 39.4, 81.7");
    expect(spotText({ subzone: "", zoneName: "Stormwind City", x: 5, y: 6.25 })).toBe("Stormwind City · 5.0, 6.3");
  });
});
