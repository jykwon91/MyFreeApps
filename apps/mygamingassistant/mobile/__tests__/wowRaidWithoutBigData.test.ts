/**
 * The raid routes load without reading any of the WoW game data files: the raid page is read from the server and needs none of them, so nothing is
 * read by importing the screens (or the WoW layout and menu they sit beside). Every JSON file over 20 KB under the api-client's WoW data folder throws
 * here; the small ones (the footer's game build and date, the provenance tags) are part of every WoW screen.
 */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
const DATA = join(__dirname, "../../api-client/src/wow/data");

function jsonFiles(dir: string): string[] {
  return readdirSync(join(DATA, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) return jsonFiles(path);
    return entry.name.endsWith(".json") ? [path] : [];
  });
}

const SMALL_FILE_BYTES = 20_000;
const FILES = jsonFiles("").filter((file) => statSync(join(DATA, file)).size > SMALL_FILE_BYTES);
for (const file of FILES) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the raid routes", () => {
  it("have data files to keep out, so the guard guards something", () => {
    expect(FILES.length).toBeGreaterThan(20);
  });

  it.each(["../app/(app)/wow-forever/raids/index", "../app/(app)/wow-forever/raids/[webId]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });
});
