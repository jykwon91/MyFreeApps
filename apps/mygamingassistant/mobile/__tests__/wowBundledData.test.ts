/**
 * Loading a file lazily keeps it out of memory, not out of the app: Metro bundles whatever any `import()` names.
 * So a loader map that lists files the phone never asks for still ships them.
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { bundledFiles } from "../test-support/bundledModules";

const APP_DIR = resolve(__dirname, "../app");
const DATA_DIR = resolve(__dirname, "../../api-client/src/wow/data");
const ROUTES = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path))
  .map((path) => join(APP_DIR, path));
const DATA = bundledFiles(ROUTES).filter((path) => path.startsWith(DATA_DIR) && path.endsWith(".json"));
const NAMES = DATA.map((path) => relative(DATA_DIR, path).split("\\").join("/"));
/** Room for data to grow with a patch, not for another feed to slip in. Raise it only with a page that reads the new data (the character sheet's talents, recipe colours and reputation groups took it from 1.64 MB to 1.95 MB; the item list and the 128 item page shards, 3.37 MB, took it to 5.4 MB; 5.25 MB measured before the Changes screen; its four item, quest and zone shards, 1.29 MB, and the item sheet it reaches, took it to 6.78 MB measured before the Writs screen; its writs.json, 27 KB, brought it to 6.81 MB; the Crates screen's crates.json, 8.7 KB (12 KB on disk), brought it to 6.82 MB; the Library screen's library.json, 7.3 KB (8 KB on disk), brought it to 6.826 MB; the Rares screen's rares.json, 9.8 KB (12 KB on disk), and rareSpawns.json, 62.8 KB (64 KB on disk), bring it to 6.898 MB measured now with 1.7 KB left, so the ceiling stayed; the Quests screens' questIndex.json 278,655 B (276 KB on disk), questSeen.json 85,291 B (84 KB), questRewardItems.json 68,505 B (68 KB), the 64 quest shards 1,623,248 B (1,744 KB on disk, one is read per quest page but Metro bundles all 64), zones.json 9,526 B, classicInteriors.json 14,239 B and classicDungeons.json 3,691 B, 2,083,155 B in all, bring it to 8.981 MB measured now (the Android and iOS Hermes bundles grew 1.88 MB), and the ceiling is that plus about 80 KB; the Dungeons screens raise it by what they measure; a route that reaches an item sheet adds the 250 KB recipe item file, never the seven crafting files). */
const DATA_CEILING_BYTES = 9_060_000;

describe("the generated data the phone app ships", () => {
  it("follows the screens' lazy loads", () => {
    const read = ["changes/classic/talents.json", "changes/classic/spells.json", "changes/items.json", "changes/itemsNew.json", "changes/quests.json", "changes/zones.json", "races/races.json", "hunterPets/hunterPets.json", "hunterPets/classic/tamableBeasts.json", "spellbook/mage.json", "spellbook/classic/mage.json", "macros/macroNames.json", "downrank/spells.json", "downrank/classic/ranks.json", "icons/wowIcons.json", "talents/warlock.json", "talents/classic/warlock.json", "character/recipeColors.json", "character/reputationGroups.json", "items/itemIndex.json", "items/otherItems.json", "items/classic/randomSuffixItems.json", "items/pages/00.json", "items/pages/63.json", "items/pages/classic/00.json", "items/pages/classic/63.json", "items/pages/classic/unseen.json", "professions/writs/writs.json", "professions/crates/crates.json", "library/library.json", "rares/rares.json", "rares/classic/rareSpawns.json", "quests/questIndex.json", "quests/questSeen.json", "quests/questRewardItems.json", "quests/classic/00.json", "quests/classic/63.json", "worldMap/zones.json", "worldMap/classic/classicDungeons.json"];
    expect(NAMES).toEqual(expect.arrayContaining(read));
  });

  it("leaves out the item lists no screen reads", () => {
    const unread = ["items/items.json", "professions/crafting/classic/sources.json", "professions/crafting/classic/trainerSkills.json", "professions/crafting/tailoring.json", "character/recipeSpells.json"];
    expect(NAMES.filter((name) => unread.includes(name))).toEqual([]);
  });

  it("stays under its size ceiling", () => {
    expect(DATA.reduce((total, path) => total + statSync(path).size, 0)).toBeLessThan(DATA_CEILING_BYTES);
  });
});
