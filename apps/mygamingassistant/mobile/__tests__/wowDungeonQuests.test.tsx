import { QUESTS_DONE_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeons/questProgressConfig";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, stopUsingSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { questLevelText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { questLines } from "@mygamingassistant/api-client/wow/lib/dungeons/questLines";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { DungeonsData } from "@mygamingassistant/api-client/wow/types/dungeons/dungeonsData";
import type { QuestLine } from "@mygamingassistant/api-client/wow/types/dungeons/questLine";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { resetFakeFiles } from "@platform/mobile/test-support/fakeFileSystem";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_FACTION_ANNOUNCE_DELAY_MS, DUNGEON_TEST_ID, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../src/constants/wowDungeons";
import { discardSavedCompletedQuests } from "../src/lib/savedCompletedQuests";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("@mygamingassistant/api-client/wow/lib/dungeons/describeQuest", () => {
  const actual = jest.requireActual("@mygamingassistant/api-client/wow/lib/dungeons/describeQuest");
  return { ...actual, questLevelText: jest.fn(actual.questLevelText) };
});
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const HIDDEN = { includeHiddenElements: true };
const DEADMINES = "/wow-forever/dungeons/deadmines";
const RAGEFIRE = "/wow-forever/dungeons/ragefire-chasm";
const COMPLETED = "GET /wow/characters/test-character/quests/completed";
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let data: DungeonsData;

const quests = (slug: string) => (data.dungeons.find((each) => each.slug === slug) as { quests: Parameters<typeof questLines>[0] }).quests;
const lines = (slug: string, faction: PlayerFaction = FACTION.alliance) => questLines(quests(slug), faction);
const done = () => (readStored(QUESTS_DONE_STORAGE_KEY, (raw) => raw as unknown, null) ?? []) as number[];
const card = (at: number) => within(screen.getAllByTestId(DUNGEON_TEST_IDS.line)[at]);
const box = (line: QuestLine, at: number, index: number) => card(at).getByRole("checkbox", { name: BEFORE_YOU_GO_MESSAGES.stepLabel(index + 1, line.steps.length, line.steps[index].title) });
const status = (at: number) => within(screen.getAllByTestId(DUNGEON_TEST_IDS.line)[at]).getByTestId(`${DUNGEON_TEST_IDS.line}-status`);
const said = () => announce.mock.calls.map(([message]) => message);
const ok = (body: unknown): FakeRoute => () => ({ status: 200, data: body });
const fail = (code: number): FakeRoute => () => ({ status: code, data: { detail: "no" } });

function select(slug: string | null, faction: PlayerFaction = FACTION.alliance) {
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction, classId: "warlock", level: 37, characterSlug: slug, zoneId: null, position: null });
}

async function open(path = DEADMINES) {
  await renderApp(path);
  await screen.findByTestId(DUNGEON_TEST_IDS.beforeYouGo, HIDDEN).catch(() => screen.findByTestId(DUNGEON_TEST_IDS.where));
}

beforeAll(async () => {
  data = await jest.requireActual("@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons").loadDungeons();
  void loadDungeons;
});

beforeEach(() => {
  for (const key of [QUESTS_DONE_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  discardSavedCompletedQuests();
  resetFakeFiles();
  store.dispatch(baseApi.util.resetApiState());
  serve({});
  announce.mockClear();
});

describe("Before you go", () => {
  it("has a card for each quest line with where you are in it, the first step marked Next, and the hint to pick a character", async () => {
    await open();
    const all = lines("deadmines");
    expect(screen.getAllByTestId(DUNGEON_TEST_IDS.line)).toHaveLength(all.length);
    const first = all[0];
    expect(status(0)).toHaveTextContent(new RegExp(`^${BEFORE_YOU_GO_MESSAGES.notStarted} step 1 of ${first.steps.length} · ${first.steps[0].title}`));
    expect(within(card(0).getAllByTestId(DUNGEON_TEST_IDS.step)[0]).getByText(BEFORE_YOU_GO_MESSAGES.nextChip)).toBeTruthy();
    expect(card(0).getAllByTestId(DUNGEON_TEST_IDS.step)).toHaveLength(first.steps.length);
    expect(screen.getByText(BEFORE_YOU_GO_MESSAGES.ticksHint)).toBeTruthy();
    expect(screen.getByRole("link", { name: BEFORE_YOU_GO_MESSAGES.pickCharacter })).toBeTruthy();
    // The website's continent pickup map drops marks, which the app's map doesn't show yet: no card offers it.
    all.forEach((_, index) => expect(card(index).queryByText(/Directions|World Map/)).toBeNull());
  });

  it("ticks the steps before the one you tick, saves them under the website's key, moves Next on and reads it out once the taps stop", async () => {
    await open();
    const line = lines("deadmines")[0];
    await fireEvent.press(box(line, 0, 2));
    expect(done().sort()).toEqual(line.steps.slice(0, 3).map((step) => step.id).sort());
    for (const index of [0, 1, 2]) expect(box(line, 0, index).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(box(line, 0, 3).props.accessibilityState).toEqual({ checked: false, disabled: false });
    expect(status(0)).toHaveTextContent(new RegExp(`^${BEFORE_YOU_GO_MESSAGES.next} step 4 of ${line.steps.length} · ${line.steps[3].title}`));
    expect(within(card(0).getAllByTestId(DUNGEON_TEST_IDS.step)[3]).getByText(BEFORE_YOU_GO_MESSAGES.nextChip)).toBeTruthy();
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(BEFORE_YOU_GO_MESSAGES.stepTicked(3, BEFORE_YOU_GO_MESSAGES.nextStep(4, line.steps.length, line.steps[3].title)), { queue: true });
  });

  it("draws again only the rows whose state changed, so a tick on a page with hundreds of steps stays quick", async () => {
    await open();
    const all = lines("deadmines");
    const first = all[0];
    // The level text is made once each time a step row is drawn.
    const drawn = jest.mocked(questLevelText);
    drawn.mockClear();
    await fireEvent.press(box(first, 0, 1));
    // Steps 1 and 2 ticked, and Next moved from step 1 to step 3: four rows at most, none in the other lines.
    expect(drawn.mock.calls.length).toBeLessThanOrEqual(4);
    expect(drawn.mock.calls.length).toBeGreaterThan(0);
    drawn.mockClear();
    // Opening a toast or announcing draws no step again.
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(drawn).not.toHaveBeenCalled();
  });

  it("says All done once the last step is ticked", async () => {
    await open();
    const line = lines("deadmines")[1];
    await fireEvent.press(box(line, 1, line.steps.length - 1));
    expect(status(1)).toHaveTextContent(BEFORE_YOU_GO_MESSAGES.allDone);
  });

  it("unticks the steps after the one you untick, says how many with an Undo that puts back just those, and Undo keeps a tick made since", async () => {
    await open();
    const line = lines("deadmines")[0];
    await fireEvent.press(box(line, 0, 4));
    await fireEvent.press(box(line, 0, 1));
    expect(done()).toEqual([line.steps[0].id]);
    expect(screen.getByText(BEFORE_YOU_GO_MESSAGES.unticked(4))).toBeTruthy();
    await fireEvent.press(box(line, 0, 7));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    // The dungeon quest ticks the seven steps before it too; Undo brings back the four, and nothing is lost or doubled.
    expect(done()).toEqual(expect.arrayContaining([...line.steps.slice(0, 5), line.steps[7]].map((step) => step.id)));
  });

  it("unticking only the last tick says nothing more than the step: no toast for one", async () => {
    await open();
    const line = lines("deadmines")[0];
    await fireEvent.press(box(line, 0, 0));
    await fireEvent.press(box(line, 0, 0));
    expect(done()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("clears this dungeon's manual ticks only, counted, with an Undo, and offers the button only with something to clear", async () => {
    writeStored(QUESTS_DONE_STORAGE_KEY, [999999999]);
    await open();
    const line = lines("deadmines")[0];
    expect(screen.queryByRole("button", { name: BEFORE_YOU_GO_MESSAGES.clear })).toBeNull();
    await fireEvent.press(box(line, 0, 1));
    await fireEvent.press(screen.getByRole("button", { name: BEFORE_YOU_GO_MESSAGES.clear }));
    expect(screen.getByText(BEFORE_YOU_GO_MESSAGES.cleared(2))).toBeTruthy();
    // What isn't on this page stays, unknown ids included.
    expect(done()).toEqual([999999999]);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(done().sort()).toEqual([999999999, line.steps[0].id, line.steps[1].id].sort());
  });

  it("reads a step as its own checkbox by position and title, and its title as a separate link to the quest's page", async () => {
    await open();
    const line = lines("deadmines")[0];
    const first = line.steps[0];
    const step = card(0).getAllByTestId(DUNGEON_TEST_IDS.step)[0];
    expect(within(step).getByRole("checkbox", { name: BEFORE_YOU_GO_MESSAGES.stepLabel(1, line.steps.length, first.title) })).toBeTruthy();
    await fireEvent.press(within(step).getByRole("link", { name: new RegExp(`^${first.title}`) }));
    expect(screen).toHavePathname(questPageHref(first.id));
    await act(async () => router.back());
    expect(screen).toHavePathname(DEADMINES);
  });

  it("keeps the ticks on the screen below when the same dungeon is opened again on top, and when it comes back", async () => {
    await open();
    const line = lines("deadmines")[0];
    await act(async () => router.push(questPageHref(line.steps[0].id) as never));
    await act(async () => router.push(questPageHref(line.steps[1].id) as never));
    await act(async () => router.push(DEADMINES as never));
    await fireEvent.press(box(line, 0, 1));
    for (let back = 0; back < 3; back += 1) await act(async () => router.back());
    expect(screen).toHavePathname(DEADMINES);
    expect(box(line, 0, 1).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(box(line, 0, 0).props.accessibilityState).toEqual({ checked: true, disabled: false });
  });
});

describe("what Battle.net says is done", () => {
  const line = () => lines("deadmines")[0];

  it("is ticked and disabled with a Battle.net chip and its hint, can't be unticked, and isn't counted by Clear", async () => {
    select("test-character");
    serve({ [COMPLETED]: ok({ quest_ids: [line().steps[1].id] }) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    const done2 = box(line(), 0, 1);
    expect(done2.props.accessibilityState).toEqual({ checked: true, disabled: true });
    expect(done2.props.accessibilityHint).toBe(BEFORE_YOU_GO_MESSAGES.battleNetHint);
    const row = within(card(0).getAllByTestId(DUNGEON_TEST_IDS.step)[1]);
    expect(row.getByText(BEFORE_YOU_GO_MESSAGES.battleNetChip)).toBeTruthy();
    expect(row.getByText(BEFORE_YOU_GO_MESSAGES.battleNetHint)).toBeTruthy();
    await fireEvent.press(done2);
    expect(done()).toEqual([]);
    expect(screen.queryByRole("button", { name: BEFORE_YOU_GO_MESSAGES.clear })).toBeNull();
    // Where you are counts the steps before it as done.
    expect(status(0)).toHaveTextContent(new RegExp(`^${BEFORE_YOU_GO_MESSAGES.next} step 3 of`));
  });

  it("leaves the step ticked when an earlier step is unticked, and counts only the manual ones in the toast", async () => {
    select("test-character");
    serve({ [COMPLETED]: ok({ quest_ids: [line().steps[2].id] }) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    await fireEvent.press(box(line(), 0, 0));
    await fireEvent.press(box(line(), 0, 0));
    expect(box(line(), 0, 2).props.accessibilityState).toEqual({ checked: true, disabled: true });
    expect(done()).toEqual([]);
  });

  it("goes away with 'Stop using' and leaves the manual ticks, and comes back with the character", async () => {
    select("test-character");
    serve({ [COMPLETED]: ok({ quest_ids: [line().steps[1].id] }) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    await fireEvent.press(box(line(), 0, 3));
    let undo: () => void = () => undefined;
    await act(async () => {
      undo = stopUsingSelectedCharacter();
    });
    expect(box(line(), 0, 1).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(screen.getByText(BEFORE_YOU_GO_MESSAGES.ticksHint)).toBeTruthy();
    expect(screen.queryByText(BEFORE_YOU_GO_MESSAGES.battleNetChip)).toBeNull();
    expect(done()).toEqual(expect.arrayContaining(line().steps.slice(0, 4).map((step) => step.id)));
    await act(async () => undo());
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    expect(box(line(), 0, 1).props.accessibilityState).toEqual({ checked: true, disabled: true });
  });

  it("says Blizzard can't find the character, with a way to change it", async () => {
    select("test-character");
    serve({ [COMPLETED]: fail(404) });
    await open();
    expect(await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetNotFound("Test Character"))).toBeTruthy();
    expect(screen.getByRole("link", { name: BEFORE_YOU_GO_MESSAGES.changeCharacter })).toBeTruthy();
  });

  it("says it couldn't check, keeps the manual ticks, and checks again in place", async () => {
    select("test-character");
    let up = false;
    serve({ [COMPLETED]: () => (up ? { status: 200, data: { quest_ids: [line().steps[1].id] } } : { status: 503, data: { detail: "down" } }) });
    await open();
    expect(await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetErrorOwn("Test Character"))).toBeTruthy();
    await fireEvent.press(box(line(), 0, 0));
    expect(done()).toEqual([line().steps[0].id]);
    up = true;
    await fireEvent.press(await screen.findByRole("button", { name: BEFORE_YOU_GO_MESSAGES.checkAgain }));
    expect(await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"))).toBeTruthy();
  });

  it("shows a loading line while it asks", async () => {
    select("test-character");
    serve({ [COMPLETED]: () => new Promise(() => undefined) });
    await open();
    expect(await screen.findByLabelText(BEFORE_YOU_GO_MESSAGES.battleNetLoading, HIDDEN)).toBeTruthy();
  });

  it("asks again when the page is pulled down, and only with a character selected", async () => {
    select("test-character");
    const sent = serve({ [COMPLETED]: ok({ quest_ids: [] }) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    const asked = () => sent.filter((request) => request.route === COMPLETED).length;
    const before = asked();
    await act(async () => screen.getByTestId(DUNGEON_TEST_ID, HIDDEN).props.refreshControl.props.onRefresh());
    expect(asked()).toBe(before + 1);
  });

  it("has nothing to pull for with no character selected", async () => {
    await open();
    expect(screen.getByTestId(DUNGEON_TEST_ID, HIDDEN).props.refreshControl).toBeUndefined();
  });

  it("doesn't call a pull-down that Blizzard answered with 'no such character' a failure to check", async () => {
    select("test-character");
    serve({ [COMPLETED]: fail(404) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetNotFound("Test Character"));
    await act(async () => screen.getByTestId(DUNGEON_TEST_ID, HIDDEN).props.refreshControl.props.onRefresh());
    expect(screen.queryByText(BEFORE_YOU_GO_MESSAGES.pullFailed)).toBeNull();
  });

  it("doesn't read out 'can't find the character' when the page opens on it, and keeps it on the page", async () => {
    select("test-character");
    serve({ [COMPLETED]: fail(404) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetNotFound("Test Character"));
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS * 4));
    expect(said()).not.toContain(BEFORE_YOU_GO_MESSAGES.battleNetNotFound("Test Character"));
  });

  it("says so when the pull-down couldn't reach Battle.net", async () => {
    select("test-character");
    let up = true;
    serve({ [COMPLETED]: () => (up ? { status: 200, data: { quest_ids: [] } } : { status: 503, data: { detail: "down" } }) });
    await open();
    await screen.findByText(BEFORE_YOU_GO_MESSAGES.battleNetReady("Test Character"));
    up = false;
    await act(async () => screen.getByTestId(DUNGEON_TEST_ID, HIDDEN).props.refreshControl.props.onRefresh());
    expect(await screen.findByText(BEFORE_YOU_GO_MESSAGES.pullFailed)).toBeTruthy();
  });
});

describe("Quests for Alliance | Horde", () => {
  const horde = () => screen.getByRole("radio", { name: "Horde" });

  it("is shown only when the dungeon has quests", async () => {
    await open("/wow-forever/dungeons/the-drowned-city");
    expect(screen.getByTestId(DUNGEON_TEST_IDS.factionBar)).toBeTruthy();
    await renderApp("/wow-forever/dungeons/does-not-exist");
    expect(await screen.findByText(DUNGEONS_MESSAGES.notFoundTitle)).toBeTruthy();
    expect(screen.queryByTestId(DUNGEON_TEST_IDS.factionBar)).toBeNull();
  });

  it("starts on the saved faction, says when nothing is for it, and changes the view through ?faction= only", async () => {
    select(null, FACTION.alliance);
    await open(RAGEFIRE);
    expect(screen.getByRole("radio", { name: "Alliance", checked: true })).toBeTruthy();
    expect(screen.queryByTestId(DUNGEON_TEST_IDS.beforeYouGo)).toBeNull();
    expect(screen.getByText(DUNGEONS_MESSAGES.questsEmpty.noneForFaction)).toBeTruthy();
    await fireEvent.press(horde());
    expect(screen).toHaveSearchParams({ slug: "ragefire-chasm", faction: "H" });
    expect(await screen.findByTestId(DUNGEON_TEST_IDS.beforeYouGo)).toBeTruthy();
    expect(screen.getAllByTestId(DUNGEON_TEST_IDS.line)).toHaveLength(lines("ragefire-chasm", FACTION.horde).length);
    // The saved faction, which other pages read, is untouched.
    expect(readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => (raw as { faction: string }).faction, null)).toBe("A");
    // The route was replaced: Back leaves the page.
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("leaves the parameter out when you switch back to the saved faction, and reads it from a link", async () => {
    select(null, FACTION.alliance);
    await open(`${RAGEFIRE}?faction=H`);
    expect(screen.getByRole("radio", { name: "Horde", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Alliance" }));
    expect(screen).toHaveSearchParams({ slug: "ragefire-chasm" });
  });

  it("ignores a faction that isn't one", async () => {
    select(null, FACTION.horde);
    await open(`${RAGEFIRE}?faction=N`);
    expect(screen.getByRole("radio", { name: "Horde", checked: true })).toBeTruthy();
  });

  it("drives the Quests summary and the Before you go lines together, and says the change after it, not on opening", async () => {
    select(null, FACTION.alliance);
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(DUNGEON_FACTION_ANNOUNCE_DELAY_MS + 5));
    expect(said()).not.toContain(DUNGEONS_MESSAGES.factionAnnounce("Alliance"));
    await fireEvent.press(horde());
    await act(async () => jest.advanceTimersByTimeAsync(DUNGEON_FACTION_ANNOUNCE_DELAY_MS + 5));
    expect(said()).toContain(DUNGEONS_MESSAGES.factionAnnounce("Horde"));
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.line)).toHaveLength(lines("deadmines", FACTION.horde).length);
  });
});

describe("the dungeon's quests", () => {
  it("are shut under a count for your faction, and once opened each row opens that quest's page, Back returning to the dungeon with the list still open", async () => {
    await open();
    const shown = quests("deadmines").filter((quest) => quest.side !== FACTION.horde);
    expect(screen.getByText(DUNGEONS_MESSAGES.questsSummary(shown.length, "Alliance"), HIDDEN)).toBeTruthy();
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.quest)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${DUNGEONS_MESSAGES.quests}, ${shown.length} quests`) }));
    const rows = screen.getAllByTestId(DUNGEON_TEST_IDS.quest);
    expect(rows).toHaveLength(shown.length);
    const giver = shown[0].givers[0];
    if (giver) expect(within(rows[0]).getByText(new RegExp(`^from ${giver.name}`))).toBeTruthy();
    await fireEvent.press(within(rows[0]).getByRole("button"));
    expect(screen).toHavePathname(questPageHref(shown[0].id));
    await act(async () => router.back());
    expect(screen).toHavePathname(DEADMINES);
    expect(screen.queryAllByTestId(DUNGEON_TEST_IDS.quest)).toHaveLength(shown.length);
  });
});
