import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { parseHistoryRange, writeHistoryRange } from "@mygamingassistant/api-client/wow/lib/serverStatus/historyRangeParam";
import { reportClientError } from "@platform/mobile";
import { File, Paths } from "expo-file-system";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import "../src/lib/store";
import { ASK_WALK_DEADLINE_MS } from "../src/constants/wowPlatform";
import { createFileStorage } from "../src/lib/wowPlatform/createFileStorage";
import { loadWalkFile } from "../src/lib/wowPlatform/loadWalkFile";
import { registerToastSink } from "../src/lib/wowPlatform/phoneToastSink";
import { formatOutageSpan } from "../src/utils/formatOutageSpan";
import { routeParamsPatch, toSearchParams } from "../src/utils/routeSearchParams";
import { serverStatusMenuLine } from "../src/utils/serverStatusMenuLine";
import { liveStatus } from "../test-support/wowStatusFixtures";

jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@platform/mobile", () => ({ ...jest.requireActual("@platform/mobile"), reportClientError: jest.fn() }));

beforeEach(() => {
  resetFakeFiles();
  jest.mocked(reportClientError).mockClear();
});

describe("the WoW settings saved on the phone", () => {
  it("are still there for the next launch, under the same keys", () => {
    createFileStorage("settings.json").write("mga.wowForever.serverStatus.region.v1", '"eu"');
    const nextLaunch = createFileStorage("settings.json");
    expect(nextLaunch.read("mga.wowForever.serverStatus.region.v1")).toBe('"eu"');
    nextLaunch.remove("mga.wowForever.serverStatus.region.v1");
    expect(createFileStorage("settings.json").read("mga.wowForever.serverStatus.region.v1")).toBeNull();
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it("read as empty, and say so to the server, when the file can't be read", () => {
    new File(Paths.document, "settings.json").writeSync("not json");
    expect(createFileStorage("settings.json").read("key")).toBeNull();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_storage_read_failed" }));
  });

  it("keep a file that can't be read aside, once, so the first save doesn't overwrite it", () => {
    new File(Paths.document, "settings.json").writeSync("{ truncated");
    const storage = createFileStorage("settings.json");
    expect(storage.read("key")).toBeNull();
    expect(new File(Paths.document, "settings.json").exists).toBe(false);
    expect(new File(Paths.document, "settings.json.unreadable").textSync()).toBe("{ truncated");
    storage.write("key", "value");
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(new File(Paths.document, "settings.json.unreadable").textSync()).toBe("{ truncated");
    expect(createFileStorage("settings.json").read("key")).toBe("value");
  });

  it("still read as empty, and report both problems, when the unreadable file can't be moved aside", () => {
    new File(Paths.document, "settings.json").writeSync("{ truncated");
    const move = jest.spyOn(File.prototype, "moveSync").mockImplementation(() => {
      throw new Error("locked");
    });
    const storage = createFileStorage("settings.json");
    expect(storage.read("key")).toBeNull();
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_storage_read_failed" }));
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_storage_set_aside_failed" }));
    // Nothing is saved this session, so the file that couldn't be set aside is never overwritten.
    storage.write("key", "value");
    expect(storage.read("key")).toBe("value");
    expect(new File(Paths.document, "settings.json").textSync()).toBe("{ truncated");
    move.mockRestore();
  });

  it("name the store that failed to save, and tell the screen, when a store is given its own label", () => {
    const onWriteFailed = jest.fn();
    const write = jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    createFileStorage("prefs.json", undefined, { onWriteFailed, label: "pins", code: "board_prefs" }).write("key", "value");
    write.mockRestore();
    expect(onWriteFailed).toHaveBeenCalledTimes(1);
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "board_prefs_write_failed", description: "Couldn't save the pins for next time" }));
  });

  it("never replaces a file set aside earlier", () => {
    new File(Paths.document, "settings.json.unreadable").writeSync("first");
    new File(Paths.document, "settings.json").writeSync("second");
    createFileStorage("settings.json").read("key");
    expect(new File(Paths.document, "settings.json.unreadable").textSync()).toBe("first");
    expect(new File(Paths.document, "settings.json").exists).toBe(false);
  });

  it("read the complete temporary file when a crash came between deleting the old file and moving the new one in", () => {
    new File(Paths.document, "settings.json.tmp").writeSync('{"a":"1"}');
    const storage = createFileStorage("settings.json");
    expect(storage.read("a")).toBe("1");
    expect(reportClientError).not.toHaveBeenCalled();
    storage.write("b", "2");
    expect(createFileStorage("settings.json").read("a")).toBe("1");
  });

  it("read the complete temporary file when the saved file can't be read, setting only the saved one aside", () => {
    new File(Paths.document, "settings.json").writeSync("{ truncated");
    new File(Paths.document, "settings.json.tmp").writeSync('{"a":"1"}');
    const storage = createFileStorage("settings.json");
    expect(storage.read("a")).toBe("1");
    expect(new File(Paths.document, "settings.json.unreadable").textSync()).toBe("{ truncated");
    expect(new File(Paths.document, "settings.json.tmp").exists).toBe(true);
    storage.write("b", "2");
    const next = createFileStorage("settings.json");
    expect([next.read("a"), next.read("b")]).toEqual(["1", "2"]);
  });

  it("set both files aside when neither can be read", () => {
    new File(Paths.document, "settings.json").writeSync("{ one");
    new File(Paths.document, "settings.json.tmp").writeSync("{ two");
    expect(createFileStorage("settings.json").read("a")).toBeNull();
    const kept = [new File(Paths.document, "settings.json.unreadable")].filter((f) => f.exists).map((f) => f.textSync());
    expect(kept).toEqual(["{ one"]);
    expect(new File(Paths.document, "settings.json.tmp").exists).toBe(false);
  });

  it("set a truncated temporary file aside too, when there is no saved file", () => {
    new File(Paths.document, "settings.json.tmp").writeSync("{ trunc");
    expect(createFileStorage("settings.json").read("a")).toBeNull();
    expect(new File(Paths.document, "settings.json.unreadable").textSync()).toBe("{ trunc");
  });

  it("write a temporary file and move it over the saved one, so a crash mid-write leaves the old file whole", () => {
    const storage = createFileStorage("settings.json");
    storage.write("a", "1");
    const written: string[] = [];
    const write = jest.spyOn(File.prototype, "writeSync").mockImplementation(function (this: File) {
      written.push(this.uri);
      throw new Error("process died halfway");
    });
    storage.write("b", "2");
    write.mockRestore();
    expect(written).toEqual([expect.stringMatching(/settings\.json\.tmp$/)]);
    expect(new File(Paths.document, "settings.json").textSync()).toBe('{"a":"1"}');
    expect(createFileStorage("settings.json").read("a")).toBe("1");
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_storage_write_failed" }));
  });

  it("leave no temporary file behind after a save", () => {
    createFileStorage("settings.json").write("a", "1");
    expect(new File(Paths.document, "settings.json.tmp").exists).toBe(false);
  });

  it("keep every saved tick across a new storage instance, as an app update does", () => {
    const key = "mga.wowForever.library.checklist.v1";
    createFileStorage("settings.json").write(key, "[\"1\",\"2\"]");
    expect(createFileStorage("settings.json").read(key)).toBe('["1","2"]');
  });

  it("last until the app closes, and say so to the server, when they can't be written", () => {
    const write = jest.spyOn(File.prototype, "writeSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    const storage = createFileStorage("settings.json");
    expect(() => storage.write("key", "value")).not.toThrow();
    expect(storage.read("key")).toBe("value");
    expect(reportClientError).toHaveBeenCalledWith(expect.objectContaining({ code: "wow_storage_write_failed" }));
    write.mockRestore();
  });
});

describe("the phone's WoW platform", () => {
  it("fetches its walk graphs from the website, and fails loudly on what no screen uses yet", () => {
    const platform = getWowPlatform();
    expect(platform.dataFiles.walkGraph).toBe(loadWalkFile);
    expect(platform.dataFiles.walkGraphDeadlineMs).toBe(ASK_WALK_DEADLINE_MS);
    expect(() => platform.preloadImage("https://example.org/a.png")).toThrow("no picture preloading yet");
  });

  it("has no toast to send a message to until the bridge is mounted, and fails loudly", () => {
    const platform = getWowPlatform();
    expect(() => platform.toast.success("hi")).toThrow("no bridge");
    expect(() => platform.toast.error("hi")).toThrow("no bridge");
  });

  it("sends messages to the bridge's toast while it is mounted, and throws again once it is gone", () => {
    const showToast = jest.fn();
    const unregister = registerToastSink(showToast);
    getWowPlatform().toast.success("Done");
    getWowPlatform().toast.error("Failed");
    expect(showToast).toHaveBeenNthCalledWith(1, "Done", "success");
    expect(showToast).toHaveBeenNthCalledWith(2, "Failed", "error");
    unregister();
    expect(() => getWowPlatform().toast.success("hi")).toThrow("no bridge");
  });

  it("keeps a newer bridge when an older one is taken down late", () => {
    const older = jest.fn();
    const newer = jest.fn();
    const unregisterOlder = registerToastSink(older);
    const unregisterNewer = registerToastSink(newer);
    unregisterOlder();
    getWowPlatform().toast.success("Done");
    expect(newer).toHaveBeenCalledWith("Done", "success");
    unregisterNewer();
  });
});

describe("the page query on the phone", () => {
  it("reads route parameters and writes the change back, dropping what was removed", () => {
    const params = toSearchParams({ range: "7d" });
    expect(parseHistoryRange(params)).toBe("7d");
    expect(routeParamsPatch(params, writeHistoryRange(params, "24h"))).toEqual({ range: undefined });
    expect(routeParamsPatch(new URLSearchParams(), writeHistoryRange(new URLSearchParams(), "7d"))).toEqual({ range: "7d" });
  });
});

describe("the menu's server status line", () => {
  it.each([
    [0, "All servers online · Americas"],
    [1, "1 of 4 servers offline · Americas"],
    [4, "All servers offline · Americas"],
  ])("with %i offline", (offline, line) => {
    expect(serverStatusMenuLine(liveStatus(offline).rulesets, "Americas")).toBe(line);
  });

  it("never calls an empty list online", () => {
    expect(serverStatusMenuLine([], "Americas")).toBe("No servers listed for Americas");
  });
});

describe("an outage's times", () => {
  const start = Date.parse("2026-11-07T14:05:00Z");
  const plain = (text: string) => text.replace(/\s/g, " ");

  it("names the end's date only when it is another day", () => {
    expect(plain(formatOutageSpan({ start, end: Date.parse("2026-11-07T15:10:00Z") }, "UTC"))).toBe("Sat, Nov 7, 2:05 PM → 3:10 PM");
    expect(plain(formatOutageSpan({ start, end: Date.parse("2026-11-08T01:00:00Z") }, "UTC"))).toBe("Sat, Nov 7, 2:05 PM → Sun, Nov 8, 1:00 AM");
  });

  it("says one still going is still down", () => {
    expect(plain(formatOutageSpan({ start, end: null }, "UTC"))).toBe("Sat, Nov 7, 2:05 PM → still down");
  });
});
