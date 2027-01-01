import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { PUBLISHED_LIST } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";
import { GEAR_SLOT_GROUPS } from "@mygamingassistant/api-client/wow/data/gear/gearSlotGroups";
import { groupUsable } from "@mygamingassistant/api-client/wow/gear/gearFilters";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Linking } from "react-native";
import { GEAR_ANNOUNCE_DELAY_MS, GEAR_MESSAGES, GEAR_TEST_IDS } from "../src/constants/wowGear";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { renderApp } from "../test-support/renderApp";
import { serveEmptyPrices } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/gear/gearDataLoader", () => ({
  loadGearData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData),
}));

const PAGE = "/wow-forever/gear";
const HIDDEN = { includeHiddenElements: true };
const PRE_RAID = "Level 60 (pre-raid)";
const LEVELING = "While leveling";
const load = jest.mocked(loadGearData);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

function saveGear(patch: object = {}) {
  writeStored(GEAR_SETTINGS_STORAGE_KEY, { classId: "warlock", specId: "demonology", level: 30, faction: FACTION.alliance, view: "leveling", includePvp: false, ...patch });
}

/** Opens the screen and waits for the slot cards, the last thing that loads. */
async function open() {
  await renderApp(PAGE);
  await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
}

const pick = (name: string) => fireEvent.press(screen.getByRole("radio", { name }));
const settle = () => act(async () => jest.advanceTimersByTimeAsync(GEAR_ANNOUNCE_DELAY_MS));

beforeEach(() => {
  serveEmptyPrices();
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  load.mockClear();
  openURL.mockClear();
  announce.mockClear();
});

describe("opening Best gear", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Best gear, The top items per slot for your class and level\./ }));
    expect(await screen.findByTestId(GEAR_TEST_IDS.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts with the note, the settings, the two tables, the heading, a card per slot, the footnotes and the footer", async () => {
    saveGear();
    await open();
    for (const id of [GEAR_TEST_IDS.phase, GEAR_TEST_IDS.settings, GEAR_TEST_IDS.views, GEAR_TEST_IDS.heading, GEAR_TEST_IDS.footnotes]) {
      expect(screen.getByTestId(id, HIDDEN)).toBeTruthy();
    }
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(screen.getByTestId(GEAR_TEST_IDS.heading, HIDDEN)).toHaveTextContent("Best gear for a level 30 Warlock (Alliance).");
    expect(screen.getAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)).toHaveLength(GEAR_SLOT_GROUPS.filter((group) => groupUsable(group, "warlock")).length);
    expect(screen.getByRole("radio", { name: LEVELING }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByRole("radio", { name: "My lists" })).toBeNull();
  });

  it("puts an icon, a score line, a level line and where it comes from on every item", async () => {
    saveGear();
    await open();
    const rows = screen.getAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(within(row).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
      expect(within(row).getByText(/ · score \d+\.\d$/, HIDDEN)).toBeTruthy();
      expect(within(row).getByTestId(GEAR_TEST_IDS.sourceChip, HIDDEN)).toBeTruthy();
    }
  });

  it("opens an item's details from its name", async () => {
    saveGear();
    await open();
    const [row] = screen.getAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN);
    await fireEvent.press(within(row).getByTestId(ITEM_SHEET_TEST_IDS.link, HIDDEN));
    expect(await screen.findByTestId(ITEM_SHEET_TEST_IDS.sheet, HIDDEN)).toBeTruthy();
  });
});

describe("the two tables", () => {
  it("shows the next upgrade and the leveling note while leveling, then level 60's list without them", async () => {
    saveGear();
    await open();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.nextUpgrade, HIDDEN).length).toBeGreaterThan(0);
    await pick(PRE_RAID);
    expect(screen.getByRole("radio", { name: PRE_RAID }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId(GEAR_TEST_IDS.heading, HIDDEN)).toHaveTextContent("Best gear for a level 60 Demonology Warlock (Alliance).");
    expect(screen.queryByTestId(GEAR_TEST_IDS.nextUpgrade, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.unknownEpics, HIDDEN).length).toBeGreaterThan(0);
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ view: "preraid" });
  });

  it("opens on the table used last time", async () => {
    saveGear({ view: "preraid" });
    await open();
    expect(screen.getByRole("radio", { name: PRE_RAID }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId(GEAR_TEST_IDS.heading, HIDDEN)).toHaveTextContent(/level 60/);
  });

  it("lists the pre-raid table at 60 with no level set, and keeps that empty level for the leveling one", async () => {
    saveGear({ level: null });
    await renderApp(PAGE);
    expect(await screen.findByText(GEAR_COPY.enterLevel)).toBeTruthy();
    await pick(PRE_RAID);
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByText(GEAR_COPY.enterLevel)).toBeNull();
    await pick(LEVELING);
    expect(await screen.findByText(GEAR_COPY.enterLevel)).toBeTruthy();
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ level: null, view: "leveling" });
  });
});

describe("the settings", () => {
  it("asks for a level when there isn't one, then gets the list once there is one", async () => {
    saveGear({ level: null });
    await renderApp(PAGE);
    expect(await screen.findByText(GEAR_COPY.enterLevel)).toBeTruthy();
    expect(screen.queryByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)).toBeNull();
    const field = screen.getByLabelText(new RegExp(`^${GEAR_COPY.levelLabel}`));
    await fireEvent.changeText(field, "40");
    await fireEvent(field, "blur");
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByText(GEAR_COPY.enterLevel)).toBeNull();
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ level: 40 });
  });

  it("re-ranks for another class, a new class taking its first spec", async () => {
    saveGear();
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ classId: "mage", specId: "arcane" });
    expect(screen.getByTestId(GEAR_TEST_IDS.heading, HIDDEN)).toHaveTextContent("Best gear for a level 30 Mage (Alliance).");
  });

  it("shares its settings with Playstyle builds through the remembered ones", async () => {
    saveGear();
    await open();
    await fireEvent(screen.getByRole("switch", { name: GEAR_COPY.includePvp }), "valueChange", true);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ includePvp: true, faction: FACTION.horde });
    expect(screen.getByTestId(GEAR_TEST_IDS.heading, HIDDEN)).toHaveTextContent("Best gear for a level 30 Warlock (Horde).");
  });
});

describe("a link that names a table", () => {
  const checked = (name: string) => screen.getByRole("radio", { name }).props.accessibilityState;

  it("opens the pre-raid table whatever was used last, and remembers nothing until a choice is made", async () => {
    saveGear({ level: 60, view: "leveling" });
    await renderApp(`${PAGE}?view=preraid`);
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(checked("Level 60 (pre-raid)")).toMatchObject({ checked: true });
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ view: "leveling" });
  });

  it("opens the leveling table for view=leveling when the pre-raid one was used last", async () => {
    saveGear({ view: "preraid" });
    await renderApp(`${PAGE}?view=leveling`);
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(checked(LEVELING)).toMatchObject({ checked: true });
  });

  it.each(["mine", "nonsense", ""])("opens the table used last for view=%s", async (view) => {
    saveGear({ view: "preraid" });
    await renderApp(`${PAGE}?view=${view}`);
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(checked("Level 60 (pre-raid)")).toMatchObject({ checked: true });
  });
});

describe("loading and failing", () => {
  it("draws one outline card per slot the class fills, with the rows each shows, then the same cards loaded", async () => {
    saveGear();
    const real = await jest.requireActual<{ loadGearData: typeof loadGearData }>("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData();
    let release: () => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(real))));
    await renderApp(PAGE);
    const usable = GEAR_SLOT_GROUPS.filter((group) => groupUsable(group, "warlock")).length;
    expect(screen.getByLabelText(GEAR_MESSAGES.loadingGear, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.slotSkeleton, HIDDEN)).toHaveLength(usable);
    expect(screen.getByTestId(GEAR_TEST_IDS.headingSkeleton, HIDDEN)).toBeTruthy();
    release();
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByTestId(GEAR_TEST_IDS.slotsSkeleton, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)).toHaveLength(usable);
  });

  it("says the list didn't load and tries again in place", async () => {
    saveGear();
    load.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(GEAR_COPY.itemsLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByText(GEAR_COPY.itemsLoadError)).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("the note on top", () => {
  it("links the pre-raid BiS plan to its screen in the app, and Back from it returns to the list", async () => {
    saveGear();
    await open();
    const note = screen.getByTestId(GEAR_TEST_IDS.phase, HIDDEN);
    expect(within(note).getByText(`${GEAR_COPY.phaseTitle} ${GEAR_COPY.phaseBody}`)).toBeTruthy();
    await fireEvent.press(within(note).getByRole("link", { name: GEAR_COPY.preBisLink }));
    expect(await screen.findByTestId("wow-pre-bis", HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/pre-bis");
    await act(async () => router.back());
    expect(screen.getByTestId(GEAR_TEST_IDS.screen, HIDDEN)).toBeTruthy();
  });

  it("opens the published list outside the app, its check date in the link's name", async () => {
    saveGear();
    await open();
    await fireEvent.press(screen.getByRole("link", { name: `${GEAR_COPY.publishedLink(PUBLISHED_LIST.name)} ${GEAR_COPY.publishedChecked(PUBLISHED_LIST.checked)}` }));
    expect(openURL).toHaveBeenCalledWith(PUBLISHED_LIST.url);
  });
});

describe("telling a screen reader", () => {
  it("reads out the heading once the choices settle, and again for the other table", async () => {
    saveGear();
    await open();
    await settle();
    expect(announce).toHaveBeenLastCalledWith("Best gear for a level 30 Warlock (Alliance).", { queue: true });
    await pick(PRE_RAID);
    await settle();
    expect(announce).toHaveBeenLastCalledWith("Best gear for a level 60 Demonology Warlock (Alliance).", { queue: true });
  });

  it("reads one answer for a run of taps, and again when PvP gear changes the list under the same heading", async () => {
    saveGear({ level: 60, view: "preraid" });
    await open();
    await settle();
    const before = announce.mock.calls.length;
    await fireEvent(screen.getByRole("switch", { name: GEAR_COPY.includePvp }), "valueChange", true);
    await settle();
    expect(announce.mock.calls.length).toBe(before + 1);
    expect(announce).toHaveBeenLastCalledWith("Best gear for a level 60 Demonology Warlock (Alliance).", { queue: true });
  });

  it("leaves a list that couldn't load to the retry panel, which says so once, and reads the heading after the retry", async () => {
    saveGear();
    load.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    await screen.findByText(GEAR_COPY.itemsLoadError);
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("load"))).toHaveLength(1);
    await fireEvent.press(screen.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    await settle();
    expect(announce).toHaveBeenLastCalledWith("Best gear for a level 30 Warlock (Alliance).", { queue: true });
  });
});
