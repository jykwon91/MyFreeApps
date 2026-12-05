import { describe, expect, it, vi } from "vitest";
import { loadWowIconFile } from "../wow/data/icons/loadWowIconFile";
import { itemIcon, itemQuality, professionIcon, recipeIcon, spellIcon } from "../wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "../wow/types/icons/wowIconFile";

/** Made-up ids, so an answer can only have come from this file. 197 is Tailoring's SkillLine. */
const ICONS: WowIconFile = { source: "test", build: "1", items: { "10": [100, 4] }, spells: { "20": 200 }, files: [], skills: { "197": 300 } };

describe("looking icons up in a passed-in file", () => {
  it("finds an item's icon and quality", () => {
    expect(itemIcon(10, ICONS)).toEqual({ fileDataId: 100, quality: "epic" });
    expect(itemQuality(10, ICONS)).toBe("epic");
    expect(itemIcon(11, ICONS)).toBeNull();
  });

  it("finds spell and profession icons, and a recipe's by what it makes", () => {
    expect(spellIcon(20, ICONS)).toEqual({ fileDataId: 200, quality: null });
    expect(professionIcon("tailoring", ICONS)).toEqual({ fileDataId: 300, quality: null });
    expect(professionIcon("enchanting", ICONS)).toBeNull();
    expect(recipeIcon({ spell: 20 }, ICONS)).toEqual({ fileDataId: 200, quality: null });
    expect(recipeIcon({ spell: 20, creates: { id: 10, name: "Robe", count: 1, quality: 4 } }, ICONS)?.fileDataId).toBe(100);
  });
});

describe("loading the icon map on demand", () => {
  it("forgets a failed load, then loads it once", async () => {
    let fail = true;
    vi.doMock("../wow/data/icons/wowIcons.json", () => ({
      get default() {
        if (fail) throw new Error("no file");
        return ICONS;
      },
    }));
    await expect(loadWowIconFile()).rejects.toThrow("no file");
    fail = false;
    const first = loadWowIconFile();
    await expect(first).resolves.toBe(ICONS);
    expect(loadWowIconFile()).toBe(first);
    vi.doUnmock("../wow/data/icons/wowIcons.json");
  });
});
