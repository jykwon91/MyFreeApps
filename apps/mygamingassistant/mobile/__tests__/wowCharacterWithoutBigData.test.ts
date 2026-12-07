/**
 * Every route file (expo-router opens them all at start-up) must load without the big data files behind a screen's sections: the
 * talent trees, the crafting recipe files and what hangs off them, the changes, quests, gear and reputation-reward data. Each loads
 * only when the section that reads it is opened. Every data file over 15 KB throws here if anything reaches it, however it got
 * there. The item-icon map and the item list have their own test (`wowWithoutIconMap`).
 */
import { readdirSync, statSync } from "fs";
import { join, relative } from "path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const APP_DIR = join(__dirname, "../app");
const DATA_DIR = join(__dirname, "../../api-client/src/wow/data");
const BIG_FILE_BYTES = 15_000;
const OWN_TEST = /^(icons|items)\//;
/** The Macros screen names its macros from this 17 KB list as it opens, and the Writs screen draws its cards from this 27 KB one (they show at once, before the prices); nothing else reads them. */
const READ_BY_ITS_SCREEN = new Set(["macros/macroNames.json", "professions/writs/writs.json"]);

const slashed = (path: string) => path.split("\\").join("/");

function bigJsonFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return bigJsonFiles(path);
    const name = slashed(relative(DATA_DIR, path));
    return entry.name.endsWith(".json") && statSync(path).size > BIG_FILE_BYTES && !OWN_TEST.test(name) && !READ_BY_ITS_SCREEN.has(name) ? [name] : [];
  });
}

const big = bigJsonFiles(DATA_DIR);
for (const name of big) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${name}`, () => {
    throw new Error(`${name} was loaded`);
  });
}

const ROUTES = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .map(slashed)
  .filter((path) => /\.tsx?$/.test(path))
  .map((path) => path.replace(/\.tsx?$/, ""));

describe("the route files", () => {
  it("find the big data files to keep out", () => {
    expect(big.length).toBeGreaterThan(20);
    expect(big).toEqual(expect.arrayContaining(["talents/warlock.json", "professions/crafting/tailoring.json", "character/recipeSpells.json"]));
  });

  it.each(ROUTES)("%s loads without any of them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(`../app/${route}`).default).toBeDefined();
  });
});
