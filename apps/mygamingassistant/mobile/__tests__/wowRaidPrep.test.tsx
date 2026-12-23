import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { levelText } from "@mygamingassistant/api-client/wow/lib/raidPrep/levelText";
import { RECIPE_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { PRE_BIS_MESSAGES } from "../src/constants/wowPreBis";
import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { PRE_BIS_HAVE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { RAID_PREP_LAST_RAID_STORAGE_KEY, RAID_PREP_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { PROVENANCE_BADGE_HINT, PROVENANCE_DESCRIPTION, PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { RAID_DUTIES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidDuties";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import raidPrepJson from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrep.json";
import sourcesJson from "@mygamingassistant/api-client/wow/data/raidPrep/classic/sources.json";
import { CLASS_MADE_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
import { RAID_GROUP_NOTES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidGroupNotes";
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { hasSources } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { NO_UPLOADS, uploadsValue } from "@mygamingassistant/api-client/wow/lib/advisor/uploadsStore";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { loadPreBisPlan } from "@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan";
import { consumablesFor } from "@mygamingassistant/api-client/wow/lib/raidPrep/consumablesFor";
import { loadConsumableRecipes } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadConsumableRecipes";
import { loadRaidPrep } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadRaidPrep";
import { raidPrepStages } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepStages";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Dimensions, Linking } from "react-native";
import { priceParts } from "../src/utils/priceParts";
import { auctionPriceText } from "../src/utils/priceText";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { PRE_BIS_TEST_IDS } from "../src/constants/wowPreBis";
import { PHONE_RAIDS, RAID_PREP_ANNOUNCE_DELAY_MS, RAID_PREP_MESSAGES, RAID_PREP_STAGE_COUNT, RAID_STAGE_NOTES, RAID_PREP_TEST_IDS as T } from "../src/constants/wowRaidPrep";
import { store } from "../src/lib/store";
import { selectTestCharacter } from "../test-support/wowAdvisorHarness";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { renderApp } from "../test-support/renderApp";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/gear/gearDataLoader", () => ({
  loadGearData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan", () => ({
  loadPreBisPlan: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan").loadPreBisPlan),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/raidPrep/loadRaidPrep", () => ({
  loadRaidPrep: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/raidPrep/loadRaidPrep").loadRaidPrep),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/raidPrep/loadConsumableRecipes", () => ({
  loadConsumableRecipes: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/raidPrep/loadConsumableRecipes").loadConsumableRecipes),
}));

const PAGE = "/wow-forever/raid-prep";
const HIDDEN = { includeHiddenElements: true };
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const prep = raidPrepJson as unknown as RaidPrepData;
const [BARROW, HYJAL] = PHONE_RAIDS;
const loadGear = jest.mocked(loadGearData);
const loadPlan = jest.mocked(loadPreBisPlan);
const loadPrep = jest.mocked(loadRaidPrep);
const loadRecipes = jest.mocked(loadConsumableRecipes);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);

const SETTINGS = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock", specId: "demonology", faction: FACTION.alliance } as const;
const saveGear = (patch: object = {}) => writeStored(GEAR_SETTINGS_STORAGE_KEY, { ...SETTINGS, ...patch });
const noPrices = () => ({ [PRICES]: () => ({ status: 200, data: priceList([]) }), [STATE]: () => ({ status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } }) });
const ticked = (key: string) => stringIdStore(key).read();

/** The plan the screen draws for the saved settings, built by the real loader. */
async function expectedPlan(patch: object = {}): Promise<PreBisPlan> {
  const [list, gear] = await Promise.all([loadClientItems(), jest.requireActual<{ loadGearData: typeof loadGearData }>("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData()]);
  return jest.requireActual<{ loadPreBisPlan: typeof loadPreBisPlan }>("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan").loadPreBisPlan(list.items, gear, { ...SETTINGS, ...patch });
}

const stageIds = ["entry", "gear", "resistance", "enchants", "reputation", "duties", "group", "supplies"] as const;
const stageBox = (id: string) => screen.getByTestId(`${T.stage}-${id}`, HIDDEN);
const header = (id: string) => within(stageBox(id)).getAllByRole("button", HIDDEN)[0];
const isOpen = (id: string) => header(id).props.accessibilityState.expanded as boolean;
const openStages = () => stageIds.filter(isOpen);
const open = async (query = "") => {
  await renderApp(`${PAGE}${query}`);
  await screen.findByTestId(T.summary, HIDDEN);
};
const openStage = async (id: string) => {
  if (!isOpen(id)) await fireEvent.press(header(id));
  return within(stageBox(id));
};
const settle = () => act(async () => jest.advanceTimersByTimeAsync(RAID_PREP_ANNOUNCE_DELAY_MS));
const stagesFor = (raid = BARROW, settings: object = {}, level: number | null = null) =>
  raidPrepStages({ raid, classId: "warlock", level, steps: [], hasKey: false, plan: null, supplies: consumablesFor(prep, raid.key, "warlock", "demonology"), ticked: new Set(), owned: new Set(), ...settings });

let restore: () => void;
beforeEach(() => {
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, PRE_BIS_HAVE_STORAGE_KEY, RAID_PREP_STORAGE_KEY, RAID_PREP_LAST_RAID_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  for (const mock of [loadGear, loadPlan, loadPrep, loadRecipes, announce, announceNow, openURL]) mock.mockClear();
  restore = swapArchive(memoryArchive());
  serve(noPrices());
  saveGear();
});
afterEach(() => {
  restore();
  uploadsValue.remove();
});

describe("opening Raid preparation", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Raid preparation, Get ready for Barrow Deeps and Hyjal Summit\./ }));
    expect(await screen.findByTestId(T.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts on the first raid with the settings, the notice, the summary and the eight stages in order, the next one to do open", async () => {
    await open();
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(PRE_BIS_TEST_IDS.owned, HIDDEN)).toBeTruthy();
    const raids = within(screen.getByLabelText(RAID_PREP_MESSAGES.raidLabel));
    expect(raids.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(BARROW.name, BARROW.size) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(raids.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }).props.accessibilityState).toMatchObject({ checked: false });
    expect(raids.getAllByRole("radio")).toHaveLength(PHONE_RAIDS.length);
    const stages = stagesFor();
    expect(stages.map((stage) => stage.id)).toEqual([...stageIds]);
    expect(stages).toHaveLength(RAID_PREP_STAGE_COUNT);
    expect(screen.getAllByTestId(new RegExp(`^${T.stage}-[a-z]+$`), HIDDEN)).toHaveLength(8);
    expect(openStages()).toEqual(["entry"]);
    expect(within(screen.getByTestId(T.summary, HIDDEN)).getByText(RAID_PREP_COPY.summaryLine(BARROW.name, stages[0]))).toBeTruthy();
    expect(screen.getByRole("button", { name: RAID_PREP_MESSAGES.goToNextLabel(1, "Get in") })).toBeTruthy();
  });

  it("draws every stage's title and its count from the plan and the ticks", async () => {
    await open();
    const plan = await expectedPlan();
    const stages = stagesFor(BARROW, { plan });
    await within(stageBox("gear")).findByText(`0 / ${stages[1].total} done`, HIDDEN);
    expect(stages.map((stage) => [stage.title, stage.done, stage.total])).toEqual([
      ["Get in", 0, 1],
      ["Gear", 0, plan.slots.filter((slot) => slot.pick).length],
      ["Resistance", 0, 0],
      ["Enchants", 0, plan.enchants.length],
      ["Reputation", 0, 0],
      ["Your class's jobs", 0, RAID_DUTIES.warlock.length],
      ["Group make-up", 0, 0],
      [OWNED_COPY.suppliesStage, 0, consumablesFor(prep, "barrow_deeps", "warlock", "demonology").length],
    ]);
    for (const [index, stage] of stages.entries()) {
      const label = RAID_PREP_MESSAGES.stageLabel(index + 1, stage.title, stage.total > 0 ? `${stage.done} / ${stage.total} done` : RAID_STAGE_NOTES[stage.id]);
      expect(header(stage.id).props.accessibilityLabel).toEqual(label);
    }
  });
});

describe("the stages, one open at a time", () => {
  it("opens a stage on a tap and shuts the one that was open", async () => {
    await open();
    await fireEvent.press(header("duties"));
    expect(openStages()).toEqual(["duties"]);
    expect(within(stageBox("entry")).queryByText(BARROW.summary.text)).toBeNull();
    await fireEvent.press(header("group"));
    expect(openStages()).toEqual(["group"]);
    await fireEvent.press(header("group"));
    expect(openStages()).toEqual([]);
  });

  it("goes on to the following stage from the button at the foot of the open one, and the last stage has none", async () => {
    await open();
    const entry = within(stageBox("entry"));
    await fireEvent.press(entry.getByRole("button", { name: RAID_PREP_MESSAGES.nextStage(2, "Gear") }));
    expect(openStages()).toEqual(["gear"]);
    await openStage("supplies");
    expect(within(stageBox("supplies")).queryByRole("button", { name: /^Next: / })).toBeNull();
  });

  it("opens the stage still to do from the summary", async () => {
    await open();
    await fireEvent.press(header("group"));
    await fireEvent.press(within(screen.getByTestId(T.summary, HIDDEN)).getByRole("button", { name: RAID_PREP_MESSAGES.goToNextLabel(1, "Get in") }));
    expect(openStages()).toEqual(["entry"]);
  });

  it("starts on the next stage to do: with the level reached it is Gear", async () => {
    saveGear({ level: 60 });
    await open();
    expect(openStages()).toEqual(["gear"]);
  });

  it("keeps a stage open when a tick finishes it, and says so once, with what is next", async () => {
    saveGear({ level: 60 });
    await open();
    await openStage("duties");
    const duties = within(stageBox("duties"));
    await act(async () => {});
    const boxes = duties.getAllByTestId(T.duty);
    for (const box of boxes) await fireEvent.press(box);
    await settle();
    expect(openStages()).toEqual(["duties"]);
    const done = announce.mock.calls.filter(([message]) => message.includes("done."));
    expect(done).toEqual([[RAID_PREP_MESSAGES.stageDone("Your class's jobs", "Gear"), expect.anything()]]);
    expect(duties.getByText(`${RAID_DUTIES.warlock.length} / ${RAID_DUTIES.warlock.length} done`, HIDDEN)).toBeTruthy();
  });

  it("says nothing about a stage when the screen opens or when a count only moves", async () => {
    saveGear({ level: 60 });
    await open();
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("done."))).toEqual([]);
    await openStage("duties");
    await fireEvent.press(within(stageBox("duties")).getAllByTestId(T.duty)[0]);
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("done."))).toEqual([]);
  });
});

describe("choosing the raid", () => {
  it("shows Hyjal Summit's facts and its boss list, and Barrow Deeps' note that bosses aren't published", async () => {
    await open();
    const barrow = within(stageBox("entry"));
    for (const fact of [BARROW.summary, BARROW.entrance, BARROW.entry]) expect(barrow.getByText(fact.text)).toBeTruthy();
    expect(barrow.getByText(RAID_PREP_COPY.bossesNotPublished)).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }));
    const hyjal = within(stageBox("entry"));
    for (const fact of [HYJAL.summary, HYJAL.entrance, HYJAL.entry]) expect(hyjal.getByText(fact.text)).toBeTruthy();
    expect(hyjal.queryByText(RAID_PREP_COPY.bossesNotPublished)).toBeNull();
    expect(hyjal.queryByText(prep.hyjalBosses.join(", "))).toBeNull();
    await fireEvent.press(hyjal.getByRole("button", { name: RAID_PREP_COPY.bossesInOrder(13) }));
    expect(hyjal.getByText(prep.hyjalBosses.join(", "))).toBeTruthy();
    expect(prep.hyjalBosses).toHaveLength(13);
  });

  it("writes the pick to the link, remembers it, and starts on it next time", async () => {
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }));
    expect(screen).toHaveSearchParams({ raid: "hyjal_summit" });
    expect(readStored(RAID_PREP_LAST_RAID_STORAGE_KEY, (raw) => raw as string, "")).toBe("hyjal_summit");
  });

  it("opens on the raid picked last time when the link names none", async () => {
    writeStored(RAID_PREP_LAST_RAID_STORAGE_KEY, "hyjal_summit");
    await open();
    expect(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId(T.note, HIDDEN)).toBeNull();
  });

  it("opens on the raid the link names, not the one remembered", async () => {
    writeStored(RAID_PREP_LAST_RAID_STORAGE_KEY, "hyjal_summit");
    await open("?raid=barrow_deeps");
    expect(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(BARROW.name, BARROW.size) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId(T.note, HIDDEN)).toBeNull();
  });

  it("treats an empty ?raid= as naming nothing: the remembered raid, and no note", async () => {
    writeStored(RAID_PREP_LAST_RAID_STORAGE_KEY, "hyjal_summit");
    await open("?raid=");
    expect(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId(T.note, HIDDEN)).toBeNull();
  });

  it("starts the open stage and the counts over for another raid", async () => {
    saveGear({ level: 60 });
    await open();
    await fireEvent.press(header("group"));
    await fireEvent.press(screen.getByRole("radio", { name: RAID_PREP_MESSAGES.raidOption(HYJAL.name, HYJAL.size) }));
    expect(openStages()).toEqual(["gear"]);
  });

  it("says Onyxia's Lair isn't in the app yet and shows the first raid, for a link that names it", async () => {
    const onyxia = RAID_PREP_RAIDS.find((raid) => raid.key === "onyxia")!;
    await open("?raid=onyxia");
    expect(screen.getByTestId(T.note, HIDDEN)).toHaveTextContent(RAID_PREP_MESSAGES.notInApp(onyxia.name, BARROW.name));
    expect(screen.getByTestId(T.summary, HIDDEN)).toHaveTextContent(`${BARROW.name}:`, { exact: false });
    expect(screen.queryByText(onyxia.summary.text)).toBeNull();
  });

  it("says so for a raid it doesn't know", async () => {
    await open("?raid=nowhere");
    expect(screen.getByTestId(T.note, HIDDEN)).toHaveTextContent(RAID_PREP_MESSAGES.unknownRaid(BARROW.name));
  });

  it("opens the raid a link names, without a note", async () => {
    await open("?raid=hyjal_summit");
    expect(screen.queryByTestId(T.note, HIDDEN)).toBeNull();
    expect(within(stageBox("entry")).getByText(HYJAL.summary.text)).toBeTruthy();
  });
});

describe("Get in", () => {
  it("takes the level, says what it means, and counts it", async () => {
    await open();
    const entry = within(stageBox("entry"));
    expect(screen.getByTestId(T.level, HIDDEN)).toHaveTextContent("Every open raid needs level 60: enter yours to tick it off.");
    const field = entry.getByLabelText(RAID_PREP_COPY.yourLevel, HIDDEN);
    await fireEvent.changeText(field, "60");
    await fireEvent(field, "blur");
    expect(await screen.findByText("You're level 60.", HIDDEN)).toBeTruthy();
    expect(entry.getByText("1 / 1 done", HIDDEN)).toBeTruthy();
    await fireEvent.changeText(field, "40");
    await fireEvent(field, "blur");
    expect(await screen.findByText("Reach level 60 first.", HIDDEN)).toBeTruthy();
  });

  it("tells where each fact comes from, a tap on the tag saying what it means", async () => {
    await open();
    const entry = within(stageBox("entry"));
    const label = (tag: { provenance: keyof typeof PROVENANCE_LABEL }) => `${PROVENANCE_LABEL[tag.provenance]}${PROVENANCE_BADGE_HINT}`;
    const expected = [BARROW.summary.proof, BARROW.entrance.proof, BARROW.entry.proof, RAID_PREP_PROOF.notAnnounced].map(label);
    expect(entry.getAllByRole("button", { name: new RegExp(PROVENANCE_BADGE_HINT), ...HIDDEN }).map((tag) => tag.props.accessibilityLabel)).toEqual(expect.arrayContaining(expected));
    await fireEvent.press(entry.getAllByRole("button", { name: label(BARROW.entry.proof), ...HIDDEN })[0]);
    expect(await screen.findByText(PROVENANCE_DESCRIPTION[BARROW.entry.proof.provenance], HIDDEN)).toBeTruthy();
    expect(screen.getByText(BARROW.entry.proof.detail!, HIDDEN)).toBeTruthy();
  });
});

describe("Gear and Enchants, from the Pre-raid BiS plan", () => {
  it("lists the picks still missing with an icon and a name that opens the item, and ticks them in the plan's own list", async () => {
    saveGear({ level: 60 });
    await open();
    const plan = await expectedPlan();
    const picks = plan.slots.filter((slot) => slot.pick);
    const gear = within(stageBox("gear"));
    const boxes = await gear.findAllByTestId(T.gearMissing, HIDDEN);
    for (const box of boxes) {
      expect(within(box).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
      expect(within(box).getByTestId(ITEM_SHEET_TEST_IDS.link, HIDDEN)).toBeTruthy();
    }
    expect(boxes).toHaveLength(picks.length);
    const first = picks[0].pick!.ranked.item;
    expect(within(boxes[0]).getByText(first.name, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(boxes[0]).getByRole("checkbox", { name: PRE_BIS_MESSAGES.tickName(ownershipLabel("unknown", false), first.name), ...HIDDEN }));
    expect([...ticked(PRE_BIS_HAVE_STORAGE_KEY)]).toEqual([String(first.id)]);
    expect(gear.getAllByTestId(T.gearMissing, HIDDEN)).toHaveLength(picks.length - 1);
    expect(gear.getByText(`1 / ${picks.length} done`, HIDDEN)).toBeTruthy();
  });

  it("opens Pre-raid BiS plan from the stage", async () => {
    saveGear({ level: 60 });
    await open();
    await fireEvent.press(await within(stageBox("gear")).findByRole("link", { name: RAID_PREP_COPY.gearHowLink, ...HIDDEN }));
    expect(screen).toHavePathname("/wow-forever/pre-bis");
  });

  it("draws the plan's enchants, and counts the ticks as the Pre-raid BiS plan does", async () => {
    await open();
    const plan = await expectedPlan();
    await openStage("enchants");
    const enchants = within(stageBox("enchants"));
    expect(await enchants.findAllByTestId(PRE_BIS_TEST_IDS.enchant, HIDDEN)).toHaveLength(plan.enchants.length);
    expect(enchants.getByText(`0 / ${plan.enchants.length} done`, HIDDEN)).toBeTruthy();
  });
});

describe("the stages with nothing to tick", () => {
  it("say what Blizzard has announced, with where that comes from", async () => {
    await open();
    expect((await openStage("resistance")).getByText(BARROW.resistance.text)).toBeTruthy();
    expect((await openStage("reputation")).getByText(RAID_PREP_COPY.noReputation)).toBeTruthy();
    const group = await openStage("group");
    expect(group.getByText(RAID_PREP_COPY.groupLead)).toBeTruthy();
    for (const note of RAID_GROUP_NOTES[10]) expect(group.getByText(`• ${note}`)).toBeTruthy();
  });

  it("tick a duty of the class, which the stage counts and which is saved for the raid", async () => {
    await open();
    const duties = await openStage("duties");
    expect(duties.getAllByTestId(T.duty)).toHaveLength(RAID_DUTIES.warlock.length);
    await fireEvent.press(duties.getAllByTestId(T.duty)[0]);
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([`barrow_deeps:duty:warlock:${RAID_DUTIES.warlock[0].key}`]);
    expect(duties.getByText(`1 / ${RAID_DUTIES.warlock.length} done`, HIDDEN)).toBeTruthy();
  });
});

describe("Consumables", () => {
  const rows = consumablesFor(prep, "barrow_deeps", "warlock", "demonology");
  const SOUL_SHARD = 6265;
  const MANA_POTION = 13444;
  const NIGHTFIN_SOUP = 13931;
  const HEALTHSTONE = 9421;
  const name = (id: number) => prep.items[String(id)].name;
  const supply = (id: number) => {
    const found = within(stageBox("supplies")).getAllByTestId(T.supply, HIDDEN).find((row) => within(row).queryByText(name(id), HIDDEN) !== null);
    if (!found) throw new Error(`no row for ${id}`);
    return within(found);
  };
  const howTo = async (id: number) => {
    await fireEvent.press(supply(id).getByRole("button", { name: `${RAID_PREP_COPY.howToGet}: ${name(id)}` }));
    return within(supply(id).getByTestId(T.supplyHowTo, HIDDEN));
  };

  it("lists a row per consumable of the class's role, with an icon, the item's name, why and a price or why there is none", async () => {
    serve({ ...noPrices(), [PRICES]: () => ({ status: 200, data: priceList([[MANA_POTION, 5000, name(MANA_POTION)]]) }) });
    await open();
    await openStage("supplies");
    expect(within(stageBox("supplies")).getAllByTestId(T.supply, HIDDEN)).toHaveLength(rows.length);
    const [, tier, why] = rows.find(([id]) => id === MANA_POTION)!;
    expect(supply(MANA_POTION).getByText(`${tier} · ${why}`)).toBeTruthy();
    expect(await supply(MANA_POTION).findByText(auctionPriceText(5000).text, HIDDEN)).toBeTruthy();
    expect(supply(SOUL_SHARD).getByText(RAID_PREP_COPY.noAuction)).toBeTruthy();
    expect(supply(NIGHTFIN_SOUP).getByText(auctionPriceText(undefined).text, HIDDEN)).toBeTruthy();
  });

  it("ticks a supply for this raid only, and counts it", async () => {
    await open();
    await openStage("supplies");
    await fireEvent.press(supply(MANA_POTION).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }));
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([`barrow_deeps:supply:${MANA_POTION}`]);
    expect(within(stageBox("supplies")).getByText(`1 / ${rows.length} done`, HIDDEN)).toBeTruthy();
    expect(supply(MANA_POTION).getByText(OWNED_COPY.supplyTickedByYou)).toBeTruthy();
  });

  it("says how to get a cooked one, and opens its recipe page", async () => {
    await open();
    await openStage("supplies");
    const how = await howTo(NIGHTFIN_SOUP);
    expect(how.getByText(RAID_PREP_COPY.cookIt)).toBeTruthy();
    await fireEvent.press(how.getByRole("link", { name: RAID_PREP_COPY.cookLink }));
    expect(screen).toHavePathname(`/wow-forever/food/${NIGHTFIN_SOUP}`);
  });

  it("says how to get a crafted one: the profession, the materials with their counts, and what they cost at the auction house", async () => {
    const recipe = (await loadConsumableRecipes(prep.items)).get(prep.items[String(MANA_POTION)].craft!.spell)!;
    serve({ ...noPrices(), [PRICES]: () => ({ status: 200, data: priceList(recipe.reagents.map((r) => [r.id, 100, r.name] as [number, number, string])) }) });
    await open();
    await openStage("supplies");
    const how = await howTo(MANA_POTION);
    expect(how.getByText(RAID_PREP_COPY.madeWith)).toBeTruthy();
    expect(how.getByRole("link", { name: RECIPE_PROFESSION_LABELS.alchemy })).toBeTruthy();
    expect(how.queryByText("alchemy")).toBeNull();
    for (const reagent of recipe.reagents) {
      expect(how.getAllByText(`${reagent.count}x`, HIDDEN).length).toBeGreaterThan(0);
      expect(how.getByText(reagent.name, HIDDEN)).toBeTruthy();
    }
    const cost = recipe.reagents.reduce((total, r) => total + r.count * 100, 0);
    expect(await how.findByText(priceParts(cost).text, HIDDEN)).toBeTruthy();
    expect(how.getByText(RAID_PREP_COPY.materialsAtAuction, HIDDEN)).toBeTruthy();
  });

  it("says how to get one a class makes itself, in the website's words", async () => {
    await open();
    await openStage("supplies");
    expect((await howTo(HEALTHSTONE)).getByText(CLASS_MADE_NOTES[HEALTHSTONE])).toBeTruthy();
  });

  it("lists where a drop or a vendor item comes from, and says so when the data has nothing", async () => {
    const lookup = createSourceLookup(sourcesJson as unknown as RawSourcesFile);
    const plain = (id: number) => !prep.items[String(id)].food && !prep.items[String(id)].craft && !CLASS_MADE_NOTES[id];
    const found = WOW_CLASSES.flatMap((cls) => cls.specs.map((spec) => ({ cls: cls.id, spec: spec.id }))).flatMap((who) =>
      consumablesFor(prep, "barrow_deeps", who.cls, who.spec).filter(([id]) => plain(id)).map(([id]) => ({ ...who, id })),
    );
    const withSources = found.find(({ id }) => hasSources(lookup.reagent(id)))!;
    saveGear({ classId: withSources.cls, specId: withSources.spec });
    await open();
    await openStage("supplies");
    const how = await howTo(withSources.id);
    expect(how.getByText(RAID_PREP_COPY.whereFrom)).toBeTruthy();
    expect(how.queryByText(RAID_PREP_COPY.notInData)).toBeNull();
  });

  it("says where it comes from isn't in the data, for one the data has nothing for", async () => {
    const lookup = createSourceLookup(sourcesJson as unknown as RawSourcesFile);
    const plain = (id: number) => !prep.items[String(id)].food && !prep.items[String(id)].craft && !CLASS_MADE_NOTES[id];
    const who = WOW_CLASSES.flatMap((cls) => cls.specs.map((spec) => ({ cls: cls.id, spec: spec.id }))).flatMap((one) =>
      consumablesFor(prep, "barrow_deeps", one.cls, one.spec).filter(([id]) => plain(id) && !hasSources(lookup.reagent(id))).map(([id]) => ({ ...one, id })),
    )[0];
    expect(who).toBeDefined();
    saveGear({ classId: who.cls, specId: who.spec });
    await open();
    await openStage("supplies");
    expect((await howTo(who.id)).getByText(RAID_PREP_COPY.notInData)).toBeTruthy();
  });

  it("ticks what the saved bags hold, says how many and where, and a tap on it says it isn't packed", async () => {
    selectTestCharacter();
    saveGear({ level: 60 });
    const savedAt = Date.now() - 60_000;
    uploadsValue.write({ ...NO_UPLOADS, bags: { "test character": { character: "Test Character", savedAt, items: { [String(MANA_POTION)]: { bags: 3, bank: 0, mail: 0, auctions: 0, unbound: 0 } } } } });
    serve({ ...noPrices(), "GET /wow/characters/test-character": () => ({ status: 200, data: testCharacter() }) });
    await open();
    await openStage("supplies");
    const potion = supply(MANA_POTION);
    expect(potion.getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }).props.accessibilityState).toMatchObject({ checked: true });
    expect(potion.getByTestId(T.supplyHeld, HIDDEN)).toHaveTextContent(OWNED_COPY.inBags(3));
    expect(potion.queryByText(OWNED_COPY.supplyTickedByYou)).toBeNull();
    expect(supply(NIGHTFIN_SOUP).getByTestId(T.supplyHeld, HIDDEN)).toHaveTextContent(OWNED_COPY.noneInBags);
    expect(within(stageBox("supplies")).getByText(`1 / ${rows.length} done`, HIDDEN)).toBeTruthy();
    await fireEvent.press(potion.getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }));
    expect(supply(MANA_POTION).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }).props.accessibilityState).toMatchObject({ checked: false });
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([`barrow_deeps:unpacked:${MANA_POTION}:${savedAt}`]);
  });

  it("unticks them all in one tap, says how many, and Undo puts back exactly those", async () => {
    await open();
    await openStage("supplies");
    const button = within(stageBox("supplies")).getByTestId(T.untickAll, HIDDEN);
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    for (const id of [MANA_POTION, NIGHTFIN_SOUP]) await fireEvent.press(supply(id).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(id)) }));
    const saved = [...ticked(RAID_PREP_STORAGE_KEY)].sort();
    expect(saved).toHaveLength(2);
    await fireEvent.press(within(stageBox("supplies")).getByTestId(T.untickAll, HIDDEN));
    expect(ticked(RAID_PREP_STORAGE_KEY).size).toBe(0);
    expect(await screen.findByText(RAID_PREP_MESSAGES.untickedAll(2))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect([...ticked(RAID_PREP_STORAGE_KEY)].sort()).toEqual(saved);
  });

  it("leaves another raid's ticks alone, both when unticking all and when undoing", async () => {
    const elsewhere = `hyjal_summit:supply:${MANA_POTION}`;
    stringIdStore(RAID_PREP_STORAGE_KEY).toggle(elsewhere);
    await open();
    await openStage("supplies");
    await fireEvent.press(supply(MANA_POTION).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }));
    await fireEvent.press(within(stageBox("supplies")).getByTestId(T.untickAll, HIDDEN));
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([elsewhere]);
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect([...ticked(RAID_PREP_STORAGE_KEY)].sort()).toEqual([`barrow_deeps:supply:${MANA_POTION}`, elsewhere].sort());
  });

  it("puts back what was unticked even when one of them was ticked again before Undo", async () => {
    await open();
    await openStage("supplies");
    for (const id of [MANA_POTION, NIGHTFIN_SOUP]) await fireEvent.press(supply(id).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(id)) }));
    const saved = [...ticked(RAID_PREP_STORAGE_KEY)].sort();
    await fireEvent.press(within(stageBox("supplies")).getByTestId(T.untickAll, HIDDEN));
    await fireEvent.press(supply(MANA_POTION).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }));
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect([...ticked(RAID_PREP_STORAGE_KEY)].sort()).toEqual(saved);
  });

  it("unticks what the saved bags tick for you by marking it not packed, and Undo takes that mark away", async () => {
    selectTestCharacter();
    saveGear({ level: 60 });
    const savedAt = Date.now() - 60_000;
    uploadsValue.write({ ...NO_UPLOADS, bags: { "test character": { character: "Test Character", savedAt, items: { [String(MANA_POTION)]: { bags: 3, bank: 0, mail: 0, auctions: 0, unbound: 0 } } } } });
    serve({ ...noPrices(), "GET /wow/characters/test-character": () => ({ status: 200, data: testCharacter() }) });
    await open();
    await openStage("supplies");
    expect(ticked(RAID_PREP_STORAGE_KEY).size).toBe(0);
    await fireEvent.press(within(stageBox("supplies")).getByTestId(T.untickAll, HIDDEN));
    expect([...ticked(RAID_PREP_STORAGE_KEY)]).toEqual([`barrow_deeps:unpacked:${MANA_POTION}:${savedAt}`]);
    expect(await screen.findByText(RAID_PREP_MESSAGES.untickedAll(1))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(ticked(RAID_PREP_STORAGE_KEY).size).toBe(0);
    expect(supply(MANA_POTION).getByRole("checkbox", { name: OWNED_COPY.haveLabel(name(MANA_POTION)) }).props.accessibilityState).toMatchObject({ checked: true });
  });
});

describe("loading and failing, each in place", () => {
  it("draws the screen's outline while the raid list loads: the notice, the summary and the eight stages shut", async () => {
    let release: () => void = () => undefined;
    const real = await jest.requireActual<{ loadRaidPrep: typeof loadRaidPrep }>("@mygamingassistant/api-client/wow/lib/raidPrep/loadRaidPrep").loadRaidPrep();
    loadPrep.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(real))));
    await renderApp(PAGE);
    const outline = await screen.findByTestId(T.skeleton, HIDDEN);
    expect(screen.getByLabelText(RAID_PREP_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(outline.props.accessibilityLabel).toBe(RAID_PREP_MESSAGES.loading);
    expect(screen.queryByTestId(`${T.stage}-entry`, HIDDEN)).toBeNull();
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
    release();
    await screen.findByTestId(T.summary, HIDDEN);
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(new RegExp(`^${T.stage}-[a-z]+$`), HIDDEN)).toHaveLength(stageIds.length);
  });

  it("offers Try again where the stages would be when the raid list can't load, and shows them after", async () => {
    loadPrep.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(RAID_PREP_COPY.loadError)).toBeTruthy();
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await screen.findByTestId(T.summary, HIDDEN);
    expect(screen.queryByText(RAID_PREP_COPY.loadError)).toBeNull();
    expect(loadPrep).toHaveBeenCalledTimes(2);
  });

  it("shows an outline in the Gear stage while the plan loads, and the stage's header says so", async () => {
    saveGear({ level: 60 });
    const plan = await expectedPlan();
    let release: () => void = () => undefined;
    loadPlan.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await open();
    expect(header("gear").props.accessibilityLabel).toBe(RAID_PREP_MESSAGES.stageLabel(2, "Gear", RAID_PREP_MESSAGES.planLoading));
    await openStage("gear");
    expect(within(stageBox("gear")).getByTestId(T.planSkeleton, HIDDEN)).toBeTruthy();
    release();
    expect((await within(stageBox("gear")).findAllByTestId(T.gearMissing, HIDDEN)).length).toBeGreaterThan(0);
    expect(screen.queryByTestId(T.planSkeleton, HIDDEN)).toBeNull();
  });

  it("offers Try again in the Gear and Enchants stages when the plan can't be built, and fills both after", async () => {
    saveGear({ level: 60 });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    loadPlan.mockRejectedValueOnce(new Error("no quests"));
    await open();
    expect(header("gear").props.accessibilityLabel).toBe(RAID_PREP_MESSAGES.stageLabel(2, "Gear", RAID_PREP_MESSAGES.planFailed));
    await openStage("gear");
    expect(await within(stageBox("gear")).findByText(RAID_PREP_COPY.planError)).toBeTruthy();
    await openStage("enchants");
    expect(within(stageBox("enchants")).getByText(RAID_PREP_COPY.planError)).toBeTruthy();
    await fireEvent.press(within(stageBox("enchants")).getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect((await within(stageBox("enchants")).findAllByTestId(PRE_BIS_TEST_IDS.enchant, HIDDEN)).length).toBeGreaterThan(0);
    await openStage("gear");
    expect((await within(stageBox("gear")).findAllByTestId(T.gearMissing, HIDDEN)).length).toBeGreaterThan(0);
    expect(loadPlan).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("offers Try again in the Gear stage when the item list can't load", async () => {
    saveGear({ level: 60 });
    loadGear.mockRejectedValueOnce(new Error("offline"));
    await open();
    await openStage("gear");
    expect(await within(stageBox("gear")).findByText(RAID_PREP_COPY.planError)).toBeTruthy();
    await fireEvent.press(within(stageBox("gear")).getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect((await within(stageBox("gear")).findAllByTestId(T.gearMissing, HIDDEN)).length).toBeGreaterThan(0);
    expect(loadGear).toHaveBeenCalledTimes(2);
  });

  it("offers Try again in the Consumables stage when the recipes can't load, keeps the rows, and loads them again from there", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    loadRecipes.mockRejectedValueOnce(new Error("offline"));
    await open();
    await openStage("supplies");
    const supplies = within(stageBox("supplies"));
    expect(await supplies.findByText(RAID_PREP_MESSAGES.recipesFailed)).toBeTruthy();
    expect(supplies.getAllByTestId(T.supply, HIDDEN)).toHaveLength(consumablesFor(prep, "barrow_deeps", "warlock", "demonology").length);
    await fireEvent.press(supplies.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await act(async () => {});
    expect(supplies.queryByText(RAID_PREP_MESSAGES.recipesFailed)).toBeNull();
    expect(loadRecipes).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("says the consumables are shown without prices when the prices can't load, and tries again from there", async () => {
    let fail = true;
    serve({ ...noPrices(), [PRICES]: () => (fail ? { status: 500, data: {} } : { status: 200, data: priceList([[13444, 5000, "Major Mana Potion"]]) }) });
    await open();
    await openStage("supplies");
    expect(await within(stageBox("supplies")).findByText(RAID_PREP_COPY.withoutPrices, { exact: false, ...HIDDEN })).toBeTruthy();
    fail = false;
    await fireEvent.press(within(stageBox("supplies")).getByRole("button", { name: RETRY_MESSAGES.retry }));
    expect(await within(stageBox("supplies")).findByText(auctionPriceText(5000).text, HIDDEN)).toBeTruthy();
  });
});

describe("the screen's own settings, links and layout", () => {
  it("starts from the selected character, with the way back to it", async () => {
    selectTestCharacter();
    serve({ ...noPrices(), "GET /wow/characters/test-character": () => ({ status: 200, data: testCharacter() }) });
    await open();
    expect(await screen.findByText(/Test Character/, HIDDEN)).toBeTruthy();
    expect(within(screen.getByTestId(T.settings, HIDDEN)).queryByLabelText(/^Level/)).toBeNull();
  });

  it("lists the sources at the foot, and opens a Blizzard article outside the app", async () => {
    await open();
    const sources = within(screen.getByTestId(T.sources, HIDDEN));
    expect(sources.getByText(RAID_PREP_COPY.checked(prep.generatedAt, prep.apiBuild, prep.clientBuild))).toBeTruthy();
    expect(sources.getByText(RAID_PREP_COPY.otherRaids(prep.otherRaidMaps))).toBeTruthy();
    await fireEvent.press(sources.getByRole("link", { name: "Blizzard: raids now live" }));
    expect(openURL).toHaveBeenCalledWith("https://news.blizzard.com/en-us/article/24320506/world-of-warcraft-forever-raids-now-live");
  });

  describe.each([
    [1, "row", "keeps the raid picker in a row at the normal text size"],
    [2, "column", "stacks the raid picker one to a row at the largest text size"],
  ])("at text scale %s", (fontScale, expected, title) => {
    it(title, async () => {
      const before = Dimensions.get("window");
      Dimensions.set({ window: { ...before, fontScale } });
      try {
        await open();
        const picker = screen.getByLabelText(RAID_PREP_MESSAGES.raidLabel, HIDDEN);
        expect([picker.props.style].flat(Infinity).find((style) => style?.flexDirection)?.flexDirection).toBe(expected);
      } finally {
        await act(async () => Dimensions.set({ window: before }));
      }
    });
  });
});

describe("the summary and the stage to start on, while a count is on its way", () => {
  it("names no stage until the plan has settled, then names the one to do and goes to it, with a name that says which", async () => {
    saveGear({ level: 60 });
    const plan = await expectedPlan();
    let release: () => void = () => undefined;
    loadPlan.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await open();
    const summary = within(screen.getByTestId(T.summary, HIDDEN));
    expect(summary.getByText(RAID_PREP_MESSAGES.loadingSummary(BARROW.name))).toBeTruthy();
    expect(summary.queryByRole("button", { name: /^Go to it/ })).toBeNull();
    expect(openStages()).toEqual([]);
    release();
    expect(await summary.findByRole("button", { name: RAID_PREP_MESSAGES.goToNextLabel(2, "Gear") })).toBeTruthy();
    expect(openStages()).toEqual(["gear"]);
  });

  it("waits for the selected character's worn gear before choosing, so worn items count toward Gear", async () => {
    selectTestCharacter();
    saveGear({ level: 60 });
    const plan = await expectedPlan();
    const worn = plan.slots.flatMap((slot) => (slot.pick ? [slot.pick.ranked.item] : []));
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    serve({
      ...noPrices(),
      "GET /wow/characters/test-character": async () => {
        await held;
        return { status: 200, data: testCharacter({ items: worn.map((item) => ({ ...testCharacter().items[0], item_id: item.id, name: item.name })) }) };
      },
    });
    await open();
    expect(openStages()).toEqual([]);
    answer();
    await within(stageBox("gear")).findByText(`${plan.slots.filter((slot) => slot.pick).length} / ${plan.slots.filter((slot) => slot.pick).length} done`, HIDDEN);
    expect(openStages()).toEqual(["enchants"]);
  });

  it("opens the stage again for Go to it when it is already the open one", async () => {
    saveGear({ level: 60 });
    await open();
    const [first] = openStages();
    const gear = stageBox(first);
    expect(gear).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(T.summary, HIDDEN)).getByRole("button", { name: /^Go to it/ }));
    expect(openStages()).toEqual([first]);
  });
});

describe("the Gear tick, the level and the Enchants stage", () => {
  const announced = () => announceNow.mock.calls.map(([message]) => message);

  it("says a Gear pick was ticked, and Undo brings it back", async () => {
    saveGear({ level: 60 });
    await open();
    const plan = await expectedPlan();
    const picks = plan.slots.filter((slot) => slot.pick);
    const first = picks[0].pick!.ranked.item;
    const gear = within(stageBox("gear"));
    const boxes = await gear.findAllByTestId(T.gearMissing, HIDDEN);
    await fireEvent.press(within(boxes[0]).getByRole("checkbox", { name: PRE_BIS_MESSAGES.tickName(OWNED_COPY.unknown, first.name), ...HIDDEN }));
    expect(await screen.findByText(RAID_PREP_MESSAGES.gearTicked(first.name))).toBeTruthy();
    expect(gear.getAllByTestId(T.gearMissing, HIDDEN)).toHaveLength(picks.length - 1);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(ticked(PRE_BIS_HAVE_STORAGE_KEY).size).toBe(0);
    expect(gear.getAllByTestId(T.gearMissing, HIDDEN)).toHaveLength(picks.length);
  });

  it("keeps a tick's words and its name the same ticked or not, the name starting with the words shown", async () => {
    saveGear({ level: 60 });
    await open();
    await openStage("enchants");
    const plan = await expectedPlan();
    const enchants = await within(stageBox("enchants")).findAllByTestId(PRE_BIS_TEST_IDS.enchant, HIDDEN);
    const named = PRE_BIS_MESSAGES.tickName(OWNED_COPY.unknown, plan.enchants[0].best.recipe.name);
    const tick = () => within(enchants[0]).getByRole("checkbox", { name: named });
    expect(tick().props.accessibilityState).toMatchObject({ checked: false });
    expect(within(tick()).getByText(OWNED_COPY.unknown)).toBeTruthy();
    await fireEvent.press(tick());
    expect(tick().props.accessibilityState).toMatchObject({ checked: true });
    expect(within(tick()).getByText(OWNED_COPY.unknown)).toBeTruthy();
    expect(tick().props.accessibilityLabel.startsWith(OWNED_COPY.unknown)).toBe(true);
  });

  it("reads the level out when it is set, once, and when it is cleared", async () => {
    await open();
    const field = within(stageBox("entry")).getByLabelText(RAID_PREP_COPY.yourLevel, HIDDEN);
    await fireEvent.changeText(field, "60");
    await fireEvent(field, "blur");
    await screen.findByText("You're level 60.", HIDDEN);
    expect(announced().filter((message) => message === PLAYER_SETTINGS_COPY.levelSet(60))).toEqual([PLAYER_SETTINGS_COPY.levelSet(60)]);
    await fireEvent.changeText(field, "");
    await fireEvent(field, "blur");
    await screen.findByText(levelText(null), HIDDEN);
    expect(announced()).toContain(PLAYER_SETTINGS_COPY.levelSet(null));
  });

  it("does not draw an Enchants heading under the stage's own header", async () => {
    await open();
    await openStage("enchants");
    await within(stageBox("enchants")).findAllByTestId(PRE_BIS_TEST_IDS.enchant, HIDDEN);
    expect(within(stageBox("enchants")).queryByRole("header", { name: PRE_BIS_COPY.sections.enchants.heading, ...HIDDEN })).toBeNull();
  });
});
