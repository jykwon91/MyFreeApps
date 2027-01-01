import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { PRE_BIS_HAVE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { DRAKEFIRE_AMULET, RAID_PREP_LAST_RAID_STORAGE_KEY, RAID_PREP_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import raidPrepJson from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrep.json";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { NO_UPLOADS, uploadsValue } from "@mygamingassistant/api-client/wow/lib/advisor/uploadsStore";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { consumablesFor } from "@mygamingassistant/api-client/wow/lib/raidPrep/consumablesFor";
import { loadAttunement } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadAttunement";
import { loadResistGear } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear";
import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { spotMapHref } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSpotText";
import { fireResistance } from "@mygamingassistant/api-client/wow/lib/raidPrep/fireResistance";
import { stepTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS as T } from "../src/constants/wowRaidPrep";
import { store } from "../src/lib/store";
import { selectTestCharacter } from "../test-support/wowAdvisorHarness";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { renderApp } from "../test-support/renderApp";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can make fail or watch.
jest.mock("@mygamingassistant/api-client/wow/lib/raidPrep/loadAttunement", () => ({
  loadAttunement: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/raidPrep/loadAttunement").loadAttunement),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear", () => ({
  loadResistGear: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear").loadResistGear),
}));

const PAGE = "/wow-forever/raid-prep";
const HIDDEN = { includeHiddenElements: true };
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const prep = raidPrepJson as unknown as RaidPrepData;
const ONYXIA = RAID_PREP_RAIDS.find((raid) => raid.key === "onyxia")!;
const BARROW = RAID_PREP_RAIDS.find((raid) => raid.key === "barrow_deeps")!;
const steps = prep.attunement[FACTION.alliance];
const attunement = jest.mocked(loadAttunement);
const resist = jest.mocked(loadResistGear);
const SETTINGS = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock", specId: "demonology", faction: FACTION.alliance, level: 60 } as const;
const noPrices = () => ({ [PRICES]: () => ({ status: 200, data: priceList([]) }), [STATE]: () => ({ status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } }) });
const ticked = (key: string) => stringIdStore(key).read();
const stageBox = (id: string) => screen.getByTestId(`${T.stage}-${id}`, HIDDEN);
const header = (id: string) => within(stageBox(id)).getAllByRole("button", HIDDEN)[0];
const isOpen = (id: string) => header(id).props.accessibilityState.expanded as boolean;
const open = async (query = "?raid=onyxia") => {
  await renderApp(`${PAGE}${query}`);
  await screen.findByTestId(T.summary, HIDDEN);
};
const openStage = async (id: string) => {
  if (!isOpen(id)) await fireEvent.press(header(id));
  return within(stageBox(id));
};
const realLoadGear = () => jest.requireActual<{ loadGearData: typeof loadGearData }>("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData();
/** The resistance plan the screen draws for the saved settings, built by the real loader. */
async function expectedResist(): Promise<PreBisPlan> {
  const [list, gear] = await Promise.all([loadClientItems(), realLoadGear()]);
  return jest.requireActual<{ loadResistGear: typeof loadResistGear }>("@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear").loadResistGear(list.items, gear, SETTINGS);
}
const realAttunementLoader: typeof loadAttunement = (...args) => jest.requireActual<{ loadAttunement: typeof loadAttunement }>("@mygamingassistant/api-client/wow/lib/raidPrep/loadAttunement").loadAttunement(...args);
const realResistLoader: typeof loadResistGear = (...args) => jest.requireActual<{ loadResistGear: typeof loadResistGear }>("@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear").loadResistGear(...args);
const realAttunement = () => jest.requireActual<{ loadAttunement: typeof loadAttunement }>("@mygamingassistant/api-client/wow/lib/raidPrep/loadAttunement").loadAttunement(steps, FACTION.alliance);

beforeEach(() => {
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, PRE_BIS_HAVE_STORAGE_KEY, RAID_PREP_STORAGE_KEY, RAID_PREP_LAST_RAID_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  attunement.mockReset().mockImplementation(realAttunementLoader);
  resist.mockReset().mockImplementation(realResistLoader);
  warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  swapRestore = swapArchive(memoryArchive());
  serve(noPrices());
  writeStored(GEAR_SETTINGS_STORAGE_KEY, SETTINGS);
});
let swapRestore: () => void;
let warn: jest.SpyInstance;
afterEach(() => {
  warn.mockRestore();
  swapRestore();
  uploadsValue.remove();
});

describe("Onyxia's Lair on the phone", () => {
  it("is a raid the link can name: no note, Onyxia picked, the summary about it", async () => {
    await open();
    const raids = within(screen.getByLabelText(RAID_PREP_MESSAGES.raidLabel));
    expect(raids.getAllByRole("radio")).toHaveLength(RAID_PREP_RAIDS.length);
    expect(raids.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(ONYXIA.name, ONYXIA.size) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId(T.note, HIDDEN)).toBeNull();
    expect(within(screen.getByTestId(T.summary, HIDDEN)).getByText(/^Onyxia's Lair: /)).toBeTruthy();
  });

  it("is picked from the picker, written to the link, and remembered", async () => {
    await open("");
    await fireEvent.press(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(ONYXIA.name, ONYXIA.size) }));
    expect(screen).toHaveSearchParams({ raid: "onyxia" });
    expect(await screen.findByText(ONYXIA.summary.text, HIDDEN)).toBeTruthy();
    expect(getWowPlatform().storage.read(RAID_PREP_LAST_RAID_STORAGE_KEY)).toBe(JSON.stringify("onyxia"));
  });

  it("still falls back, with the note, for a name that is no raid", async () => {
    await open("?raid=nowhere");
    expect(screen.getByTestId(T.note, HIDDEN)).toHaveTextContent(RAID_PREP_MESSAGES.unknownRaid(BARROW.name));
  });
});

describe("the attunement in Get in", () => {
  it("lists every quest of the chain for the faction in order, each with its tick, quest page and where the data comes from, plus the amulet", async () => {
    await open();
    const entry = await openStage("entry");
    expect(entry.getByTestId(T.amulet, HIDDEN)).toBeTruthy();
    expect(entry.getByText(RAID_PREP_COPY.amuletName)).toBeTruthy();
    const quests = entry.getAllByTestId(T.quest, HIDDEN);
    expect(quests).toHaveLength(steps.length);
    steps.forEach((step, index) => {
      expect(within(quests[index]).getByText(RAID_PREP_MESSAGES.stageTitle(index + 1, step.title))).toBeTruthy();
      if (step.questId !== null) expect(within(quests[index]).getByRole("link", { name: RAID_PREP_MESSAGES.questPageLabel(RAID_PREP_COPY.questPage, RAID_PREP_MESSAGES.stageTitle(index + 1, step.title)) })).toBeTruthy();
      else expect(within(quests[index]).getByText(RAID_PREP_COPY.questNotPlaced)).toBeTruthy();
    });
  });

  it("gives quests that share a name their own link names, by number", async () => {
    await open();
    const entry = await openStage("entry");
    const names = entry.getAllByRole("link", { name: new RegExp(`^${RAID_PREP_COPY.questPage}: `) }).map((link) => link.props.accessibilityLabel as string);
    expect(steps.filter((step) => step.title === "The True Masters").length).toBeGreaterThan(1);
    expect(new Set(names).size).toBe(names.length);
  });

  it("counts the level and each quest ticked, saves the ticks, and the amulet finishes the whole chain", async () => {
    await open();
    const entry = await openStage("entry");
    const total = 1 + steps.length;
    expect(within(stageBox("entry")).getByText(`1 / ${total} done`, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(entry.getAllByTestId(T.quest, HIDDEN)[0]).getByRole("checkbox"));
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([stepTickId(steps[0])]);
    expect(within(stageBox("entry")).getByText(`2 / ${total} done`, HIDDEN)).toBeTruthy();
    await fireEvent.press(entry.getByTestId(T.amulet, HIDDEN));
    expect([...ticked(PRE_BIS_HAVE_STORAGE_KEY)]).toEqual([String(DRAKEFIRE_AMULET)]);
    expect(within(stageBox("entry")).getByText(`${total} / ${total} done`, HIDDEN)).toBeTruthy();
    for (const quest of entry.getAllByTestId(T.quest, HIDDEN)) {
      expect(within(quest).getByRole("checkbox").props.accessibilityState).toMatchObject({ checked: true, disabled: true });
      expect(within(quest).getByRole("checkbox").props.accessibilityHint).toBe(RAID_PREP_MESSAGES.questDoneByAmulet);
    }
    const before = [...ticked(RAID_PREP_STORAGE_KEY)];
    await fireEvent.press(within(entry.getAllByTestId(T.quest, HIDDEN)[1]).getByRole("checkbox"));
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual(before);
    await fireEvent.press(entry.getByTestId(T.amulet, HIDDEN));
    expect(ticked(PRE_BIS_HAVE_STORAGE_KEY).size).toBe(0);
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([stepTickId(steps[0])]);
    const quests = entry.getAllByTestId(T.quest, HIDDEN);
    quests.forEach((quest, index) => expect(within(quest).getByRole("checkbox").props.accessibilityState).toMatchObject({ checked: index === 0, disabled: false }));
    expect(within(stageBox("entry")).getByText(`2 / ${total} done`, HIDDEN)).toBeTruthy();
  });

  it("locks the amulet's tick, with the reason, when the saved bags hold it, and counts the chain done", async () => {
    selectTestCharacter();
    uploadsValue.write({ ...NO_UPLOADS, bags: { "test character": { character: "Test Character", savedAt: Date.now() - 60_000, items: { [String(DRAKEFIRE_AMULET)]: { bags: 1, bank: 0, mail: 0, auctions: 0, unbound: 0 } } } } });
    serve({ ...noPrices(), "GET /wow/characters/test-character": () => ({ status: 200, data: testCharacter() }) });
    await open();
    const entry = await openStage("entry");
    const amulet = entry.getByTestId(T.amulet, HIDDEN);
    expect(amulet.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
    expect(amulet.props.accessibilityHint).toBe(ownershipLabel("carried", false));
    await fireEvent.press(amulet);
    expect(ticked(PRE_BIS_HAVE_STORAGE_KEY).size).toBe(0);
    expect(within(stageBox("entry")).getByText(`${1 + steps.length} / ${1 + steps.length} done`, HIDDEN)).toBeTruthy();
  });

  it("shows who gives each quest, the goals and where to turn it in, with the places opening the World Map, and the quest page opening the quest", async () => {
    await open();
    const entry = await openStage("entry");
    const loaded = await realAttunement();
    const withDetail = steps.findIndex((step) => step.questId !== null && loaded.get(step.questId)?.giver?.spot);
    const detail = loaded.get(steps[withDetail].questId!)!;
    const quest = within(entry.getAllByTestId(T.quest, HIDDEN)[withDetail]);
    const shown = await quest.findByTestId(T.questDetail, HIDDEN);
    expect(within(shown).getByText(new RegExp(`^${RAID_PREP_COPY.levelGetIt(detail.minLevel)} ${detail.giver!.name}`))).toBeTruthy();
    if (detail.objectives.length > 0) expect(within(shown).getByText(`${RAID_PREP_COPY.doLabel} ${detail.objectives.map((o) => RAID_PREP_COPY.objective(o.name, o.count)).join(", ")}`)).toBeTruthy();
    if (detail.turnIn) expect(within(shown).getByText(`${RAID_PREP_COPY.turnInLabel} ${detail.turnIn.name}`)).toBeTruthy();
    await fireEvent.press(within(shown).getAllByRole("link")[0]);
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(expect.objectContaining(Object.fromEntries(new URL(spotMapHref(detail.giver!.spot!), "https://x").searchParams)));
    expect(screen).toHaveSearchParams(expect.objectContaining({ dir: "1" }));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    // The first Back closes the directions over the map; the second leaves the map.
    await act(async () => router.back());
    expect(screen.queryByRole("header", { name: DIRECTIONS_COPY.heading })).toBeNull();
    await act(async () => router.back());
    await fireEvent.press(quest.getByRole("link", { name: RAID_PREP_MESSAGES.questPageLabel(RAID_PREP_COPY.questPage, RAID_PREP_MESSAGES.stageTitle(withDetail + 1, steps[withDetail].title)) }));
    expect(screen).toHavePathname(`/wow-forever/quests/${steps[withDetail].questId}`);
  });

  it("draws an outline for the quest details while they load, then the details", async () => {
    let release: () => void = () => undefined;
    const real = await realAttunement();
    attunement.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(real))));
    await open();
    const entry = await openStage("entry");
    expect(entry.getAllByTestId(T.questsSkeleton, HIDDEN)).toHaveLength(1);
    expect(entry.getAllByLabelText(RAID_PREP_MESSAGES.loadingQuests, HIDDEN)).toHaveLength(1);
    expect(entry.getAllByTestId(T.quest, HIDDEN)).toHaveLength(steps.length);
    expect(entry.queryByTestId(T.questDetail, HIDDEN)).toBeNull();
    release();
    expect((await entry.findAllByTestId(T.questDetail, HIDDEN)).length).toBeGreaterThan(0);
    expect(entry.queryByTestId(T.questsSkeleton, HIDDEN)).toBeNull();
  });

  it("offers Try again in place when the quest details can't load, keeps the quests listed, and fills them in after", async () => {
    attunement.mockRejectedValueOnce(new Error("offline"));
    await open();
    const entry = await openStage("entry");
    expect(await entry.findByText(RAID_PREP_MESSAGES.questsFailed)).toBeTruthy();
    expect(entry.getAllByTestId(T.quest, HIDDEN)).toHaveLength(steps.length);
    await fireEvent.press(entry.getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect((await entry.findAllByTestId(T.questDetail, HIDDEN)).length).toBeGreaterThan(0);
    expect(entry.queryByText(RAID_PREP_MESSAGES.questsFailed)).toBeNull();
    expect(attunement).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("Attunement quest details didn't load", expect.any(Error));
  });

  it("starts the first stage on Get in, the first still to do, with the summary naming it", async () => {
    writeStored(GEAR_SETTINGS_STORAGE_KEY, { ...SETTINGS, level: 59 });
    await open();
    expect(isOpen("entry")).toBe(true);
    expect(within(screen.getByTestId(T.summary, HIDDEN)).getByText(`Onyxia's Lair: ${RAID_PREP_COPY.next("Get in", `0 / ${1 + steps.length} done`)}`)).toBeTruthy();
  });
});

describe("the resistance gear", () => {
  it("is worked out only when the Resistance stage opens, for Onyxia only: a fire resistance piece per slot, with its icon, fire, a tick and how to get it", async () => {
    await open();
    expect(resist).not.toHaveBeenCalled();
    const stage = await openStage("resistance");
    const plan = await expectedResist();
    const picks = plan.slots.filter((slot) => slot.pick);
    const rows = await stage.findAllByTestId(T.resistItem, HIDDEN);
    expect(rows).toHaveLength(picks.length);
    expect(resist).toHaveBeenCalledTimes(1);
    expect(stage.getByText(ONYXIA.resistance.text)).toBeTruthy();
    expect(stage.getByText(RAID_PREP_MESSAGES.resistLead)).toBeTruthy();
    const first = picks[0].pick!.ranked.item;
    const fire = fireResistance(first);
    expect(within(rows[0]).getByText(first.name)).toBeTruthy();
    expect(within(rows[0]).getByText(RAID_PREP_COPY.fireResist(fire))).toBeTruthy();
    expect(within(rows[0]).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
    await fireEvent.press(within(rows[0]).getByRole("checkbox"));
    expect([...ticked(PRE_BIS_HAVE_STORAGE_KEY)]).toEqual([String(first.id)]);
    await fireEvent.press(within(rows[0]).getByRole("button", { name: RAID_PREP_MESSAGES.resistHowTo(first.name) }));
    expect(within(rows[0]).getAllByRole("link", HIDDEN).length).toBeGreaterThan(0);
  });

  it("draws an outline while it loads", async () => {
    let release: () => void = () => undefined;
    const plan = await expectedResist();
    resist.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await open();
    const stage = await openStage("resistance");
    expect(stage.getByTestId(T.resistSkeleton, HIDDEN)).toBeTruthy();
    release();
    expect((await stage.findAllByTestId(T.resistItem, HIDDEN)).length).toBeGreaterThan(0);
    expect(stage.queryByTestId(T.resistSkeleton, HIDDEN)).toBeNull();
  });

  it("offers Try again in place when it can't be worked out", async () => {
    resist.mockRejectedValueOnce(new Error("no data"));
    await open();
    const stage = await openStage("resistance");
    expect(await stage.findByText(RAID_PREP_COPY.resistLoadError)).toBeTruthy();
    await fireEvent.press(stage.getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect((await stage.findAllByTestId(T.resistItem, HIDDEN)).length).toBeGreaterThan(0);
    expect(resist).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith("Pre-raid plan didn't load", expect.any(Error));
  });

  it("says so when the class has no fire resistance piece to suggest", async () => {
    const plan = await expectedResist();
    resist.mockResolvedValueOnce({ ...plan, slots: [] });
    await open();
    const stage = await openStage("resistance");
    expect(await stage.findByText(RAID_PREP_MESSAGES.resistNone)).toBeTruthy();
    expect(stage.queryByText(RAID_PREP_MESSAGES.resistLead)).toBeNull();
    expect(stage.queryByTestId(T.resistItem, HIDDEN)).toBeNull();
  });

  it("is not drawn for a raid with no resistance stat, and neither it nor the quest details are read for one", async () => {
    await open("?raid=barrow_deeps");
    for (const id of ["entry", "resistance", "gear", "enchants", "supplies"]) await openStage(id);
    expect(within(stageBox("resistance")).queryByTestId(T.resistItem, HIDDEN)).toBeNull();
    expect(within(stageBox("entry")).queryByTestId(T.attunement, HIDDEN)).toBeNull();
    expect(attunement).not.toHaveBeenCalled();
    expect(resist).not.toHaveBeenCalled();
  });
});

describe("Onyxia's consumables", () => {
  it("lists the raid's own, ticked for this raid only", async () => {
    await open();
    const supplies = await openStage("supplies");
    const rows = consumablesFor(prep, "onyxia", "warlock", "demonology");
    expect(supplies.getAllByTestId(T.supply, HIDDEN)).toHaveLength(rows.length);
    expect(rows.length).toBeGreaterThan(0);
    const first = within(supplies.getAllByTestId(T.supply, HIDDEN)[0]);
    await fireEvent.press(first.getAllByRole("checkbox")[0]);
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([`onyxia:supply:${rows[0][0]}`]);
    await fireEvent.press(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(BARROW.name, BARROW.size) }));
    const barrow = await openStage("supplies");
    const barrowRows = consumablesFor(prep, "barrow_deeps", "warlock", "demonology");
    expect(barrow.getAllByTestId(T.supply, HIDDEN)).toHaveLength(barrowRows.length);
    expect(barrow.getByText(`0 / ${barrowRows.length} done`, HIDDEN)).toBeTruthy();
  });
});
