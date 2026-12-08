import { QUESTS_COPY, QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { filterQuests } from "@mygamingassistant/api-client/wow/lib/quests/filterQuests";
import { listableQuests } from "@mygamingassistant/api-client/wow/lib/quests/listableQuests";
import { loadQuestList } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestList";
import { DEFAULT_QUEST_FILTER } from "@mygamingassistant/api-client/wow/lib/quests/questFilterParams";
import { questRowMeta } from "@mygamingassistant/api-client/wow/lib/quests/questRowMeta";
import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import type { QuestList } from "@mygamingassistant/api-client/wow/types/quests/questList";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { QUESTS_COUNT_ANNOUNCE_DELAY_MS, QUESTS_MESSAGES, QUESTS_TEST_ID, QUESTS_TEST_IDS } from "../src/constants/wowQuests";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/quests";
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let list: QuestList;
let listable: ReturnType<typeof listableQuests>;

/** "123 of 3,802 quests" for a filter, from the data the app carries. */
function countFor(filter: Partial<QuestFilter>): string {
  return QUESTS_COPY.count(filterQuests(listable, { ...DEFAULT_QUEST_FILTER, ...filter }, list.seenIds).length, listable.length);
}
const everyQuest = () => countFor({});
const search = () => screen.getByLabelText(QUESTS_COPY.searchLabel);

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByRole("button", { name: QUESTS_NOTE.summary });
}

beforeAll(async () => {
  list = await loadQuestList();
  listable = listableQuests(list.index.entries);
});
beforeEach(() => announce.mockClear());

describe("opening the quests", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Quests, Who gives each quest, what to do, what you get\./ }));
    expect(await screen.findByTestId(QUESTS_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname(PAGE);
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the count of named quests, the About row with the unnamed-quests sentence, the zone field and the footer, with no 'Show more' or subtitle", async () => {
    await open();
    expect(screen.getByText(everyQuest())).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Zone/ })).toBeTruthy();
    expect(screen.queryByText(/Show more/)).toBeNull();
    expect(screen.queryByText(/Every quest the WoW Forever client has/)).toBeNull();
    expect(screen.queryByText(QUESTS_COPY.unnamedNote(list.index.entries.length - listable.length))).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: QUESTS_NOTE.summary }));
    expect(await screen.findByText(QUESTS_COPY.unnamedNote(list.index.entries.length - listable.length))).toBeTruthy();
  });

  it("windows the list: a short run of rows is mounted, not the thousands", async () => {
    await open();
    const rows = screen.getAllByTestId(QUESTS_TEST_IDS.row).length;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(60);
  });

  it("ends with the footer, and has the menu underneath", async () => {
    await open();
    expect(within(screen.getByTestId(QUESTS_TEST_ID)).getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("opens a quest's page on a tap, and Back returns to the list as it was", async () => {
    await open(`${PAGE}?side=H`);
    const [first] = filterQuests(listable, { ...DEFAULT_QUEST_FILTER, side: "H" }, list.seenIds);
    const zone = first.zoneId === null ? null : (list.index.zones.find(([id]) => id === first.zoneId)?.[1] ?? null);
    const row = await screen.findByRole("button", { name: new RegExp(`^${first.name?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}, ${questRowMeta(first, zone).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
    await fireEvent.press(row);
    expect(screen).toHavePathname(`${PAGE}/${first.id}`);
    await act(async () => router.back());
    expect(screen).toHavePathname(PAGE);
    expect(screen).toHaveSearchParams({ side: "H" });
  });

  it("says Seen and New in words on a row, not by colour", async () => {
    await open();
    const seen = within(screen.getAllByTestId(QUESTS_TEST_IDS.row).find((row) => within(row).queryByText(QUESTS_MESSAGES.seen)) as never);
    expect(seen.getByText(QUESTS_MESSAGES.seen)).toBeTruthy();
  });
});

describe("searching", () => {
  it("starts from a link's q, keeps typing off the route, and counts what matches", async () => {
    await open(`${PAGE}?q=wolf`);
    expect(await screen.findByDisplayValue("wolf")).toBeTruthy();
    expect(screen.getByText(countFor({ q: "wolf" }))).toBeTruthy();
    await fireEvent.changeText(search(), "wolf pelt");
    expect(await screen.findByText(countFor({ q: "wolf pelt" }))).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: "wolf" });
  });

  it("ignores a link's pages: the list is shown as normal and the route keeps its own", async () => {
    await open(`${PAGE}?pages=4`);
    expect(screen.getByText(everyQuest())).toBeTruthy();
    expect(screen.queryByText(/Show more/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("switch", { name: QUESTS_MESSAGES.newInForever }));
    expect(screen).not.toHaveSearchParams(expect.objectContaining({ pages: expect.anything() }));
  });

  it("reads the count out once the typing stops, not at every letter", async () => {
    await open();
    await fireEvent.changeText(search(), "wolf");
    expect(announce).not.toHaveBeenCalledWith(countFor({ q: "wolf" }), expect.anything());
    await act(async () => jest.advanceTimersByTimeAsync(QUESTS_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(countFor({ q: "wolf" }), { queue: true });
  });

  it("says nothing on open", async () => {
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(QUESTS_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(announce).not.toHaveBeenCalled();
  });

  it("offers to clear only what is set when nothing matches", async () => {
    await open();
    await fireEvent.changeText(search(), "zzzzqqqq");
    expect(await screen.findByText(QUESTS_COPY.empty)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search"));
    expect(await screen.findByText(everyQuest())).toBeTruthy();
  });

  it("offers to clear the search, the zone and the filters when they are set, a link's q too", async () => {
    await open(`${PAGE}?q=zzzzqqqq&side=A`);
    await fireEvent.press(await screen.findByText("Clear search and filters"));
    expect(await screen.findByText(everyQuest())).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    expect(search().props.value).toBe("");
  });

  it("counts the zone as something to clear", async () => {
    const [zoneId] = list.index.zones[0];
    await open(`${PAGE}?zone=${zoneId}&min=59&max=59&new=1&side=N`);
    await fireEvent.changeText(search(), "zzzzqqqq");
    expect(await screen.findByText("Clear search and filters")).toBeTruthy();
  });
});

describe("the zone", () => {
  it("opens a sheet from the screen, writes the zone onto the route and shows it in the field", async () => {
    await open();
    const [id, name] = list.index.zones[2];
    await fireEvent.press(screen.getByRole("button", { name: /^Zone/ }));
    await fireEvent.press(await screen.findByRole("radio", { name }));
    expect(screen).toHaveSearchParams({ zone: String(id) });
    expect(await screen.findByText(countFor({ zoneId: id }))).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(`^Zone.*${name}`) })).toBeTruthy();
  });

  it("goes back to All zones", async () => {
    const [id] = list.index.zones[0];
    await open(`${PAGE}?zone=${id}`);
    await fireEvent.press(screen.getByRole("button", { name: /^Zone/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: QUESTS_MESSAGES.allZones }));
    expect(screen).toHaveSearchParams({});
    expect(await screen.findByText(everyQuest())).toBeTruthy();
  });
});

describe("the filters", () => {
  it("apply as they are set, show as chips, count in the button once each, and never add to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: `${QUESTS_MESSAGES.side}: Horde` }));
    await fireEvent.press(screen.getByRole("switch", { name: QUESTS_MESSAGES.newInForever }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ side: "H", new: "1" });
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Remove filter/ })).toHaveLength(2);
    expect(await screen.findByText(countFor({ side: "H", isNew: true }))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("read a backwards level range low to high, as one chip, one in the button's count", async () => {
    await open(`${PAGE}?min=40&max=20`);
    expect(screen.getByText(countFor({ minLevel: 40, maxLevel: 20 }))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Remove filter: Level 20 to 40" })).toHaveLength(1);
  });

  it("read a bad side in a link as no filter", async () => {
    await open(`${PAGE}?side=X`);
    expect(screen.getByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.getByText(everyQuest())).toBeTruthy();
  });

  it("takes a chip off with a tap", async () => {
    await open(`${PAGE}?side=A&new=1`);
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Alliance" }));
    expect(screen).toHaveSearchParams({ new: "1" });
  });

  it("has Seen in game while quests have been seen", async () => {
    await open(`${PAGE}?seen=1`);
    expect(screen.getByText(countFor({ seenInGame: true }))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Filters (1)" }));
    expect(await screen.findByRole("switch", { name: QUESTS_MESSAGES.seenInGame })).toBeTruthy();
  });

  it("says nothing when the Filters sheet is only opened and closed", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Done" }));
    await act(async () => jest.advanceTimersByTimeAsync(QUESTS_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(announce).not.toHaveBeenCalled();
  });
});
