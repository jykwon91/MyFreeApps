import { LEGACY_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { encodeLegacyPlan } from "@mygamingassistant/api-client/wow/lib/legacy/legacyPlanCode";
import { legacyPlanHref, readLegacyPlan } from "@mygamingassistant/api-client/wow/lib/legacy/legacyPlanParams";
import { addBlock, emptyPlan, totalSpent, withRank } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import { loadLegacy } from "@mygamingassistant/api-client/wow/lib/legacy/loadLegacy";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Share } from "react-native";
import { WEB_BASE_URL } from "../src/constants/api";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { SHARE_PLAN_MESSAGES } from "../src/constants/wowSharePlan";
import { LEGACY_ANNOUNCE_DELAY_MS, LEGACY_MESSAGES, LEGACY_PLAN_SUBJECT, LEGACY_SKELETON, LEGACY_TEST_IDS } from "../src/constants/wowLegacy";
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

/** A legal plan with `points` spent, found by taking the first point the rules allow, node by node. */
function planWithPoints(points: number) {
  let plan = emptyPlan(data.trees);
  while (totalSpent(plan) < points) {
    const next = data.trees.flatMap((tree, t) => tree.nodes.map((_node, n) => [t, n] as const)).find(([t, n]) => addBlock(data.trees, plan, data.cap, t, n) === null);
    if (!next) throw new Error("no point to spend");
    plan = withRank(plan, next[0], next[1], 1);
  }
  return plan;
}

/** Presses that land before the screen draws, as quick taps do. */
const quickly = (...presses: (() => unknown)[]) => act(async () => presses.forEach((press) => press()));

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
    for (const reward of data.rewards) expect(unique(reward.lines)).toBe(true);
  });
});

describe("the Legacy planner while its data loads", () => {
  it("draws the page's shape as an outline that holds as many cards and cells as the loaded page", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(await screen.findByLabelText(LEGACY_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(LEGACY_TEST_IDS.skeletonAbout, HIDDEN)).toBeTruthy();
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
    expect(bar().getByText(TALENT_MESSAGES.rankLine(1, maxRanks, data.cap - 1))).toBeTruthy();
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
    await fireEvent.press(bar().getByRole("button", { name: TALENT_MESSAGES.whatItDoes }));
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

  it("leaves the points spent after a Reset alone when its Undo is pressed, and says nothing was restored", async () => {
    await open();
    const [first, second] = data.trees[0].nodes;
    await fireEvent.press(cell(first.name));
    await fireEvent.press(await screen.findByRole("button", { name: LEGACY_MESSAGES.resetPlan }));
    await fireEvent.press(cell(second.name));
    announce.mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    await settle();
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(1, data.cap));
    expect(cell(first.name).props.accessibilityValue.text).toBe(`rank 0 of ${first.maxRanks}`);
    expect(said()).not.toContain(LEGACY_MESSAGES.planRestored);
  });

  it("says the plan is back, once, after an Undo that restored it", async () => {
    await open();
    await fireEvent.press(cell(data.trees[0].nodes[0].name));
    await fireEvent.press(await screen.findByRole("button", { name: LEGACY_MESSAGES.resetPlan }));
    announce.mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: "Undo" }));
    await settle();
    expect(said()).toEqual([LEGACY_MESSAGES.planRestored]);
  });

  it("closes its Undo toast when the player goes on to another screen, so no dead button is left", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Legacy planner, / }));
    await screen.findByRole("header", { name: /tree, \d+ points?$/ });
    await fireEvent.press(cell(data.trees[0].nodes[0].name));
    await fireEvent.press(await screen.findByRole("button", { name: LEGACY_MESSAGES.resetPlan }));
    expect(await screen.findByText(LEGACY_COPY.resetDone)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByText(LEGACY_COPY.resetDone)).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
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

describe("quick taps, before the screen has drawn the one before", () => {
  const spendable = () => data.trees[0].nodes.find((node) => node.gate === 0 && node.maxRanks >= 5 && !node.comingLater);
  const gated = () => data.trees[0].nodes.find((node) => node.gate === 5 && !node.comingLater);

  it("takes five points and then the talent they open, and says only the last", async () => {
    await open();
    const first = spendable();
    const chef = gated();
    if (!first || !chef) throw new Error("no nodes to tap");
    const tap = () => fireEvent.press(cell(first.name));
    await quickly(tap, tap, tap, tap, tap, () => fireEvent.press(cell(chef.name)));
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(6, data.cap));
    expect(cell(chef.name).props.accessibilityValue.text).toBe(`rank 1 of ${chef.maxRanks}`);
    await settle();
    expect(said()).toEqual([`${chef.name}, rank 1 of ${chef.maxRanks}. ${data.cap - 6} points left.`]);
  });

  it("opens a gated talent at exactly its gate's points, and not at one fewer", async () => {
    await open();
    const first = spendable();
    const chef = gated();
    if (!first || !chef) throw new Error("no nodes to tap");
    for (let i = 0; i < chef.gate - 1; i += 1) await fireEvent.press(cell(first.name));
    await fireEvent.press(cell(chef.name));
    expect(cell(chef.name).props.accessibilityValue.text).toBe(`rank 0 of ${chef.maxRanks}`);
    await fireEvent.press(cell(first.name));
    await fireEvent.press(cell(chef.name));
    expect(cell(chef.name).props.accessibilityValue.text).toBe(`rank 1 of ${chef.maxRanks}`);
  });

  it("takes one point, not two, and says the second was refused, when two quick taps land at 15 of 16", async () => {
    const plan = planWithPoints(data.cap - 1);
    await open(`${PAGE}?b=${encodeLegacyPlan(plan)}`);
    const [tree, node] = data.trees.flatMap((t, ti) => t.nodes.map((_n, ni) => [ti, ni] as const)).find(([t, n]) => addBlock(data.trees, plan, data.cap, t, n) === null) ?? [];
    if (tree === undefined || node === undefined) throw new Error("no node to tap");
    const target = data.trees[tree].nodes[node];
    await fireEvent.press(screen.getByRole("tab", { name: new RegExp(`^${data.trees[tree].name},`) }));
    const tap = () => fireEvent.press(cell(target.name));
    await quickly(tap, tap);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(data.cap, data.cap));
    await settle();
    expect(cell(target.name).props.accessibilityValue.text).toBe(`rank ${plan[tree][node] + 1} of ${target.maxRanks}`);
    // Only the last tap is said, and it was refused: no "added" for a point that never went in.
    expect(said()).toEqual([expect.stringMatching(/^Can't add a point\./)]);
  });

  it("refuses the 17th point with the reason said aloud", async () => {
    const plan = planWithPoints(data.cap);
    await open(`${PAGE}?b=${encodeLegacyPlan(plan)}`);
    expect(screen.getByTestId(LEGACY_TEST_IDS.spent)).toHaveTextContent(LEGACY_COPY.summary.spent(data.cap, data.cap));
    const target = data.trees[0].nodes.find((node, index) => !node.comingLater && plan[0][index] < node.maxRanks);
    if (!target) throw new Error("no node below its max");
    await fireEvent.press(cell(target.name));
    await settle();
    expect(said()).toEqual([LEGACY_MESSAGES.refused("add", `All ${data.cap} points are spent.`)]);
  });
});

describe("the Legacy planner's cells and sharing", () => {
  it("calls the cell the bar shows picked, and no other", async () => {
    await open();
    const [first, second] = data.trees[0].nodes;
    await fireEvent.press(cell(first.name));
    expect(cell(first.name).props.accessibilityLabel).toMatch(/, picked$/);
    expect(cell(second.name).props.accessibilityLabel).not.toMatch(/picked/);
  });

  it("opens the share sheet with the plan's link, which reads back as the same plan", async () => {
    const plan = planWithPoints(3);
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await open(`${PAGE}?b=${encodeLegacyPlan(plan)}`);
    await fireEvent.press(screen.getByRole("button", { name: SHARE_PLAN_MESSAGES.share }));
    expect(share).toHaveBeenCalledTimes(1);
    const { message } = share.mock.calls[0][0];
    expect(message).toBe(`${WEB_BASE_URL}${legacyPlanHref(plan)}`);
    expect(readLegacyPlan(new URL(message ?? "").searchParams, data).plan).toEqual(plan);
    share.mockRestore();
  });

  it("says so when the share sheet can't open, and has no Share button with nothing spent", async () => {
    await open();
    expect(screen.queryByRole("button", { name: SHARE_PLAN_MESSAGES.share })).toBeNull();
    const share = jest.spyOn(Share, "share").mockRejectedValue(new Error("no sheet"));
    await fireEvent.press(cell(data.trees[0].nodes[0].name));
    await fireEvent.press(screen.getByRole("button", { name: SHARE_PLAN_MESSAGES.share }));
    expect(await screen.findByText(SHARE_PLAN_MESSAGES.shareFailed(LEGACY_PLAN_SUBJECT))).toBeTruthy();
    share.mockRestore();
  });
});
