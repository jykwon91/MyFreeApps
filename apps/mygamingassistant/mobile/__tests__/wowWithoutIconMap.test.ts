/**
 * The character, class, race, Hunter pet, Spellbook, Macros and Downrank screens and their shared code must not pull in the item-icon map or the item list:
 * each is tens of thousands of lines, too much to load just to draw an icon. Both throw here if anything does.
 */
import "@mygamingassistant/api-client/wow/hooks/useClassChanges";
import "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import "@mygamingassistant/api-client/wow/hooks/useRaces";
import { loadClassChangeCategory } from "@mygamingassistant/api-client/wow/lib/changes/loadClassChangeCategory";
import { loadDownrank } from "@mygamingassistant/api-client/wow/lib/downrank/loadDownrank";
import { loadHunterPets } from "@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets";
import { classIcon, iconUrl } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/data/icons/wowIcons.json", () => {
  throw new Error("wowIcons.json was loaded");
});
jest.mock("@mygamingassistant/api-client/wow/data/items/items.json", () => {
  throw new Error("items.json was loaded");
});

describe("the row 2 shared code", () => {
  it("opens the character, class, race, Hunter pet, Spellbook, Macros and Downrank screens' route files", () => {
    for (const file of [
      "../app/(app)/wow-forever/_layout",
      "../app/(app)/wow-forever/character/index",
      "../app/(app)/wow-forever/character/[slug]",
      "../app/(app)/wow-forever/classes/index",
      "../app/(app)/wow-forever/downrank",
      "../app/(app)/wow-forever/hunter-pets",
      "../app/(app)/wow-forever/macros",
      "../app/(app)/wow-forever/classes/[class]",
      "../app/(app)/wow-forever/races/index",
      "../app/(app)/wow-forever/races/[race]",
      "../app/(app)/wow-forever/spellbook/index",
      "../app/(app)/wow-forever/spellbook/[class]",
    ]) {
      expect(jest.requireActual<{ default: unknown }>(file).default).toBeInstanceOf(Function);
    }
  });

  it("draws file and class icons", () => {
    expect(iconUrl(classIcon("mage")!.fileDataId)).toMatch(/\/\d+\.webp$/);
  });

  it("loads a class's talent and spell changes, talents and spellbook", async () => {
    await expect(loadClassChangeCategory("talents")).resolves.not.toHaveLength(0);
    await expect(loadClassChangeCategory("spells")).resolves.not.toHaveLength(0);
    await expect(loadTalentClass("mage")).resolves.toBeDefined();
    await expect(loadSpellbookClass("mage")).resolves.toBeDefined();
  });

  it("loads the downrank calculator's spells", async () => {
    await expect(loadDownrank()).resolves.not.toHaveLength(0);
  });

  it("loads the races and the Hunter pets", async () => {
    await expect(loadRaces()).resolves.toBeDefined();
    await expect(loadHunterPets()).resolves.toBeDefined();
  });
});
