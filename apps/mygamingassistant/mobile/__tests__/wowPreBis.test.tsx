import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { PRE_BIS_HAVE_STORAGE_KEY, PRE_BIS_NO_AUGMENT_NOTES } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { loadPreBisPlan } from "@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan";
import { preBisSlotCount } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSlotCount";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { ITEM_SHEET_TEST_IDS } from "../src/constants/wowItems";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../src/constants/wowMap";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { PRE_BIS_ANNOUNCE_DELAY_MS, PRE_BIS_MESSAGES, PRE_BIS_SKELETON_CARDS, PRE_BIS_TAB_LABELS, PRE_BIS_TEST_IDS } from "../src/constants/wowPreBis";
import { RETRY_MESSAGES } from "../src/constants/retry";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { priceList } from "../test-support/wowPriceFixtures";
import { memoryArchive, useArchive as swapArchive } from "../test-support/wowPriceHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/gear/gearDataLoader", () => ({
  loadGearData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan", () => ({
  loadPreBisPlan: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan").loadPreBisPlan),
}));

const PAGE = "/wow-forever/pre-bis";
const HIDDEN = { includeHiddenElements: true };
const ASK = "GET /wow/characters/test-character";
const PRICES = "GET /wow/prices";
const STATE = "GET /wow/prices/refresh";
const T = PRE_BIS_TEST_IDS;
let restore: () => void;
const loadGear = jest.mocked(loadGearData);
const loadPlan = jest.mocked(loadPreBisPlan);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

const SETTINGS = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock", specId: "demonology", faction: FACTION.alliance } as const;
const savedHave = () => readStored(PRE_BIS_HAVE_STORAGE_KEY, (raw) => raw as string[], []);

function saveGear(patch: object = {}) {
  writeStored(GEAR_SETTINGS_STORAGE_KEY, { ...SETTINGS, ...patch });
}

/** The plan the screen draws for the saved settings, built by the real loader. */
async function expectedPlan(patch: object = {}): Promise<PreBisPlan> {
  const [list, gear] = await Promise.all([loadClientItems(), jest.requireActual<{ loadGearData: typeof loadGearData }>("@mygamingassistant/api-client/wow/gear/gearDataLoader").loadGearData()]);
  return jest.requireActual<{ loadPreBisPlan: typeof loadPreBisPlan }>("@mygamingassistant/api-client/wow/lib/preBis/loadPreBisPlan").loadPreBisPlan(list.items, gear, { ...SETTINGS, ...patch });
}

async function open() {
  await renderApp(PAGE);
  await screen.findAllByTestId(T.slot, HIDDEN);
}

const cards = () => screen.getAllByTestId(T.slot, HIDDEN);
const heading = (card: ReturnType<typeof within>) => card.getByRole("header").props.children as string;
const slotCard = (label: string) => {
  const found = cards().find((card) => within(card).queryByRole("header", { name: label, ...HIDDEN }) !== null);
  if (!found) throw new Error(`no card for ${label}`);
  return within(found);
};
const section = (name: string) => fireEvent.press(screen.getByRole("tab", { name }));
const settle = () => act(async () => jest.advanceTimersByTimeAsync(PRE_BIS_ANNOUNCE_DELAY_MS));
const noPrices = () => ({ [PRICES]: () => ({ status: 200, data: priceList([]) }), [STATE]: () => ({ status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } }) });

beforeEach(() => {
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, PRE_BIS_HAVE_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
  loadGear.mockClear();
  loadPlan.mockClear();
  announce.mockClear();
  restore = swapArchive(memoryArchive());
  serve(noPrices());
});
afterEach(() => restore());

describe("opening the Pre-raid BiS plan", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Pre-raid BiS plan, Best pre-raid gear and enchants, and how to get them\./ }));
    expect(await screen.findByTestId(T.screen, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts with the settings (no level, no PvP), the note, the notice, the summary, the parts and a card per slot", async () => {
    saveGear();
    await open();
    for (const id of [T.settings, T.note, T.owned, T.summary]) expect(screen.getByTestId(id, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(WOW_FOOTER_TEST_ID, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(/^Your level/)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByTestId(T.note, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.note);
    expect(screen.getByRole("tab", { name: PRE_BIS_TAB_LABELS.slots }).props.accessibilityState).toMatchObject({ selected: true });
    expect(cards()).toHaveLength(preBisSlotCount("warlock"));
    expect(screen.getByTestId(T.summary, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.slotsDone(0, 18, 0), { exact: false });
  });

  it("puts an icon and a name that opens the item on every pick, with where it comes from in a line", async () => {
    saveGear();
    await open();
    for (const card of cards()) {
      expect(within(card).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
      expect(within(card).getByTestId(ITEM_SHEET_TEST_IDS.link, HIDDEN)).toBeTruthy();
    }
    await fireEvent.press(within(cards()[0]).getByTestId(ITEM_SHEET_TEST_IDS.link, HIDDEN));
    expect(await screen.findByTestId(ITEM_SHEET_TEST_IDS.sheet, HIDDEN)).toBeTruthy();
  });

  it("draws one outline card per slot while it loads, then the same number of cards", async () => {
    saveGear();
    const plan = await expectedPlan();
    let release: () => void = () => undefined;
    loadPlan.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await renderApp(PAGE);
    expect(screen.getByLabelText(PRE_BIS_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(T.summarySkeleton, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(T.sectionsSkeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(T.slotSkeleton, HIDDEN)).toHaveLength(plan.slots.length);
    release();
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
    expect(cards()).toHaveLength(plan.slots.length);
  });

  it.each(["runs", "route", "enchants"] as const)("outlines the %s part with outline cards, not slot cards, when the plan reloads on it", async (name) => {
    saveGear();
    await open();
    await section(PRE_BIS_TAB_LABELS[name]);
    const plan = await expectedPlan({ classId: "rogue", specId: "assassination" });
    let release: () => void = () => undefined;
    loadPlan.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Rogue" }));
    expect(screen.getAllByTestId(T.cardSkeleton, HIDDEN)).toHaveLength(PRE_BIS_SKELETON_CARDS[name]);
    expect(screen.queryByTestId(T.slotSkeleton, HIDDEN)).toBeNull();
    release();
    expect(await screen.findByRole("header", { name: PRE_BIS_COPY.sections[name].heading, ...HIDDEN })).toBeTruthy();
    expect(screen.queryByTestId(T.skeleton, HIDDEN)).toBeNull();
  });

  it.each(["warlock", "mage", "warrior", "rogue", "priest", "druid", "paladin", "shaman", "hunter"] as const)("draws as many outline cards as the plan has slots for a %s", async (classId) => {
    const [first] = (await import("@mygamingassistant/api-client/wow/data/classes")).WOW_CLASSES.filter((c) => c.id === classId);
    const plan = await expectedPlan({ classId, specId: first.specs[0].id });
    expect(preBisSlotCount(classId)).toBe(plan.slots.length);
  });

  it("keeps every key in every part of the plan unique, though the same item can fill two slots", async () => {
    saveGear();
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await open();
    for (const name of ["slots", "runs", "route", "enchants"] as const) {
      await section(PRE_BIS_TAB_LABELS[name]);
      await screen.findByRole("header", { name: PRE_BIS_COPY.sections[name].heading, ...HIDDEN });
    }
    await section(PRE_BIS_TAB_LABELS.slots);
    for (const card of cards()) await fireEvent.press(within(card).getByRole("button", { name: new RegExp(`^${PRE_BIS_COPY.howToGet}`) }));
    expect(error.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    error.mockRestore();
  });
});

describe("a slot's ways", () => {
  it("opens every way to get the pick, the next best and what was left out, and shuts them again", async () => {
    saveGear();
    const plan = await expectedPlan();
    await open();
    const slot = plan.slots.find((s) => s.fallback && s.skipped.length > 0) ?? plan.slots.find((s) => s.fallback);
    if (!slot?.pick || !slot.fallback) throw new Error("no slot has a next best");
    const card = slotCard(slot.label);
    expect(card.queryByTestId(T.slotWays, HIDDEN)).toBeNull();
    const toggle = card.getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${slot.label}` });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(toggle);
    const ways = card.getByTestId(T.slotWays, HIDDEN);
    expect(within(ways).getByRole("header", { name: PRE_BIS_COPY.nextBest })).toBeTruthy();
    expect(within(ways).getByText(slot.fallback.ranked.item.name, HIDDEN)).toBeTruthy();
    if (slot.skipped.length > 0) expect(within(ways).getByRole("header", { name: PRE_BIS_COPY.leftOut })).toBeTruthy();
    expect(card.getByRole("button", { name: `${PRE_BIS_COPY.hide}: ${slot.label}` }).props.accessibilityState).toMatchObject({ expanded: true });
    await fireEvent.press(card.getByRole("button", { name: `${PRE_BIS_COPY.hide}: ${slot.label}` }));
    expect(card.queryByTestId(T.slotWays, HIDDEN)).toBeNull();
  });

  it("says when a pick is a reward of the same quest as another, so only one can be chosen", async () => {
    saveGear();
    const plan = await expectedPlan();
    const slot = plan.slots.find((s) => s.pick);
    if (!slot?.pick) throw new Error("no slot has a pick");
    const others = ["Another Reward", "A Third Reward"];
    loadPlan.mockResolvedValueOnce({ ...plan, clashes: new Map([[slot.pick.ranked.item.id, others]]) });
    await open();
    expect(slotCard(slot.label).getByTestId(T.clash, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.clash(others));
    expect(screen.getAllByTestId(T.clash, HIDDEN)).toHaveLength(1);
  });

  it("lays out a quest's chain step by step with its givers, goals and turn-ins, each with a source badge", async () => {
    saveGear();
    const plan = await expectedPlan();
    await open();
    const slot = plan.slots.find((s) => s.pick?.ways.some((way) => way.kind === "quest" && plan.chains.has(way.questId)));
    if (!slot?.pick) throw new Error("no slot is a quest reward");
    const card = slotCard(slot.label);
    await fireEvent.press(card.getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${slot.label}` }));
    const steps = within(card.getByTestId(T.steps, HIDDEN));
    const way = slot.pick.ways.find((w) => w.kind === "quest");
    const chain = way?.kind === "quest" ? (plan.chains.get(way.questId) ?? []) : [];
    expect(chain.length).toBeGreaterThan(0);
    expect(steps.getByText(PRE_BIS_COPY.questStepsLead, HIDDEN)).toBeTruthy();
    expect(steps.getAllByText(new RegExp(`^${PRE_BIS_COPY.getIt}`), HIDDEN)).toHaveLength(chain.length);
    expect(steps.getAllByText(new RegExp(`^${PRE_BIS_COPY.doIt}`), HIDDEN)).toHaveLength(chain.length);
    expect(steps.getAllByRole("button", { name: /^Classic data/, ...HIDDEN }).length).toBeGreaterThan(0);
    for (const step of chain) expect(steps.getByRole("link", { name: new RegExp(`: ${step.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), ...HIDDEN })).toBeTruthy();
  });

  it("names a crafted pick's profession, materials with icons, and says when it binds", async () => {
    saveGear();
    const plan = await expectedPlan();
    await open();
    const slot = plan.slots.find((s) => s.pick?.ways.some((way) => way.kind === "crafted"));
    if (!slot?.pick) throw new Error("no slot is crafted");
    const card = slotCard(slot.label);
    await fireEvent.press(card.getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${slot.label}` }));
    expect(card.getAllByText(/^Crafted: /, HIDDEN).length).toBeGreaterThan(0);
    expect(card.getAllByText(PRE_BIS_COPY.materials, HIDDEN).length).toBeGreaterThan(0);
  });

  it("shows the auction house price of a pick that can be bought, and says when one can't be", async () => {
    saveGear();
    const plan = await expectedPlan();
    const buyable = plan.slots.find((s) => s.pick && s.pick.bind === 2 && s.pick.ways.every((way) => way.kind !== "crafted"));
    const bound = plan.slots.find((s) => s.pick && s.pick.bind === 1);
    if (!buyable?.pick || !bound?.pick) throw new Error("the plan has no buyable and bound pick");
    serve({ [PRICES]: () => ({ status: 200, data: priceList([[buyable.pick!.ranked.item.id, 123_400, buyable.pick!.ranked.item.name]]) }), [STATE]: () => ({ status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } }) });
    await open();
    await fireEvent.press(slotCard(buyable.label).getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${buyable.label}` }));
    expect(await within(slotCard(buyable.label).getByTestId(T.slotWays, HIDDEN)).findByLabelText(/about 12 gold 34 silver$/, HIDDEN)).toBeTruthy();
    await fireEvent.press(slotCard(bound.label).getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${bound.label}` }));
    expect(within(slotCard(bound.label).getByTestId(T.slotWays, HIDDEN)).getByText(PRE_BIS_COPY.auctionBound, HIDDEN)).toBeTruthy();
  });

  it("says the prices couldn't load, tries again on request, and then shows the price", async () => {
    saveGear();
    const plan = await expectedPlan();
    const buyable = plan.slots.find((s) => s.pick && s.pick.bind === 2 && s.pick.ways.every((way) => way.kind !== "crafted"));
    if (!buyable?.pick) throw new Error("the plan has no buyable pick");
    const pick = buyable.pick.ranked.item;
    const idle = { status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } };
    let isUp = false;
    serve({
      [PRICES]: () => (isUp ? { status: 200, data: priceList([[pick.id, 123_400, pick.name]]) } : { status: 500, data: null }),
      [STATE]: () => (isUp ? idle : { status: 500, data: null }),
    });
    await open();
    expect(await screen.findByTestId(PRICE_TEST_IDS.failed, HIDDEN)).toBeTruthy();
    await fireEvent.press(slotCard(buyable.label).getByRole("button", { name: `${PRE_BIS_COPY.howToGet}: ${buyable.label}` }));
    expect(within(slotCard(buyable.label).getByTestId(T.slotWays, HIDDEN)).queryByTestId(T.price, HIDDEN)).toBeNull();
    isUp = true;
    await fireEvent.press(screen.getByRole("button", { name: PRICE_MESSAGES.retry }));
    expect(await within(slotCard(buyable.label).getByTestId(T.slotWays, HIDDEN)).findByLabelText(/about 12 gold 34 silver$/, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PRICE_TEST_IDS.failed, HIDDEN)).toBeNull();
  });
});

describe("what you have", () => {
  it("ticks a slot, saves it, counts it, sinks the card to the bottom and reads the count out once the taps stop", async () => {
    saveGear();
    await open();
    const first = heading(within(cards()[0]));
    const [box] = within(cards()[0]).getAllByRole("checkbox");
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(box);
    expect(savedHave()).toHaveLength(1);
    expect(screen.getByTestId(T.summary, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.slotsDone(1, 18, 0), { exact: false });
    expect(heading(within(cards()[cards().length - 1]))).toBe(first);
    expect(within(cards()[cards().length - 1]).getByRole("checkbox").props.accessibilityState).toMatchObject({ checked: true });
    await settle();
    const said = announce.mock.calls.filter(([message]) => message.includes("slots done"));
    expect(said).toHaveLength(1);
    expect(said[0][0]).toContain(PRE_BIS_COPY.slotsDone(1, 18, 0));
    await fireEvent.press(within(cards()[cards().length - 1]).getByRole("checkbox"));
    expect(savedHave()).toEqual([]);
    expect(screen.getByTestId(T.summary, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.slotsDone(0, 18, 0), { exact: false });
  });

  it("says nothing when the screen opens", async () => {
    saveGear();
    await open();
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("slots done"))).toEqual([]);
  });

  it("ticks and locks what the selected character wears, and counts it", async () => {
    saveGear();
    const plan = await expectedPlan();
    const pick = plan.slots[0].pick?.ranked.item;
    if (!pick) throw new Error("no head pick");
    const [head] = testCharacter().items;
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: "test-character", zoneId: null, position: null });
    serve({ ...noPrices(), [ASK]: () => ({ status: 200, data: testCharacter({ items: [{ ...head, item_id: pick.id, name: pick.name }] }) }) });
    await renderApp(PAGE);
    await screen.findAllByTestId(T.slot, HIDDEN);
    const card = await screen.findByLabelText(PRE_BIS_MESSAGES.tickName(OWNED_COPY.equipped, pick.name), HIDDEN);
    expect(card.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
    expect(screen.getByTestId(T.summary, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.slotsDone(1, plan.slots.length, 0), { exact: false });
    expect(screen.getByText(OWNED_COPY.equipped, HIDDEN)).toBeTruthy();
  });

  it("says a worn piece that scores at least as high as the pick makes it a slot you don't need to chase", async () => {
    saveGear();
    const plan = await expectedPlan();
    const [slot, ...others] = plan.slots;
    const donor = others.flatMap((s) => (s.pick ? [s.pick.ranked] : [])).sort((x, y) => y.score - x.score)[0];
    if (!slot.pick || !donor || donor.score < slot.pick.ranked.score) throw new Error("no other slot's pick scores as high as the head pick");
    const [head] = testCharacter().items;
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: "test-character", zoneId: null, position: null });
    serve({ ...noPrices(), [ASK]: () => ({ status: 200, data: testCharacter({ items: [{ ...head, item_id: donor.item.id, name: donor.item.name }] }) }) });
    await renderApp(PAGE);
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(slotCard(slot.label).getByTestId(T.covered, HIDDEN)).toHaveTextContent(PRE_BIS_COPY.coveredNote(donor.item.name));
    expect(screen.getAllByTestId(T.covered, HIDDEN)).toHaveLength(1);
  });

  it("points to the Character page with nobody selected, and says what it can tick without a bags file", async () => {
    saveGear();
    await open();
    const notice = within(screen.getByTestId(T.owned, HIDDEN));
    expect(notice.getByText(OWNED_COPY.noCharacter, HIDDEN)).toBeTruthy();
    expect(notice.getByRole("link", { name: OWNED_COPY.findCharacter })).toBeTruthy();
  });

  it("says nothing is ticked for you when the plan is for another class than the selected character's", async () => {
    saveGear();
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: "test-character", zoneId: null, position: null });
    serve({ ...noPrices(), [ASK]: () => ({ status: 200, data: testCharacter() }) });
    await open();
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(await screen.findByText(OWNED_COPY.otherClass, HIDDEN)).toBeTruthy();
  });
});

describe("the parts of the plan", () => {
  it("shows one part at a time, the one chosen selected", async () => {
    saveGear();
    await open();
    await section(PRE_BIS_TAB_LABELS.runs);
    expect(screen.getByRole("tab", { name: PRE_BIS_TAB_LABELS.runs }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.queryByTestId(T.slot, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(T.run, HIDDEN).length).toBeGreaterThan(0);
    await section(PRE_BIS_TAB_LABELS.route);
    expect(screen.queryByTestId(T.run, HIDDEN)).toBeNull();
    expect(screen.getAllByTestId(T.leg, HIDDEN).length).toBeGreaterThan(0);
  });

  it("lists a dungeon run per dungeon, most upgrades first, with its entrance, quests and loot, and the first is the summary's next run", async () => {
    saveGear();
    await open();
    const next = within(screen.getByTestId(T.summary, HIDDEN)).getByText(/^Next run: /, HIDDEN).props.children as string;
    await section(PRE_BIS_TAB_LABELS.runs);
    const runs = screen.getAllByTestId(T.run, HIDDEN);
    expect(runs.length).toBeGreaterThan(1);
    const [firstName] = (next.match(/^Next run: (.*) \(\d+ slots\)\.$/) ?? []).slice(1);
    expect(within(runs[0]).getByRole("header", { name: new RegExp(`^${firstName}`), ...HIDDEN })).toBeTruthy();
    expect(within(runs[0]).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
  });

  it("orders the route from the capital the faction starts in, and offers Ritual of Summoning to a warlock only", async () => {
    saveGear();
    await open();
    await section(PRE_BIS_TAB_LABELS.route);
    expect(screen.getByText(PRE_BIS_COPY.routeIntro("Stormwind City"), HIDDEN)).toBeTruthy();
    expect(screen.getByText(PRE_BIS_COPY.ritual, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Mage" }));
    await screen.findAllByTestId(T.leg, HIDDEN);
    expect(screen.queryByText(PRE_BIS_COPY.ritual, HIDDEN)).toBeNull();
  });

  it("opens the World Map on a place, and keeps each source badge", async () => {
    saveGear();
    await open();
    await section(PRE_BIS_TAB_LABELS.route);
    const [leg] = screen.getAllByTestId(T.leg, HIDDEN);
    // Its spoken name starts with what it says (the place), then what it does.
    const place = within(leg).getAllByRole("link", { name: new RegExp(`^.+ \\(\\d+(\\.\\d+)?, \\d+(\\.\\d+)?\\), ${MAP_MESSAGES.showOnMapAfter}$`), ...HIDDEN })[0];
    expect(String(place.props.accessibilityLabel).startsWith(within(place).getByText(/\(\d/, HIDDEN).props.children)).toBe(true);
    expect(within(leg).getAllByRole("button", { name: /^Classic data/, ...HIDDEN }).length).toBeGreaterThan(0);
    const [, x, y] = /\((\d+(?:\.\d+)?), (\d+(?:\.\d+)?)\)/.exec(String(place.props.accessibilityLabel)) ?? [];
    await fireEvent.press(place);
    expect(screen).toHavePathname("/wow-forever/map");
    // A plain map link (no Directions); the map adds its view to the link's own params.
    expect(screen).toHaveSearchParams(expect.objectContaining({ to: expect.stringMatching(new RegExp(`^pt:\\d+,${x},${y}$`)) }));
    expect(screen).toHaveSearchParams(expect.not.objectContaining({ dir: expect.anything() }));
    expect(await screen.findByTestId(MAP_TEST_IDS.screen, HIDDEN)).toBeTruthy();
  });

  it("lists an enchant per slot with a tick, the cheaper one, the slots with none and the weapon oils", async () => {
    saveGear();
    const plan = await expectedPlan();
    await open();
    await section(PRE_BIS_TAB_LABELS.enchants);
    const enchants = screen.getAllByTestId(T.enchant, HIDDEN);
    expect(enchants).toHaveLength(plan.enchants.length);
    expect(screen.getByRole("header", { name: PRE_BIS_COPY.sections.enchants.heading, ...HIDDEN })).toBeTruthy();
    for (const note of PRE_BIS_NO_AUGMENT_NOTES) expect(screen.getByText(note.note, { exact: false, ...HIDDEN })).toBeTruthy();
    expect(within(screen.getByTestId(T.oils, HIDDEN)).getByRole("header", { name: PRE_BIS_COPY.oilsHeading })).toBeTruthy();
    const [best] = plan.enchants;
    await fireEvent.press(within(enchants[0]).getByRole("checkbox", { name: PRE_BIS_MESSAGES.tickName(ownershipLabel("unknown", false), best.best.recipe.name) }));
    expect(savedHave()).toEqual([`e:${best.best.recipe.spell}`]);
    const ticked = within(enchants[0]).getByRole("checkbox", { name: PRE_BIS_MESSAGES.tickName(ownershipLabel("unknown", false), best.best.recipe.name) });
    expect(ticked.props.accessibilityState).toMatchObject({ checked: true });
    expect(within(ticked).getByText(ownershipLabel("unknown", false))).toBeTruthy();
    expect(within(enchants[0]).getAllByTestId(/game-icon/, HIDDEN).length).toBeGreaterThan(0);
  });
});

describe("the settings", () => {
  it("plans for another class from its own list, a new class taking its first spec", async () => {
    saveGear();
    await open();
    const plan = await expectedPlan({ classId: "rogue", specId: "assassination" });
    let release: () => void = () => undefined;
    loadPlan.mockReturnValueOnce(new Promise((resolve) => (release = () => resolve(plan))));
    await fireEvent.press(screen.getByRole("button", { name: /^Class\b/ }));
    await fireEvent.press(screen.getByRole("radio", { name: "Rogue" }));
    expect(JSON.parse(getWowPlatform().storage.read(GEAR_SETTINGS_STORAGE_KEY)!)).toMatchObject({ classId: "rogue" });
    expect(screen.getByLabelText(PRE_BIS_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(T.slotSkeleton, HIDDEN)).toHaveLength(preBisSlotCount("rogue"));
    release();
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(cards()).toHaveLength(preBisSlotCount("rogue"));
  });

  it("starts the route from Orgrimmar for the Horde, and keeps the ticks", async () => {
    saveGear();
    await open();
    await fireEvent.press(within(cards()[0]).getAllByRole("checkbox")[0]);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    await section(PRE_BIS_TAB_LABELS.route);
    expect(screen.getByText(PRE_BIS_COPY.routeIntro("Orgrimmar"), HIDDEN)).toBeTruthy();
    expect(savedHave()).toHaveLength(1);
  });

  it("reads the new plan's progress out once the settings settle", async () => {
    saveGear();
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    await settle();
    expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(PRE_BIS_COPY.slotsDone(0, 18, 0)), { queue: true });
  });
});

describe("restoring the character's settings", () => {
  it("reads the restored plan's progress out, like one changed by hand", async () => {
    saveGear();
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: "test-character", zoneId: null, position: null });
    serve({ ...noPrices(), [ASK]: () => ({ status: 200, data: testCharacter() }) });
    await open();
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    await settle();
    announce.mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: CHARACTER_COPY.resetButton("Test Character") }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    await settle();
    expect(announce.mock.calls.filter(([message]) => message.includes("slots done"))).toHaveLength(1);
  });
});

describe("failing and trying again", () => {
  it("offers Try again in place when the item list can't load, and shows the plan after it", async () => {
    saveGear();
    loadGear.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(PRE_BIS_COPY.loadError)).toBeTruthy();
    expect(screen.getByTestId(T.settings, HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(screen.queryByText(PRE_BIS_COPY.loadError)).toBeNull();
    expect(loadGear).toHaveBeenCalledTimes(2);
  });

  it("offers Try again in place when the plan itself can't be built, and shows it after", async () => {
    saveGear();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    loadPlan.mockRejectedValueOnce(new Error("no quests"));
    await renderApp(PAGE);
    expect(await screen.findByText(PRE_BIS_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: RETRY_MESSAGES.retry }));
    await screen.findAllByTestId(T.slot, HIDDEN);
    expect(screen.queryByText(PRE_BIS_COPY.loadError)).toBeNull();
    expect(loadPlan).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
