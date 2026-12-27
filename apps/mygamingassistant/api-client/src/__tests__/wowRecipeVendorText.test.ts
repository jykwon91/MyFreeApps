import { describe, expect, it } from "vitest";
import { loadCraftingData } from "../wow/crafting/loadCraftingData";
import { itemCountsText, specQuestParts, specQuestsFor, specQuestText } from "../wow/crafting/specQuests";
import { CRAFTING_SPECS } from "../wow/data/professions/crafting/craftingSpecs";
import { RECIPE_VENDOR_TEXT } from "../wow/data/recipeVendors/recipeVendorText";
import { buyLineDetail, otherFactionName, setLocationText, vendorFactionLabel } from "../wow/lib/recipeVendors/vendorText";
import { FACTION } from "../wow/types/worldMap";

const SPOT = { subzone: "Trade District", zoneName: "Stormwind City", x: 53.14, y: 81.77 };

describe("buyLineDetail", () => {
  it("joins place, price and distance behind a dash", () => {
    expect(buyLineDetail(SPOT, 100, 350)).toBe("— Trade District, Stormwind City · 53.1, 81.8 · 1s · ~350 yd away");
  });

  it("leaves out a price and a distance it does not know", () => {
    expect(buyLineDetail(SPOT, null, null)).toBe("— Trade District, Stormwind City · 53.1, 81.8");
  });

  it("names just the zone when there is no subzone", () => {
    expect(buyLineDetail({ ...SPOT, subzone: "" }, null, null)).toBe("— Stormwind City · 53.1, 81.8");
  });
});

describe("the set-location sentence", () => {
  it("reads as the website's sentence, link included", () => {
    expect(setLocationText()).toBe("Set your location on the World Map to sort vendors by distance (as the crow flies).");
  });
});

describe("faction wording", () => {
  it("names the faction you cannot buy from", () => {
    expect(otherFactionName(FACTION.alliance)).toBe("Horde");
    expect(otherFactionName(FACTION.horde)).toBe("Alliance");
  });

  it("calls a vendor that serves both sides neutral", () => {
    expect(vendorFactionLabel(FACTION.neutral)).toBe(RECIPE_VENDOR_TEXT.neutral);
    expect(vendorFactionLabel(FACTION.horde)).toBe("Horde");
  });

  it("words the buttons and notes", () => {
    expect(RECIPE_VENDOR_TEXT.showOther(1, "Horde")).toBe("Show 1 Horde vendor");
    expect(RECIPE_VENDOR_TEXT.showOther(2, "Horde")).toBe("Show 2 Horde vendors");
    expect(RECIPE_VENDOR_TEXT.otherFactionOnly("Horde", ["A", "B"])).toBe("Horde vendor only: A, B.");
  });
});

describe("a specialization's Classic quests", () => {
  it("keeps the quests your faction can take, with their hand-in", async () => {
    const specs = CRAFTING_SPECS.blacksmithing!;
    const data = await loadCraftingData("blacksmithing");
    const quested = specs.choices.filter((c) => c.howTo.kind === "quests");
    expect(quested.length).toBeGreaterThan(0);
    for (const choice of quested) {
      const record = data.file.specs?.find((r) => r.spell === choice.spell);
      const quests = specQuestsFor(record, data.sources, FACTION.alliance);
      for (const quest of quests) {
        expect(["N", FACTION.alliance]).toContain(quest.quest.side);
        const parts = specQuestParts(quest, FACTION.alliance);
        expect(parts.title).toBe(`“${quest.quest.title}”`);
        expect(parts.detail).toBe(`(skill ${quest.skill}, level ${quest.level})`);
        expect(specQuestText(quest, FACTION.alliance)).toBe(`Classic quest ${parts.title} ${parts.detail}${parts.from}.`);
        expect(itemCountsText(quest.items)).toBe(quest.items.map((i) => `${i.count} ${i.name}`).join(", "));
      }
    }
  });

  it("has none when the record is missing", async () => {
    const data = await loadCraftingData("blacksmithing");
    expect(specQuestsFor(undefined, data.sources, FACTION.alliance)).toEqual([]);
  });
});
