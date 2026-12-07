import type { PriceArchive } from "@mygamingassistant/api-client/wow/types/platform/priceArchive";
import { fakeFiles, resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { File } from "expo-file-system";
import { SAVED_PRICES_MAX_CHARS } from "../src/constants/wowPrices";
import { parseSavedPrices } from "../src/utils/parseSavedPrices";
import { isNewerSnapshot } from "../src/utils/isNewerSnapshot";
import { appBuildId } from "../src/utils/appBuildId";
import { bigPriceList, EARLY, LATER, priceList } from "../test-support/wowPriceFixtures";

jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));

const ALLIANCE = { server: "pvp", faction: "alliance" } as const;
const HORDE = { server: "pvp", faction: "horde" } as const;
const SWORD = priceList([[2589, 100, "Linen Cloth"]], EARLY);
const writes = jest.spyOn(File.prototype, "writeSync");

/** The archive as a freshly started app has it: nothing in memory, only what the files hold. */
function launch(): { archive: PriceArchive; reported: jest.Mock } {
  let launched: { archive: PriceArchive; reported: jest.Mock } | undefined;
  jest.isolateModules(() => {
    const { savedPrices } = jest.requireActual<typeof import("../src/lib/savedPrices")>("../src/lib/savedPrices");
    const { reportClientError } = jest.requireMock<{ reportClientError: jest.Mock }>("@platform/mobile");
    launched = { archive: savedPrices, reported: reportClientError };
  });
  if (!launched) throw new Error("not launched");
  return launched;
}

beforeEach(() => {
  resetFakeFiles();
  writes.mockClear();
});

describe("the saved prices", () => {
  it("are nothing before anything is saved", () => {
    expect(launch().archive.read(ALLIANCE)).toBeNull();
  });

  it("come back after the app restarts, and are the same object on every read", () => {
    launch().archive.save(ALLIANCE, SWORD);
    const { archive } = launch();
    const first = archive.read(ALLIANCE);
    expect(first).toEqual(SWORD);
    expect(archive.read(ALLIANCE)).toBe(first);
  });

  it("hand back the very answer that was saved, so a list's rows share one mapped set", () => {
    const { archive } = launch();
    archive.save(ALLIANCE, SWORD);
    expect(archive.read(ALLIANCE)).toBe(SWORD);
  });

  it("point at the live answer when it is the snapshot already saved, with no second copy and no write", () => {
    launch().archive.save(ALLIANCE, SWORD);
    const { archive } = launch();
    const parsedFromFile = archive.read(ALLIANCE);
    writes.mockClear();
    const live = { ...SWORD };
    archive.save(ALLIANCE, live);
    expect(archive.read(ALLIANCE)).toBe(live);
    expect(archive.read(ALLIANCE)).not.toBe(parsedFromFile);
    expect(writes).not.toHaveBeenCalled();
  });

  it("are one plain file holding the entry, not a map of keys", () => {
    launch().archive.save(ALLIANCE, SWORD);
    const text = new File("cache:", "wow-saved-prices-pvp-alliance.json").textSync();
    expect(JSON.parse(text)).toMatchObject({ version: 1, response: { source_updated_at: EARLY } });
  });

  it("keep one file per house, in the cache folder", () => {
    const { archive } = launch();
    archive.save(ALLIANCE, SWORD);
    archive.save(HORDE, priceList([[2589, 999, "Linen Cloth"]], EARLY, "horde"));
    const files = fakeFiles().filter((file) => file.includes("wow-saved-prices"));
    expect(files).toHaveLength(2);
    expect(files.every((file) => file.startsWith("cache:"))).toBe(true);
    expect(launch().archive.read(HORDE)?.items[0][1]).toBe(999);
    expect(launch().archive.read(ALLIANCE)?.items[0][1]).toBe(100);
  });

  it("are written once per Blizzard snapshot, however often the same answer is offered", () => {
    const { archive } = launch();
    for (let row = 0; row < 50; row += 1) archive.save(ALLIANCE, SWORD);
    expect(writes).toHaveBeenCalledTimes(1);
    archive.save(ALLIANCE, priceList([[2589, 120, "Linen Cloth"]], LATER));
    expect(writes).toHaveBeenCalledTimes(2);
    expect(archive.read(ALLIANCE)?.items[0][1]).toBe(120);
  });

  it("are not written again by a restarted app that gets the snapshot it already holds", () => {
    launch().archive.save(ALLIANCE, SWORD);
    writes.mockClear();
    launch().archive.save(ALLIANCE, { ...SWORD });
    expect(writes).not.toHaveBeenCalled();
  });

  it("are not replaced by an older snapshot served late", () => {
    const { archive } = launch();
    archive.save(ALLIANCE, priceList([[2589, 120, "Linen Cloth"]], LATER));
    archive.save(ALLIANCE, SWORD);
    expect(archive.read(ALLIANCE)?.source_updated_at).toBe(LATER);
    expect(writes).toHaveBeenCalledTimes(1);
  });

  it("are not kept for an answer with no snapshot time", () => {
    const { archive } = launch();
    archive.save(ALLIANCE, priceList([]));
    expect(writes).not.toHaveBeenCalled();
  });
});

describe("a real house's size", () => {
  it("is kept: 9,100 items is about what Blizzard sends, and the limit is twice that", () => {
    const real = bigPriceList(9_100);
    expect(JSON.stringify(real).length).toBeGreaterThan(350_000);
    const { archive, reported } = launch();
    archive.save(ALLIANCE, real);
    expect(archive.read(ALLIANCE)).toBe(real);
    expect(reported).not.toHaveBeenCalled();
  });

  it("is not kept past the limit, with the older answer left in place, and is reported once", () => {
    const { archive, reported } = launch();
    archive.save(ALLIANCE, SWORD);
    writes.mockClear();
    const huge = bigPriceList(20_000, LATER);
    expect(JSON.stringify(huge).length).toBeGreaterThan(SAVED_PRICES_MAX_CHARS);
    archive.save(ALLIANCE, huge);
    archive.save(ALLIANCE, huge);
    archive.save(ALLIANCE, huge);
    expect(writes).not.toHaveBeenCalled();
    expect(archive.read(ALLIANCE)).toBe(SWORD);
    expect(reported).toHaveBeenCalledTimes(1);
    expect(reported).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_prices_too_big_to_save" }));
  });
});

describe("the saved text", () => {
  const build = appBuildId();
  const entry = (patch: Record<string, unknown> = {}) => JSON.stringify({ version: 1, build, response: SWORD, ...patch });

  it("reads back what was saved", () => {
    expect(parseSavedPrices(entry(), build, ALLIANCE)).toEqual({ version: 1, build, response: SWORD });
  });

  it.each([
    ["nothing", null],
    ["not JSON", "{"],
    ["another version", entry({ version: 2 })],
    ["another build", entry({ build: "9.9.9+1" })],
    ["another house's answer", entry({ response: priceList([[1, 1, "x"]], EARLY, "horde") })],
    ["items that aren't a list", entry({ response: { ...SWORD, items: null } })],
    ["columns that aren't a list", entry({ response: { ...SWORD, columns: "item_id" } })],
  ])("refuses %s", (_name, text) => {
    expect(parseSavedPrices(text, build, ALLIANCE)).toBeNull();
  });
});

describe("which snapshot is worth keeping", () => {
  it.each([
    [LATER, EARLY, true],
    [LATER, null, true],
    [EARLY, LATER, false],
    [EARLY, EARLY, false],
    [null, EARLY, false],
    ["not a time", EARLY, true],
  ])("%s over %s: %s", (incoming, kept, worth) => {
    expect(isNewerSnapshot(incoming, kept)).toBe(worth);
  });
});
