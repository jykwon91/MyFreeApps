/**
 * The class, race and Hunter pet screens' shared code must not pull in the item-icon map or the item list:
 * each is tens of thousands of lines, too much to load just to draw an icon. Both throw here if anything does.
 */
import "@mygamingassistant/api-client/wow/hooks/useClassChanges";
import "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import "@mygamingassistant/api-client/wow/hooks/useRaces";
import { loadClassChangeCategory } from "@mygamingassistant/api-client/wow/lib/changes/loadClassChangeCategory";
import { loadHunterPets } from "@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets";
import { classIcon, iconUrl } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";

jest.mock("@mygamingassistant/api-client/wow/data/icons/wowIcons.json", () => {
  throw new Error("wowIcons.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/items/items.json", () => {
  throw new Error("items.json was loaded");
});

describe("the row 2 shared code", () => {
  it("draws file and class icons", () => {
    expect(iconUrl(classIcon("mage")!.fileDataId)).toMatch(/\/\d+\.webp$/);
  });

  it("loads a class's talent and spell changes, talents and spellbook", async () => {
    await expect(loadClassChangeCategory("talents")).resolves.not.toHaveLength(0);
    await expect(loadClassChangeCategory("spells")).resolves.not.toHaveLength(0);
    await expect(loadTalentClass("mage")).resolves.toBeDefined();
    await expect(loadSpellbookClass("mage")).resolves.toBeDefined();
  });

  it("loads the races and the Hunter pets", async () => {
    await expect(loadRaces()).resolves.toBeDefined();
    await expect(loadHunterPets()).resolves.toBeDefined();
  });
});
