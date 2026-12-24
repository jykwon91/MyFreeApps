import { FRESHNESS_DAY_FORMAT } from "@mygamingassistant/api-client/wow/data/whatsNew/dataFreshnessConfig";
import { DATA_FRESHNESS_COPY } from "@mygamingassistant/api-client/wow/data/whatsNew/dataFreshnessCopy";
import { formatUtcDay } from "@mygamingassistant/api-client/wow/lib/formatUtcDay";
import { ITEM_CHECK } from "@mygamingassistant/api-client/wow/lib/whatsNew/itemCheckRecord";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { PLAYSTYLES } from "@mygamingassistant/api-client/wow/data/builds/playstyles";
import { WARLOCK_DAMAGE_GUIDE, WARLOCK_TALENT_BUILDS } from "@mygamingassistant/api-client/wow/data/builds/warlockTalentBuilds";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { TOP_ITEMS_PER_SLOT } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";
import { GEAR_SLOT_GROUPS } from "@mygamingassistant/api-client/wow/data/gear/gearSlotGroups";
import { groupUsable } from "@mygamingassistant/api-client/wow/gear/gearFilters";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { BUILDS_STYLE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/builds/playstyles";
import { loadItemPage } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";
import { gearLevelingNote } from "@mygamingassistant/api-client/wow/lib/gear/gearItemText";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Linking } from "react-native";
import { BUILDS_ANNOUNCE_DELAY_MS, BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../src/constants/wowBuilds";
import { GEAR_TEST_IDS } from "../src/constants/wowGear";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";
import { serveTestCharacter } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/gear/gearDataLoader", () => ({
  loadGearData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData),
}));

jest.mock("@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader", () => ({
  loadItemPage: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader").loadItemPage),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass", () => ({
  loadTalentClass: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass").loadTalentClass),
}));

const PAGE = "/wow-forever/builds";
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadGearData);
const loadPage = jest.mocked(loadItemPage);
const loadTalents = jest.mocked(loadTalentClass);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

function saveGear(patch: object = {}) {
  writeStored(GEAR_SETTINGS_STORAGE_KEY, { classId: "warlock", specId: "demonology", level: 60, faction: FACTION.alliance, view: "leveling", includePvp: false, ...patch });
}

function savePlayer(patch: object = {}) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 30, characterSlug: null, zoneId: null, position: null, ...patch });
}

/** Opens the screen and waits for the slot cards, the last thing that loads. */
async function open(path = PAGE) {
  await renderApp(path);
  await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
}

const choose = (label: string) => fireEvent.press(screen.getByRole("radio", { name: BUILDS_MESSAGES.playstyleChoice(label) }));

beforeEach(() => {
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, BUILDS_STYLE_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  load.mockClear();
  openURL.mockClear();
  loadPage.mockClear();
  loadTalents.mockClear();
  announce.mockClear();
});

describe("opening Playstyle builds", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Playstyle builds, Talents, best gear per slot and where to get it\./ }));
    expect(await screen.findByTestId(BUILDS_TEST_IDS.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts with the settings, the playstyles, the summary, the note, the talents, the gear and the footer", async () => {
    saveGear();
    await open();
    for (const id of [BUILDS_TEST_IDS.settings, BUILDS_TEST_IDS.playstyles, BUILDS_TEST_IDS.summary, BUILDS_TEST_IDS.phase, BUILDS_TEST_IDS.talents, BUILDS_TEST_IDS.places, GEAR_TEST_IDS.footnotes]) {
      expect(screen.getByTestId(id, HIDDEN)).toBeTruthy();
    }
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(screen.getByText(BUILDS_COPY.gearBySlotHeading)).toBeTruthy();
    expect(screen.getByText(BUILDS_COPY.suffixNote)).toBeTruthy();
    expect(await screen.findByText(DATA_FRESHNESS_COPY.itemCheck(ITEM_CHECK, formatUtcDay(ITEM_CHECK.verifiedOn, FRESHNESS_DAY_FORMAT, "en-US")), HIDDEN)).toBeTruthy();
  });

  it("opens on the playstyle in the route, and remembers it for the next visit", async () => {
    saveGear();
    await open(`${PAGE}/drain`);
    expect(screen.getByRole("radio", { name: BUILDS_MESSAGES.playstyleChoice("Drain tank"), ...HIDDEN }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText(PLAYSTYLES.find((p) => p.id === "drain")!.summary)).toBeTruthy();
    expect(getWowPlatform().storage.read(BUILDS_STYLE_STORAGE_KEY)).toBe(JSON.stringify("drain"));
  });

  it("falls back to the default playstyle for one the class doesn't have", async () => {
    saveGear({ classId: "mage", specId: "fire" });
    await open(`${PAGE}/drain`);
    expect(screen.getByRole("radio", { name: BUILDS_MESSAGES.playstyleChoice("Tankiest"), ...HIDDEN }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByRole("radio", { name: BUILDS_MESSAGES.playstyleChoice("Drain tank") })).toBeNull();
  });
});

describe("the gear", () => {
  it("draws one outline card per slot the class fills, with the rows each shows, then the same cards loaded", async () => {
    saveGear();
    const real = await jest.requireActual<{ loadGearData: typeof loadGearData }>("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData();
    let release: () => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(real))));
    await renderApp(PAGE);
    const usable = GEAR_SLOT_GROUPS.filter((group) => groupUsable(group, "warlock")).length;
    expect(screen.getByLabelText(BUILDS_MESSAGES.loadingGear, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.slotSkeleton, HIDDEN)).toHaveLength(usable);
    release();
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByTestId(GEAR_TEST_IDS.slotsSkeleton, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)).toHaveLength(usable);
    for (const card of screen.getAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)) {
      expect(within(card).queryAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN).length).toBeLessThanOrEqual(TOP_ITEMS_PER_SLOT);
    }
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
    expect(screen.getAllByText(/^Top pick/, HIDDEN).length).toBeGreaterThan(0);
  });

  it("asks for a level when there isn't one, then gets the list once there is one", async () => {
    saveGear({ level: null });
    await renderApp(PAGE);
    expect(await screen.findByText(BUILDS_COPY.enterLevel)).toBeTruthy();
    expect(screen.queryByTestId(GEAR_TEST_IDS.slotCard, HIDDEN)).toBeNull();
    const field = screen.getByLabelText(new RegExp(`^${GEAR_COPY.levelLabel}`));
    await fireEvent.changeText(field, "40");
    await fireEvent(field, "blur");
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByText(BUILDS_COPY.enterLevel)).toBeNull();
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ level: 40 });
  });

  it("says the list didn't load and tries again in place", async () => {
    saveGear();
    load.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(BUILDS_COPY.itemsLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: BUILDS_MESSAGES.retry }));
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.queryByText(BUILDS_COPY.itemsLoadError)).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("opens every other way to get an item under it, in place, and closes it", async () => {
    saveGear();
    await open();
    const [row] = screen.getAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN);
    const toggle = within(row).getByRole("button", { name: new RegExp(`^${BUILDS_COPY.whereToGet}, `) });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(toggle);
    expect(await within(row).findByText("How to get it")).toBeTruthy();
    await fireEvent.press(within(row).getByRole("button", { name: new RegExp(`^${BUILDS_COPY.hideWhereToGet}, `) }));
    expect(within(row).queryByText("How to get it")).toBeNull();
  });

  it("says what each item gives, in short", async () => {
    saveGear();
    await open();
    const gives = screen.getAllByTestId(BUILDS_TEST_IDS.gives, HIDDEN);
    expect(gives.length).toBeGreaterThan(0);
    expect(gives[0]).toHaveTextContent(/\d/);
  });
});

describe("where to go", () => {
  it("groups the best items by the trip that gets them, each with its kind, items and icons", async () => {
    saveGear();
    await open();
    const groups = await screen.findAllByTestId(BUILDS_TEST_IDS.placeGroup, HIDDEN);
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      const picks = within(group).getAllByTestId(BUILDS_TEST_IDS.placePick, HIDDEN);
      expect(picks.length).toBeGreaterThan(0);
      for (const pick of picks) expect(within(pick).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    }
    expect(screen.queryByTestId(BUILDS_TEST_IDS.placesSkeleton, HIDDEN)).toBeNull();
  });
});

describe("the playstyles", () => {
  it("offers a Warlock the five, and a Mage the three every class has", async () => {
    saveGear();
    await open();
    expect(within(screen.getByTestId(BUILDS_TEST_IDS.playstyles, HIDDEN)).getAllByRole("radio")).toHaveLength(PLAYSTYLES.length);
    saveGear({ classId: "mage", specId: "fire" });
    await open();
    expect(within(screen.getByTestId(BUILDS_TEST_IDS.playstyles, HIDDEN)).getAllByRole("radio")).toHaveLength(PLAYSTYLES.filter((p) => p.classes === null).length);
  });

  it("changes the summary, the talents and the gear when another is picked, and remembers it", async () => {
    saveGear();
    await open();
    await choose("Drain tank");
    const drain = PLAYSTYLES.find((p) => p.id === "drain")!;
    expect(screen.getByText(drain.summary)).toBeTruthy();
    expect(screen.getByText(BUILDS_COPY.giveUp(drain.tradeoff))).toBeTruthy();
    expect(screen.getByText(BUILDS_COPY.looksFor(drain.priority))).toBeTruthy();
    expect(screen.getByText(WARLOCK_TALENT_BUILDS.find((b) => b.playstyleId === "drain")!.title, HIDDEN)).toBeTruthy();
    expect(getWowPlatform().storage.read(BUILDS_STYLE_STORAGE_KEY)).toBe(JSON.stringify("drain"));
  });

  it("asks which stat for By stat, and ranks by it", async () => {
    saveGear();
    await open();
    expect(screen.queryByRole("button", { name: /^Stat\b/ })).toBeNull();
    await choose("By stat");
    await fireEvent.press(screen.getByRole("button", { name: /^Stat\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Armor" }));
    expect(screen.getByRole("button", { name: /^Stat\b.*Armor/ })).toBeTruthy();
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.getAllByTestId(BUILDS_TEST_IDS.gives, HIDDEN)[0]).toHaveTextContent(/Armor/);
  });
});

describe("the talents", () => {
  it("shows our suggested build with its next points, the whole order and a link into the calculator", async () => {
    saveGear({ level: 20 });
    await open();
    const plan = await screen.findByTestId(BUILDS_TEST_IDS.talentPlan, HIDDEN);
    expect(within(plan).getByText(WARLOCK_TALENT_BUILDS.find((b) => b.playstyleId === "survive")!.title)).toBeTruthy();
    expect(within(plan).getByText(BUILDS_COPY.suggestionNote)).toBeTruthy();
    expect(within(screen.getByTestId(BUILDS_TEST_IDS.nextPoints, HIDDEN)).getAllByText(/^Level \d+:/)).toHaveLength(5);
    const whole = within(plan).getByRole("button", { name: BUILDS_COPY.wholeBuild });
    expect(whole.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(whole);
    expect(within(plan).getAllByText(/^Level \d+:/).length).toBeGreaterThan(5);
  });

  it("opens the talent calculator on the build from its link", async () => {
    saveGear();
    await open();
    await fireEvent.press(await screen.findByRole("link", { name: BUILDS_COPY.openInCalculator }));
    expect(screen).toHavePathname("/wow-forever/talents/warlock");
    expect(openURL).not.toHaveBeenCalled();
  });

  it("says there is no build of ours for a class without one, with a way to the calculator", async () => {
    saveGear({ classId: "mage", specId: "fire" });
    await open();
    const none = screen.getByTestId(BUILDS_TEST_IDS.noTalentBuild, HIDDEN);
    expect(within(none).getByText(BUILDS_COPY.noTalentBuild)).toBeTruthy();
    await fireEvent.press(within(none).getByRole("link", { name: BUILDS_COPY.openCalculator }));
    expect(screen).toHavePathname("/wow-forever/talents/mage");
  });

  it("points a Warlock's own spec to the published guide, outside the app", async () => {
    saveGear();
    await open();
    await choose("My spec");
    await fireEvent.press(await screen.findByRole("link", { name: WARLOCK_DAMAGE_GUIDE.title }));
    expect(openURL).toHaveBeenCalledWith(WARLOCK_DAMAGE_GUIDE.url);
    expect(screen.getByText(new RegExp(`${BUILDS_COPY.guideChecked(WARLOCK_DAMAGE_GUIDE.checked).replace(/[()]/g, "\\$&")}$`))).toBeTruthy();
  });
});

describe("when a part fails to load", () => {
  it("says the talents didn't load and tries again in place", async () => {
    saveGear();
    loadTalents.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(await screen.findByText(BUILDS_COPY.talentsLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: BUILDS_MESSAGES.retry }));
    expect(await screen.findByTestId(BUILDS_TEST_IDS.talentPlan, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(BUILDS_COPY.talentsLoadError)).toBeNull();
  });

  it("says where to go didn't load and tries again in place", async () => {
    saveGear();
    loadPage.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(await screen.findByText(BUILDS_COPY.whereToGoLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: BUILDS_MESSAGES.retry }));
    expect((await screen.findAllByTestId(BUILDS_TEST_IDS.placeGroup, HIDDEN)).length).toBeGreaterThan(0);
    expect(screen.queryByText(BUILDS_COPY.whereToGoLoadError)).toBeNull();
  });

  it("says an item's ways to get it didn't load and tries again inside its row", async () => {
    saveGear();
    await open();
    await screen.findAllByTestId(BUILDS_TEST_IDS.placeGroup, HIDDEN);
    const [row] = screen.getAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN);
    loadPage.mockRejectedValueOnce(new Error("offline"));
    await fireEvent.press(within(row).getByRole("button", { name: new RegExp(`^${BUILDS_COPY.whereToGet}, `) }));
    expect(await within(row).findByText(BUILDS_COPY.whereToGetLoadError)).toBeTruthy();
    await fireEvent.press(within(row).getByRole("button", { name: BUILDS_MESSAGES.retry }));
    expect(await within(row).findByText("How to get it")).toBeTruthy();
  });
});

describe("the route and what is remembered", () => {
  it("opens By stat on the stat in the link", async () => {
    saveGear();
    await open(`${PAGE}/stat?stat=armor`);
    expect(screen.getByRole("button", { name: /^Stat\b.*Armor/ })).toBeTruthy();
  });

  it("falls back to Stamina for a stat it doesn't know", async () => {
    saveGear();
    await open(`${PAGE}/stat?stat=nonsense`);
    expect(screen.getByRole("button", { name: /^Stat\b.*Stamina/ })).toBeTruthy();
  });

  it("opens the bare page on the playstyle used last time", async () => {
    saveGear();
    await open();
    await choose("PvP");
    await renderApp(PAGE);
    await screen.findAllByTestId(GEAR_TEST_IDS.slotCard, HIDDEN);
    expect(screen.getByRole("radio", { name: BUILDS_MESSAGES.playstyleChoice("PvP"), ...HIDDEN }).props.accessibilityState).toMatchObject({ checked: true });
  });
});

describe("leveling and level 60", () => {
  it("under level 60 shows the next upgrade in the slots and the leveling footnote", async () => {
    saveGear({ level: 45 });
    await open();
    expect(screen.getAllByTestId(GEAR_TEST_IDS.nextUpgrade, HIDDEN).length).toBeGreaterThan(0);
    await choose("My spec");
    expect(screen.getByText(new RegExp(`^${gearLevelingNote(true, 0).trim()}`), HIDDEN)).toBeTruthy();
  });

  it("at level 60 keeps epics nothing says where to get behind a fold, and opens it", async () => {
    saveGear({ level: 60 });
    await open();
    const [fold] = screen.getAllByTestId(GEAR_TEST_IDS.unknownEpics, HIDDEN);
    expect(fold).toBeTruthy();
    expect(within(fold).queryAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN)).toHaveLength(0);
    await fireEvent.press(within(fold).getByRole("button", { name: /unknown|source/i, ...HIDDEN }));
    expect(within(fold).getAllByTestId(GEAR_TEST_IDS.itemRow, HIDDEN).length).toBeGreaterThan(0);
  });
});

describe("telling a screen reader", () => {
  it("reads out the result once the choices settle, and again for another playstyle", async () => {
    saveGear({ level: 45 });
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(BUILDS_ANNOUNCE_DELAY_MS));
    const survive = BUILDS_MESSAGES.buildAnnounced("Tankiest", BUILDS_MESSAGES.talentsAnnounced(WARLOCK_TALENT_BUILDS.find((b) => b.playstyleId === "survive")!.title), BUILDS_MESSAGES.gearAnnounced(45));
    expect(announce).toHaveBeenLastCalledWith(survive, { queue: true });
    await choose("Drain tank");
    await act(async () => jest.advanceTimersByTimeAsync(BUILDS_ANNOUNCE_DELAY_MS));
    const drain = BUILDS_MESSAGES.buildAnnounced("Drain tank", BUILDS_MESSAGES.talentsAnnounced(WARLOCK_TALENT_BUILDS.find((b) => b.playstyleId === "drain")!.title), BUILDS_MESSAGES.gearAnnounced(45));
    expect(announce).toHaveBeenLastCalledWith(drain, { queue: true });
  });
});

describe("the settings", () => {
  it("keeps what is changed on the phone, a new class taking its first spec", async () => {
    saveGear();
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ classId: "mage", specId: "arcane" });
    await fireEvent.press(screen.getByRole("button", { name: /^Spec\b/ }));
    expect(screen.getByRole("radio", { name: "Fire" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Frost" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ classId: "mage", specId: "frost" });
  });

  it("switches PvP gear on and off, and the faction", async () => {
    saveGear();
    await open();
    await fireEvent(screen.getByRole("switch", { name: GEAR_COPY.includePvp }), "valueChange", true);
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ includePvp: true });
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ faction: FACTION.horde });
  });

  it("starts from the selected character's class and level over the remembered ones, and says when they are changed", async () => {
    saveGear({ classId: "mage", specId: "fire", level: 60 });
    savePlayer({ characterSlug: "test-character", classId: "warlock", level: 30 });
    serveTestCharacter("test-character");
    await open();
    expect(screen.getByRole("button", { name: /^Class\b.*Warlock/ })).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`^${GEAR_COPY.levelLabel}`)).props.value).toBe("30");
    expect(screen.queryByText("You've changed these from Test Character's.")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    expect(await screen.findByText("You've changed these from Test Character's.")).toBeTruthy();
  });
});
