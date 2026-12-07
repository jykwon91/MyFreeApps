import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { parseHistoryRange, writeHistoryRange } from "@mygamingassistant/api-client/wow/lib/serverStatus/historyRangeParam";
import { reportClientError } from "@platform/mobile";
import { File, Paths } from "expo-file-system";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import "../src/lib/store";
import { createFileStorage } from "../src/lib/wowPlatform/createFileStorage";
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
  it("fails loudly on what no screen uses yet", () => {
    const platform = getWowPlatform();
    expect(() => platform.dataFiles.items()).toThrow("no item data yet");
    expect(() => platform.randomUuid()).toThrow("no random ids yet");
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
