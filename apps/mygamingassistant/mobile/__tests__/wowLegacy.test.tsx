import { LEGACY_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { loadLegacy } from "@mygamingassistant/api-client/wow/lib/legacy/loadLegacy";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { LEGACY_ANNOUNCE_DELAY_MS, LEGACY_MESSAGES, LEGACY_SKELETON, LEGACY_TEST_IDS } from "../src/constants/wowLegacy";
import { TALENT_MESSAGES } from "../src/constants/wowTalents";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can hold back or make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/legacy/loadLegacy", () => ({
  loadLegacy: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/legacy/loadLegacy").loadLegacy),
}));

const PAGE = "/wow-forever/legacy";
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const load = jest.mocked(loadLegacy);
let data: LegacyData;

const said = () => announce.mock.calls.map(([message]) => message);
const settle = () => act(async () => jest.advanceTimersByTimeAsync(Math.max(LEGACY_ANNOUNCE_DELAY_MS, TICK_ANNOUNCE_DELAY_MS)));
const cell = (name: string) => screen.getByRole("adjustable", { name: new RegExp(`^${name},`) });
const bar = () => within(screen.getByTestId(LEGACY_TEST_IDS.bar));
const ticks = () => JSON.parse(getWowPlatform().storage.read(LEGACY_CHECKLIST_STORAGE_KEY) ?? "[]") as string[];

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByRole("header", { name: /tree, \d+ points?$/ });
}

beforeAll(async () => {
  data = await jest.requireActual("@mygamingassistant/api-client/wow/lib/legacy/loadLegacy").loadLegacy();
});

beforeEach(() => {
  announce.mockClear();
  load.mockClear();
  getWowPlatform().storage.remove(LEGACY_CHECKLIST_STORAGE_KEY);
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe("the Legacy data the screen keys its lists by", () => {
  it("has no id twice where the screen uses it as a key", () => {
    const unique = (values: readonly (string | number)[]) => new Set(values).size === values.length;
    expect(unique(data.trees.map((tree) => tree.id))).toBe(true);
    for (const tree of data.trees) expect(unique(tree.nodes.map((node) => node.id))).toBe(true);
    expect(unique(data.challengeIds)).toBe(true);
    expect(unique(data.rewards.map((reward) => reward.rank))).toBe(true);
    expect(unique(data.categories.map((category) => category.name))).toBe(true);
    for (const category of data.categories) expect(unique(category.groups.map((group) => group.name ?? category.name))).toBe(true);
  });
});

describe("the Legacy planner while its data loads", () => {
  it("draws the page's shape as an outline that holds as many cards and cells as the loaded page", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(await screen.findByLabelText(LEGACY_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.skeletonCategory, HIDDEN)).toHaveLength(data.categories.length);
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.skeletonReward, HIDDEN)).toHaveLength(data.rewards.length);
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.node, HIDDEN)).toHaveLength(data.trees[0].nodes.length);
    expect(LEGACY_SKELETON.categories).toBe(data.categories.length);
    expect(LEGACY_SKELETON.rewards).toBe(data.rewards.length);
    expect(LEGACY_SKELETON.cells).toEqual(data.trees[0].nodes.map(({ row, col }) => [row, col]));
  });
});

describe("the Legacy planner when its data can't load", () => {
  it("says so with Try again, which loads it again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(LEGACY_COPY.loadFailed)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: LEGACY_MESSAGES.retry }));
    await screen.findByRole("header", { name: /tree, \d+ points?$/ });
    expect(screen.queryByText(LEGACY_COPY.loadFailed)).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("the Legacy planner", () => {
  it("is in the WoW menu, and opens with the points, one tree under tabs, and the bar's hint", async () => {
    await renderApp("/wow-forever");
    expect(await screen.findByRole("button", { name: /^Legacy planner, / })).toBeTruthy();
    await open();
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(0, data.cap));
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.tree)).toHaveLength(1);
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.node)).toHaveLength(data.trees[0].nodes.length);
    expect(screen.getByRole("tab", { name: LEGACY_MESSAGES.treeSpoken(data.trees[0].name, 0), selected: true })).toBeTruthy();
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
    expect(bar().getByText(LEGACY_COPY.summary.left(data.cap))).toBeTruthy();
    expect(screen.queryByTestId(LEGACY_TEST_IDS.reset)).toBeNull();
    expect(said()).toEqual([]);
  });

  it("adds a point on a tap and takes it out on a long press, and says each", async () => {
    await open();
    const [{ name, maxRanks }] = data.trees[0].nodes;
    await fireEvent.press(cell(name));
    expect(cell(name).props.accessibilityValue.text).toBe(`rank 1 of ${maxRanks}`);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(1, data.cap));
    expect(bar().getByText(LEGACY_MESSAGES.rankLine(1, maxRanks, LEGACY_COPY.summary.left(data.cap - 1)))).toBeTruthy();
    await settle();
    expect(said()).toEqual([`${name}, rank 1 of ${maxRanks}. ${data.cap - 1} points left.`]);
    await fireEvent(cell(name), "longPress");
    expect(cell(name).props.accessibilityValue.text).toBe(`rank 0 of ${maxRanks}`);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(0, data.cap));
  });

  it("refuses a point a closed talent can't take, with the reason in the bar and said aloud", async () => {
    await open();
    const gated = data.trees[0].nodes.find((node) => node.gate > 0 && !node.comingLater);
    if (!gated) throw new Error("no gated node");
    await fireEvent.press(cell(gated.name));
    const reason = `Spend ${gated.gate} points in ${data.trees[0].name} to unlock (${gated.gate} more).`;
    expect(bar().getByText(reason)).toBeTruthy();
    await settle();
    expect(said()).toEqual([LEGACY_MESSAGES.refused("add", reason)]);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(0, data.cap));
  });

  it("switches trees with the tabs, each tab counting its points, and drops a pick that is no longer on screen", async () => {
    await open();
    await fireEvent.press(cell(data.trees[0].nodes[0].name));
    const [, second] = data.trees;
    await fireEvent.press(screen.getByRole("tab", { name: LEGACY_MESSAGES.treeSpoken(second.name, 0) }));
    expect(screen.getByRole("header", { name: TALENT_MESSAGES.treeHeading(second.name, 0) })).toBeTruthy();
    expect(screen.getByRole("tab", { name: LEGACY_MESSAGES.treeSpoken(data.trees[0].name, 1) })).toBeTruthy();
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
  });

  it("opens what a talent does from the bar", async () => {
    await open();
    const [first] = data.trees[0].nodes;
    await fireEvent.press(cell(first.name));
    await fireEvent.press(bar().getByRole("button", { name: LEGACY_MESSAGES.whatItDoes }));
    const sheet = await screen.findByTestId(LEGACY_TEST_IDS.sheet);
    expect(within(sheet).getByText(first.text ?? "")).toBeTruthy();
    expect(within(sheet).getByText(LEGACY_COPY.details.perRank)).toBeTruthy();
  });

  it("resets the plan with an Undo that puts the points back", async () => {
    await open();
    const [{ name }] = data.trees[0].nodes;
    await fireEvent.press(cell(name));
    await fireEvent.press(await screen.findByRole("button", { name: LEGACY_MESSAGES.resetPlan }));
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(0, data.cap));
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(1, data.cap));
  });

  it("opens a link's plan, and says so when the link's plan is no character's", async () => {
    await open(`${PAGE}?b=1-1--`);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(1, data.cap));
    await open(`${PAGE}?b=1-zz--`);
    expect(await screen.findByTestId(LEGACY_TEST_IDS.brokenLink)).toBeTruthy();
  });

  it("ticks a challenge under the website's key, counts its points, says it, and clears with an Undo", async () => {
    await open();
    const [category] = data.categories;
    const [challenge] = category.groups[0].challenges;
    const total = data.challengeIds.length;
    await fireEvent.press(screen.getAllByRole("button", { name: new RegExp(`^${category.name},`) })[0]);
    const row = screen.getByRole("checkbox", { name: LEGACY_MESSAGES.tickLabel(challenge.title, "1 point") });
    await fireEvent.press(row);
    expect(ticks()).toEqual([challenge.id]);
    expect(screen.getByTestId(LEGACY_TEST_IDS.earned)).toHaveTextContent(LEGACY_COPY.summary.earned(challenge.points));
    await settle();
    expect(said()).toEqual([LEGACY_MESSAGES.ticked(challenge.title, 1, total)]);
    await fireEvent.press(screen.getByRole("button", { name: LEGACY_COPY.challenges.clear }));
    expect(ticks()).toEqual([]);
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    expect(ticks()).toEqual([challenge.id]);
  });

  it("lists every reward with its rank", async () => {
    await open();
    expect(screen.getAllByTestId(LEGACY_TEST_IDS.reward)).toHaveLength(data.rewards.length);
    expect(screen.getByText(LEGACY_COPY.rewards.rank(data.rewards[0].rank))).toBeTruthy();
  });
});
