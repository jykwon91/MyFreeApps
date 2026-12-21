import { RECENT_CHARACTERS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { CHARACTER_NOT_FOUND_MESSAGE } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { CHARACTER_TEST_IDS } from "../src/constants/wowCharacter";
import { DOWNRANK_TEST_IDS } from "../src/constants/wowDownrank";
import { discardSavedCharacterSheet } from "../src/lib/savedCharacterSheet";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const HUB = "/wow-forever/character";
const SHEET = `${HUB}/test-character`;
const ASK = "GET /wow/characters/test-character";
const ok = (data: unknown) => () => ({ status: 200, data });
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");

const saved = () => readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as Record<string, unknown>, {});
const overrides = () => readStored(PLAYER_OVERRIDES_STORAGE_KEY, (raw) => raw as string[], []);
const recent = () => readStored(RECENT_CHARACTERS_STORAGE_KEY, (raw) => raw as string[], []);

function savePlayer(patch: Record<string, unknown> = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 37, characterSlug: null, zoneId: null, position: null, ...patch });
}

const level = () => screen.getByLabelText(/^Level \(optional\)/);
const typeLevel = async (...texts: string[]) => {
  await fireEvent(level(), "focus");
  for (const text of texts) await fireEvent.changeText(level(), text);
};
const leaveLevel = () => fireEvent(level(), "blur");
const youCard = () => screen.getByTestId(CHARACTER_TEST_IDS.player);

beforeEach(() => {
  writeStored(RECENT_CHARACTERS_STORAGE_KEY, []);
  getWowPlatform().storage.remove(PLAYER_OVERRIDES_STORAGE_KEY);
  savePlayer();
  // An earlier test's saved sheet would stand in for a failed lookup.
  discardSavedCharacterSheet();
  store.dispatch(baseApi.util.resetApiState());
  announce.mockClear();
  serve({ [ASK]: ok(testCharacter()) });
});

describe("the hub's faction, class and level", () => {
  it("is on the hub with its intro, and saves a faction and a class at once, saying so", async () => {
    await renderApp(HUB);
    expect(within(youCard()).getByRole("header", { name: PLAYER_SETTINGS_COPY.title })).toBeTruthy();
    expect(within(youCard()).getByText(PLAYER_SETTINGS_COPY.intro)).toBeTruthy();
    await fireEvent.press(within(youCard()).getByRole("radio", { name: "Horde" }));
    expect(saved()).toMatchObject({ faction: FACTION.horde });
    // The radio says it is selected itself, so it is not announced as well.
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(within(youCard()).getByRole("button", { name: /^Class, / }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    expect(saved()).toMatchObject({ classId: "mage", faction: FACTION.horde });
    expect(announce).toHaveBeenCalledWith(PLAYER_SETTINGS_COPY.classSet("Mage"));
  });

  it("saves a level only once the field is left, so a 6 on the way to a 60 is never kept", async () => {
    await renderApp(HUB);
    await typeLevel("6");
    expect(saved()).toMatchObject({ level: 37 });
    await typeLevel("60");
    expect(saved()).toMatchObject({ level: 37 });
    await leaveLevel();
    expect(saved()).toMatchObject({ level: 60 });
    expect(announce).toHaveBeenCalledWith(PLAYER_SETTINGS_COPY.levelSet(60));
  });

  it("marks nothing as typed over for the selected character's own level, however it was reached", async () => {
    savePlayer({ characterSlug: "test-character" });
    await renderApp(HUB);
    await screen.findByText(CHARACTER_COPY.fromCharacter("Test Character"));
    await typeLevel("3", "37");
    await leaveLevel();
    expect(saved()).toMatchObject({ level: 37 });
    expect(overrides()).toEqual([]);
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") })).toBeNull();
  });

  it("saves an emptied level as not set", async () => {
    await renderApp(HUB);
    await typeLevel("");
    await leaveLevel();
    expect(saved()).toMatchObject({ level: null });
    expect(announce).toHaveBeenCalledWith(PLAYER_SETTINGS_COPY.levelSet(null));
  });

  it.each(["0", "61", "4.5", "x"])("keeps %s from being saved, says what a level is, and puts the saved one back", async (text) => {
    await renderApp(HUB);
    await typeLevel(text);
    expect(screen.getByText(PLAYER_SETTINGS_COPY.levelInvalid(60))).toBeTruthy();
    await leaveLevel();
    expect(saved()).toMatchObject({ level: 37 });
    expect(screen.queryByText(PLAYER_SETTINGS_COPY.levelInvalid(60))).toBeNull();
    expect(level().props.value).toBe("37");
  });

  it("saves a level that is typed when the screen goes away without the field being left", async () => {
    await renderApp(HUB);
    await typeLevel("45");
    expect(saved()).toMatchObject({ level: 37 });
    await act(async () => screen.unmount());
    expect(saved()).toMatchObject({ level: 45 });
  });

  it("offers going back to the selected character's values once typed over, and does so", async () => {
    savePlayer({ characterSlug: "test-character" });
    await renderApp(HUB);
    await screen.findByText(CHARACTER_COPY.fromCharacter("Test Character"));
    await typeLevel("20");
    await leaveLevel();
    expect(overrides()).toEqual(["level"]);
    expect(await screen.findByText(CHARACTER_COPY.changedFrom("Test Character"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") }));
    expect(saved()).toMatchObject({ level: 37, characterSlug: "test-character" });
    expect(overrides()).toEqual([]);
    expect(announce).toHaveBeenCalledWith(CHARACTER_COPY.resetDone("Test Character"));
    expect(screen.getByText(CHARACTER_COPY.fromCharacter("Test Character"))).toBeTruthy();
  });

  it("says nothing about the character's values until Blizzard has given them, only that they were typed over", async () => {
    serve({ [ASK]: () => ({ status: 502, data: { detail: "down" } }) });
    savePlayer({ characterSlug: "test-character" });
    await renderApp(HUB);
    await screen.findByTestId(CHARACTER_TEST_IDS.selected);
    expect(screen.queryByText(/^From /)).toBeNull();
    await act(async () => writeStored(PLAYER_OVERRIDES_STORAGE_KEY, ["level"]));
    expect(await screen.findByText(CHARACTER_COPY.changedFrom("Test Character"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") })).toBeNull();
  });

  it("says nothing about a character when none is selected", async () => {
    await renderApp(HUB);
    expect(screen.queryByText(/^From /)).toBeNull();
    expect(screen.queryByText(/You've changed these/)).toBeNull();
  });
});

describe("the downrank calculator's way back to the selected character", () => {
  it("clears the address back to the character's class and level, keeping Back where it was", async () => {
    savePlayer({ characterSlug: "test-character", faction: FACTION.horde });
    writeStored(PLAYER_OVERRIDES_STORAGE_KEY, ["faction"]);
    await renderApp("/wow-forever");
    await act(async () => router.push("/wow-forever/downrank?class=priest&lvl=20"));
    await screen.findByTestId(DOWNRANK_TEST_IDS.inputs);
    expect(await screen.findByText(CHARACTER_COPY.changedFrom("Test Character"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") }));
    expect(await screen.findByRole("button", { name: "Class, Warlock" })).toBeTruthy();
    // The address goes back to carrying nothing, so the saved player fills in again.
    expect(screen).toHaveSearchParams({});
    expect(screen.getByLabelText(/^Your level/).props.value).toBe("37");
    expect(screen.getByText(CHARACTER_COPY.fromCharacter("Test Character"))).toBeTruthy();
    // What was typed over on another page goes back too, and the page says nothing of a faction it doesn't have.
    expect(saved()).toMatchObject({ faction: FACTION.alliance, characterSlug: "test-character" });
    expect(overrides()).toEqual([]);
    expect(announce).toHaveBeenCalledWith(CHARACTER_COPY.resetDoneClassLevel("Test Character"));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("stopping the use of a character", () => {
  it("is on the hub's card, says what it keeps, and keeps the saved faction, class and level", async () => {
    savePlayer({ characterSlug: "test-character", faction: FACTION.horde, classId: "mage", level: 22 });
    await renderApp(HUB);
    await act(async () => writeStored(PLAYER_OVERRIDES_STORAGE_KEY, ["level"]));
    expect(within(screen.getByTestId(CHARACTER_TEST_IDS.selected)).getByText(CHARACTER_COPY.stopUsingNote)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(saved()).toMatchObject({ characterSlug: null, faction: FACTION.horde, classId: "mage", level: 22 });
    expect(overrides()).toEqual([]);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.selected)).toBeNull();
    expect(await screen.findByText(CHARACTER_COPY.stoppedUsing("Test Character"))).toBeTruthy();
    expect(screen.queryByText(/^From /)).toBeNull();
  });

  it("is on the sheet of the character in use, which can be used again from there", async () => {
    savePlayer({ characterSlug: "test-character" });
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(saved()).toMatchObject({ characterSlug: null });
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.stopUsing)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.useForPages }));
    expect(saved()).toMatchObject({ characterSlug: "test-character" });
  });

  it("can be undone from the toast: the character is back, with what was typed over its values", async () => {
    savePlayer({ characterSlug: "test-character", level: 22 });
    writeStored(PLAYER_OVERRIDES_STORAGE_KEY, ["level"]);
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(saved()).toMatchObject({ characterSlug: null });
    expect(overrides()).toEqual([]);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.undo }));
    expect(saved()).toMatchObject({ characterSlug: "test-character", level: 22 });
    expect(overrides()).toEqual(["level"]);
  });

  it("is not offered where Blizzard failed for a reason that could pass", async () => {
    serve({ [ASK]: () => ({ status: 502, data: { detail: "down" } }) });
    savePlayer({ characterSlug: "test-character" });
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["test-character"]);
    await renderApp(SHEET);
    await screen.findByText(/didn't answer/);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.stopUsing)).toBeNull();
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.forget)).toBeNull();
  });

  it("isn't offered on a character MGA's pages don't use", async () => {
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.stopUsing)).toBeNull();
  });
});

describe("using a character, on its sheet", () => {
  it("says the pages use it, not 'Use for MGA's pages', once they do", async () => {
    savePlayer({ characterSlug: "test-character" });
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    expect(screen.getByText(CHARACTER_COPY.usedByPages)).toBeTruthy();
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.useForPages })).toBeNull();
    expect(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).toBeTruthy();
  });

  it("offers the character's values back, not 'Use for MGA's pages', once typed over, with stopping beside it", async () => {
    savePlayer({ characterSlug: "test-character", level: 20 });
    writeStored(PLAYER_OVERRIDES_STORAGE_KEY, ["level"]);
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    expect(screen.queryByRole("button", { name: CHARACTER_COPY.useForPages })).toBeNull();
    expect(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") }));
    expect(saved()).toMatchObject({ characterSlug: "test-character", level: 37 });
    expect(overrides()).toEqual([]);
    expect(screen.getByText(CHARACTER_COPY.usedByPages)).toBeTruthy();
  });

  it("offers 'Use for MGA's pages' for a character they don't use, whatever the saved values are", async () => {
    savePlayer({ characterSlug: null, faction: FACTION.alliance, classId: "warlock", level: 37 });
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    expect(screen.getByRole("button", { name: CHARACTER_COPY.useForPages })).toBeTruthy();
  });
});

describe("forgetting a name", () => {
  it("isn't offered while MGA's pages use the character, and is once they stop", async () => {
    savePlayer({ characterSlug: "test-character" });
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["test-character"]);
    await renderApp(SHEET);
    await screen.findByTestId(CHARACTER_TEST_IDS.use);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.forget)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.forget)).toBeTruthy();
  });

  it("is undone to where the name was, keeping all five", async () => {
    const five = ["ada-vale", "ben-hill", "cal-moss", "dan-ross", "eve-park"];
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, five);
    await renderApp(HUB);
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Cal Moss") }));
    expect(recent()).toEqual(["ada-vale", "ben-hill", "dan-ross", "eve-park"]);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.undo }));
    expect(recent()).toEqual(five);
  });

  it("takes it off the list from its row, and the toast's Undo puts it back", async () => {
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["ada-vale", "test-character"]);
    await renderApp(HUB);
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Ada Vale") }));
    expect(recent()).toEqual(["test-character"]);
    expect(screen.queryByRole("button", { name: "Ada Vale" })).toBeNull();
    expect(await screen.findByText(CHARACTER_COPY.forgot("Ada Vale"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.undo }));
    expect(recent()).toEqual(["ada-vale", "test-character"]);
    expect(await screen.findByRole("button", { name: "Ada Vale" })).toBeTruthy();
  });

  it("is on the sheet, which it leaves for the hub, leaving the other names", async () => {
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["ada-vale", "test-character"]);
    await renderApp(HUB);
    await fireEvent.press(await screen.findByRole("button", { name: "Test Character" }));
    await screen.findByTestId(CHARACTER_TEST_IDS.sheet);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.forgetName("Test Character") }));
    expect(recent()).toEqual(["ada-vale"]);
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Test Character" })).toBeNull();
  });

  it("can be done for a name Blizzard no longer has, and stopping its use as well", async () => {
    serve({ [ASK]: () => ({ status: 404, data: { detail: "no" } }) });
    savePlayer({ characterSlug: "test-character" });
    writeStored(RECENT_CHARACTERS_STORAGE_KEY, ["test-character"]);
    await renderApp(SHEET);
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.stopUsing("Test Character") }));
    expect(saved()).toMatchObject({ characterSlug: null });
    await fireEvent.press(screen.getByRole("button", { name: CHARACTER_COPY.forgetName("Test Character") }));
    expect(recent()).toEqual([]);
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.hub)).toBeTruthy();
  });

  it("isn't offered for a name that isn't on the list", async () => {
    serve({ [ASK]: () => ({ status: 404, data: { detail: "no" } }) });
    await renderApp(SHEET);
    await screen.findByText(CHARACTER_NOT_FOUND_MESSAGE);
    expect(screen.queryByTestId(CHARACTER_TEST_IDS.forget)).toBeNull();
  });
});
