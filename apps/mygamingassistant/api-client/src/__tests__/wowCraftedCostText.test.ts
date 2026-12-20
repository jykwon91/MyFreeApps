import { describe, expect, it } from "vitest";
import { cappedBody, cappedTitle } from "../wow/gathering/cappedText";
import { materialsSumText, notCountedText } from "../wow/lib/itemPages/craftedPriceText";
import { specNameMap } from "../wow/crafting/specNameMap";
import type { MaterialsCost } from "../wow/types/materialsCost";
import type { CraftingFile } from "../wow/types/crafting";

const cost = (total: number, missing: string[], materials: number): MaterialsCost => ({ total, missing, materials });

describe("materialsSumText", () => {
  it("sums when every material is priced", () => {
    expect(materialsSumText(cost(100, [], 2))).toBe("~1s");
  });

  it("says 'at least' when a material has no price", () => {
    expect(materialsSumText(cost(100, ["Silk"], 2))).toBe("at least ~1s");
  });

  it("is null when no material has a price: 0 would read as free", () => {
    expect(materialsSumText(cost(0, ["Silk", "Thread"], 2))).toBeNull();
  });
});

describe("notCountedText", () => {
  it("names what the sum leaves out", () => {
    expect(notCountedText(cost(100, ["Silk", "Thread"], 3))).toBe("Not the full cost. Not counted, no auction price: Silk, Thread");
  });

  it("says nothing when every material is counted, or none is", () => {
    expect(notCountedText(cost(100, [], 2))).toBeNull();
    expect(notCountedText(cost(0, ["Silk"], 1))).toBeNull();
  });
});

describe("the capped banner's words", () => {
  it("names the cap and the rank to train", () => {
    expect(cappedTitle(75)).toBe("You're capped at 75.");
    expect(cappedBody("Journeyman", "Magar", "Orgrimmar")).toBe("Train Journeyman at Magar (Orgrimmar); the Junior trainer can't teach it.");
  });
});

describe("specNameMap", () => {
  it("maps a specialization's spell to its name, and is empty without specs", () => {
    const file = { specs: [{ spell: 9788, name: "Armorsmith" }] } as unknown as Pick<CraftingFile, "specs">;
    expect(specNameMap(file).get(9788)).toBe("Armorsmith");
    expect(specNameMap({}).size).toBe(0);
  });
});
