import { loadQuestList } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestList";
import type { QuestList } from "@mygamingassistant/api-client/wow/types/quests/questList";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import { QUESTS_MESSAGES, QUESTS_SKELETON_ROWS, QUESTS_TEST_IDS } from "../src/constants/wowQuests";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/quests/loadQuestList", () => ({ loadQuestList: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadQuestList);
const DATA: QuestList = {
  index: {
    clientBuild: "1",
    entries: [{ id: 7, name: "A Quest", level: 5, minLevel: 3, side: "A", zoneId: 12, isNew: false, searchWords: ["a", "quest"] }],
    zones: [[12, "Elwynn Forest"]],
    counts: { total: 1, named: 1, withClassic: 1, seenInGame: 0, unnamed: 0 },
  },
  seenIds: new Set(),
};

beforeEach(() => load.mockReset());

describe("the quests while their data loads", () => {
  it("draws the page's own pieces as an outline, under the same test ids", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/quests");
    for (const id of [QUESTS_TEST_IDS.search, QUESTS_TEST_IDS.zone, QUESTS_TEST_IDS.filterBar, QUESTS_TEST_IDS.count]) {
      expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(QUESTS_TEST_IDS.row, HIDDEN)).toHaveLength(QUESTS_SKELETON_ROWS);
    expect(screen.getByLabelText(QUESTS_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });
});

const treeText = (node: unknown): string => {
  if (typeof node === "string") return node;
  if (node === null || typeof node !== "object") return "";
  const { props, children } = node as { props?: { testID?: string }; children?: unknown[] | null };
  return `${props?.testID ?? ""}|${(children ?? []).map(treeText).join("")}`;
};

describe("the quests page order", () => {
  const order = (): number[] => {
    const tree = (screen.toJSON() === null ? [] : [screen.toJSON()].flat()).map((node) => treeText(node)).join("");
    return [QUESTS_NOTE.summary, QUESTS_TEST_IDS.search, QUESTS_TEST_IDS.zone, QUESTS_TEST_IDS.count].map((each) => tree.indexOf(each));
  };

  it("puts the About row first both while loading and once loaded, so nothing jumps when the data arrives", async () => {
    let arrive: (data: QuestList) => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/quests");
    await screen.findAllByTestId(QUESTS_TEST_IDS.search, HIDDEN);
    const loading = order();
    expect(loading.every((at) => at >= 0)).toBe(true);
    expect([...loading].sort((a, b) => a - b)).toEqual(loading);
    await act(async () => arrive(DATA));
    await screen.findByText("A Quest");
    const loaded = order();
    expect(loaded.every((at) => at >= 0)).toBe(true);
    expect([...loaded].sort((a, b) => a - b)).toEqual(loaded);
  });
});

describe("a linked zone the list has no quests in", () => {
  it("reads as all zones and filters by nothing, so the list is not empty", async () => {
    load.mockResolvedValue(DATA);
    await renderApp("/wow-forever/quests?zone=999");
    expect(await screen.findByText("A Quest")).toBeTruthy();
  });
});

describe("the quests when their data can't load", () => {
  it("says so with Try again, which loads it again in place and shows the quests", async () => {
    let arrive: (data: QuestList) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/quests");
    expect(await screen.findByText(QUESTS_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive(DATA));
    expect(await screen.findByText("A Quest")).toBeTruthy();
    expect(screen.queryByText(QUESTS_MESSAGES.loadError)).toBeNull();
  });

  it("waits for the seen ids too: a list with 'Seen in game' on is never drawn empty while they load", async () => {
    let arrive: (data: QuestList) => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/quests?seen=1");
    expect(screen.queryByText("No quests match these filters.")).toBeNull();
    await act(async () => arrive({ ...DATA, seenIds: new Set([7]) }));
    expect(await screen.findByText("A Quest")).toBeTruthy();
  });
});
