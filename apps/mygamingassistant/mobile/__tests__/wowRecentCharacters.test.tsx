/** The names looked up before are one list for every screen: on the phone the hub stays mounted under the sheet. */
import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { useRecentCharacters } from "@mygamingassistant/api-client/wow/hooks/useRecentCharacters";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { parseRecentCharacters } from "@mygamingassistant/api-client/wow/lib/character/recentCharacters";
import { act, renderHook } from "@testing-library/react-native";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import "../src/lib/store";

jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const stored = () => readStored(RECENT_CHARACTERS_STORAGE_KEY, parseRecentCharacters, []);

beforeEach(() => {
  resetFakeFiles();
  writeStored(RECENT_CHARACTERS_STORAGE_KEY, []);
});

describe("the characters looked up before", () => {
  it("reach a screen that was already mounted when another one remembers a name", async () => {
    const hub = await renderHook(() => useRecentCharacters());
    const sheet = await renderHook(() => useRecentCharacters());

    await act(async () => sheet.result.current[1]("test-character"));

    expect(sheet.result.current[0]).toEqual(["test-character"]);
    expect(hub.result.current[0]).toEqual(["test-character"]);
  });

  it("keep a name another screen saved when this one remembers its own", async () => {
    const hub = await renderHook(() => useRecentCharacters());
    const sheet = await renderHook(() => useRecentCharacters());

    await act(async () => sheet.result.current[1]("test-character"));
    await act(async () => hub.result.current[1]("ada-vale"));

    expect(stored()).toEqual(["ada-vale", "test-character"]);
    expect(sheet.result.current[0]).toEqual(["ada-vale", "test-character"]);
  });

  it("are read again before a write, so a list saved some other way isn't lost", async () => {
    const hub = await renderHook(() => useRecentCharacters());
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["ada-vale"]);

    await act(async () => hub.result.current[1]("test-character"));

    expect(stored()).toEqual(["test-character", "ada-vale"]);
  });
});
