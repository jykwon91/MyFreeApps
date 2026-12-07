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
/** Room for data to grow with a patch, not for another feed to slip in. Raise it only with a page that reads the new data. */
const DATA_CEILING_BYTES = 1_640_000;

describe("the generated data the phone app ships", () => {
  it("follows the screens' lazy loads", () => {
    const read = ["changes/classic/talents.json", "changes/classic/spells.json", "races/races.json", "hunterPets/hunterPets.json", "hunterPets/classic/tamableBeasts.json", "spellbook/mage.json", "spellbook/classic/mage.json", "macros/macroNames.json", "downrank/spells.json", "downrank/classic/ranks.json", "icons/wowIcons.json"];
    expect(NAMES).toEqual(expect.arrayContaining(read));
  });

  it("leaves out the change feeds and item lists no screen reads", () => {
    const unread = ["changes/items.json", "changes/itemsNew.json", "changes/quests.json", "changes/zones.json", "items/items.json"];
    expect(NAMES.filter((name) => unread.includes(name))).toEqual([]);
  });

  it("stays under its size ceiling", () => {
    expect(DATA.reduce((total, path) => total + statSync(path).size, 0)).toBeLessThan(DATA_CEILING_BYTES);
  });
});
