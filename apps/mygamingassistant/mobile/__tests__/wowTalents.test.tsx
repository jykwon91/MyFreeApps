import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { TALENT_LONG_PRESS_MS, TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { TALENTS_COPY } from "@mygamingassistant/api-client/wow/data/talents/talentsCopy";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";
import { talentBlockMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentBlockMessage";
import { talentBuildHref } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildHref";
import { addBlock, addPoint, emptyBuild, totalPoints } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import { treeSplitLabels } from "@mygamingassistant/api-client/wow/lib/talents/treeSplitLabels";
import type { Talent } from "@mygamingassistant/api-client/wow/types/talents/talent";
import type { TalentBuild } from "@mygamingassistant/api-client/wow/types/talents/talentBuild";
import type { TalentClassData } from "@mygamingassistant/api-client/wow/types/talents/talentClassData";
import { act, fireEvent, screen, userEvent, within } from "@testing-library/react-native";
import { router } from "expo-router";
import * as IsFocused from "expo-router/build/useIsFocused";
import { useKeyboardState } from "react-native-keyboard-controller";
import * as Clipboard from "expo-clipboard";
import { AccessibilityInfo, Alert, Dimensions, Keyboard, StyleSheet } from "react-native";
import { TREE_CELL_COUNTER_MAX_SCALE } from "../src/constants/wowTreeCellStyles";
import { TALENT_ANNOUNCE_DELAY_MS, TALENT_MESSAGES, TALENTS_TEST_IDS } from "../src/constants/wowTalents";
import { WEB_BASE_URL } from "../src/constants/api";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
// The real hook, until a test says the screen lost focus.
jest.mock("expo-router/build/useIsFocused", () => {
  const actual = jest.requireActual("expo-router/build/useIsFocused");
  return { useIsFocused: jest.fn(actual.useIsFocused) };
});
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

// The real loader, which a test can hold back or make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass", () => ({
  loadTalentClass: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass").loadTalentClass),
}));

/** Lets a test hold the screen's parameter writes back, so the screen renders between a write and the route drawing it. */
const heldWrites = {
  hold: false,
  queued: [] as (() => void)[],
  release() {
    this.hold = false;
    this.queued.splice(0).forEach((write) => write());
  },
};
jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router");
  return {
    ...actual,
    useNavigation: (...args: unknown[]) => {
      const real = actual.useNavigation(...args);
      return { ...real, setParams: (patch: Record<string, string>) => (heldWrites.hold ? heldWrites.queued.push(() => real.setParams(patch)) : real.setParams(patch)) };
    },
  };
});

const MAGE = `${TALENTS_PATH}/mage`;
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
const clipboard = jest.mocked(Clipboard.setStringAsync);
let mage: TalentClassData;
let talent: Talent;
const load = jest.mocked(loadTalentClass);

const said = () => announce.mock.calls.map(([message]) => message);
const settle = () => act(async () => jest.advanceTimersByTimeAsync(TALENT_ANNOUNCE_DELAY_MS));
const cell = (name: string) => screen.getByRole("adjustable", { name: new RegExp(`^${name}(,|$)`) });
const rankOf = (name: string) => cell(name).props.accessibilityValue.text as string;
const bar = () => within(screen.getByTestId(TALENTS_TEST_IDS.bar));

/** A build with `points` spent, filled in row by row as the rules allow. */
function spend(trees: TalentClassData["trees"], points: number, level = 60): TalentBuild {
  let build = emptyBuild(trees);
  while (totalPoints(build) < points) {
    const at = trees.flatMap((tree, t) => tree.talents.map((_talent, index) => ({ t, index }))).find(({ t, index }) => addBlock(trees, build, t, index, level) === null);
    if (!at) throw new Error("no more points can be spent");
    build = addPoint(trees, build, at.t, at.index, level);
  }
  return build;
}

async function open(path = MAGE) {
  await renderApp(path);
  // The real trees: the loading outline has the same test ids.
  await screen.findByRole("header", { name: /tree, \d+ points?$/ });
}

beforeAll(async () => {
  mage = await loadTalentClass("mage");
  [talent] = mage.trees[0].talents;
});
beforeEach(() => {
  announce.mockClear();
  alert.mockClear();
  clipboard.mockReset().mockResolvedValue(true);
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe("opening the calculator", () => {
  it("is in the WoW menu with its line, lists the classes and opens one, and Back returns to each", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Talents, Plan a talent build at any level and share it\./ }));
    expect(await screen.findByTestId(TALENTS_TEST_IDS.classes)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Mage,/ }));
    await screen.findByRole("header", { name: /tree, \d+ points?$/ });
    expect(screen).toHavePathname(MAGE);
    await act(async () => router.back());
    expect(screen.getByTestId(TALENTS_TEST_IDS.classes)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the level, the points, one tree at a time under tabs that read as words, the row line and the bar's hint", async () => {
    await open();
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(0, 51))).toBeTruthy();
    const [first] = treeSplitLabels(mage.trees, emptyBuild(mage.trees));
    expect(screen.getByRole("tab", { name: first.spoken, selected: true })).toBeTruthy();
    expect(screen.getAllByTestId(TALENTS_TEST_IDS.tree)).toHaveLength(1);
    expect(screen.getByTestId(TALENTS_TEST_IDS.tierLine)).toHaveTextContent(/^Row 2 opens at 5 points in /);
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
    expect(bar().getByText("51 points left")).toBeTruthy();
    expect(said()).toEqual([]);
  });

  it("caps the bar's height so large text can't take the page from the grid", async () => {
    await open();
    const scroller = within(screen.getByTestId(TALENTS_TEST_IDS.bar)).getByTestId(TALENTS_TEST_IDS.barScroll);
    expect(scroller.props.style.maxHeight).toBeGreaterThan(0);
    expect(scroller.props.style.maxHeight).toBeLessThan(Dimensions.get("window").height);
  });

  it("lets the bar's details button drop under the points line, so large text can't crush the line", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    const points = bar().getByText("50 points left");
    expect(StyleSheet.flatten(points.parent?.props.style).flexWrap).toBe("wrap");
    // A zero basis (`flex: 1`) never wraps: the line shrinks to whatever the button leaves.
    expect(StyleSheet.flatten(points.props.style)).not.toHaveProperty("flex");
    const details = bar().getByRole("button", { name: TALENT_MESSAGES.whatItDoes });
    expect(StyleSheet.flatten(details.props.style).flexShrink).toBe(1);
  });

  it("holds a cell's rank badge to one line that large text can't grow over the grid, and still says the whole rank", async () => {
    await open();
    const badge = within(cell(talent.name)).getByText(`0/${talent.ranks.length}`, { includeHiddenElements: true });
    expect(badge.props.maxFontSizeMultiplier).toBe(TREE_CELL_COUNTER_MAX_SCALE);
    expect(badge.props.numberOfLines).toBe(1);
    expect(rankOf(talent.name)).toBe(`rank 0 of ${talent.ranks.length}`);
  });

  it("says an unknown class", async () => {
    await renderApp(`${TALENTS_PATH}/jedi`);
    expect(await screen.findByText(CLASSES_COPY.unknownClass("jedi"))).toBeTruthy();
  });

  it("says a broken link in plain text that is never announced, and starts empty", async () => {
    await open(`${MAGE}?b=garbage`);
    const note = screen.getByText(TALENTS_COPY.brokenLink);
    expect(note.props.accessibilityLiveRegion).toBeUndefined();
    expect(note.props.accessibilityRole).toBeUndefined();
    await settle();
    expect(said()).toEqual([]);
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(0, 51))).toBeTruthy();
  });

  it("puts the bar away while the keyboard is up", async () => {
    await open();
    expect(screen.getByTestId(TALENTS_TEST_IDS.bar)).toBeTruthy();
    jest.mocked(useKeyboardState).mockImplementation((selector) => selector?.({ isVisible: true } as never) as never);
    await fireEvent.press(cell(talent.name));
    expect(screen.queryByTestId(TALENTS_TEST_IDS.bar)).toBeNull();
    jest.mocked(useKeyboardState).mockReset();
  });
});

describe("spending points", () => {
  it("adds on a tap and takes out on a long press, announcing the last change once the taps stop", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(cell(talent.name));
    expect(rankOf(talent.name)).toBe(`rank 2 of ${talent.ranks.length}`);
    expect(screen).toHaveSearchParams({ class: "mage", b: expect.any(String), o: expect.any(String) });
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(2, 51))).toBeTruthy();
    await settle();
    expect(said()).toEqual([`${talent.name}, rank 2 of ${talent.ranks.length}. 49 points left.`]);
    await fireEvent(cell(talent.name), "longPress");
    expect(rankOf(talent.name)).toBe(`rank 1 of ${talent.ranks.length}`);
    await settle();
    expect(said().at(-1)).toBe(`${talent.name}, rank 1 of ${talent.ranks.length}. 50 points left.`);
  });

  it("holds a press as long as the website does, and a cell is a slider with the actions a screen reader needs", async () => {
    await open();
    const target = cell(talent.name);
    expect(target.props.accessibilityValue).toEqual({ min: 0, max: talent.ranks.length, now: 0, text: `rank 0 of ${talent.ranks.length}` });
    expect(target.props.accessibilityActions.map((action: { name: string }) => action.name)).toEqual(["increment", "decrement", "showDetails"]);
    expect(target.props.accessibilityLabel).not.toMatch(/[/?+→]/);
    const act1 = (actionName: string) => fireEvent(cell(talent.name), "accessibilityAction", { nativeEvent: { actionName } });
    await act1("increment");
    await act1("increment");
    expect(rankOf(talent.name)).toBe(`rank 2 of ${talent.ranks.length}`);
    await act1("decrement");
    expect(rankOf(talent.name)).toBe(`rank 1 of ${talent.ranks.length}`);
    // A press shorter than the delay is a tap, which adds; one as long as it takes one out.
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.longPress(cell(talent.name), { duration: TALENT_LONG_PRESS_MS });
    expect(rankOf(talent.name)).toBe(`rank 0 of ${talent.ranks.length}`);
    await act1("showDetails");
    expect(await screen.findByTestId(TALENTS_TEST_IDS.rankSheet)).toBeTruthy();
  });

  it("picks a cell and adds or removes from the bar", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    expect(cell(talent.name).props.accessibilityLabel).toBe(`${talent.name}, picked`);
    expect(bar().getByText(TALENT_MESSAGES.rankLine(1, talent.ranks.length, 50))).toBeTruthy();
    await fireEvent.press(bar().getByRole("button", { name: TALENT_MESSAGES.addPointTo(talent.name) }));
    expect(rankOf(talent.name)).toBe(`rank 2 of ${talent.ranks.length}`);
    await fireEvent.press(bar().getByRole("button", { name: TALENT_MESSAGES.removePointFrom(talent.name) }));
    expect(rankOf(talent.name)).toBe(`rank 1 of ${talent.ranks.length}`);
  });

  it("picks a refused cell, says why in the bar and aloud, and writes nothing, so the spend order survives", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    const before = { class: "mage", b: expect.any(String), o: expect.any(String) };
    expect(screen).toHaveSearchParams(before);
    const written = JSON.stringify(router);
    const locked = mage.trees[0].talents.find((each) => each.tier === 3)!;
    await fireEvent.press(cell(locked.name));
    const block = addBlock(mage.trees, spend(mage.trees, 1), 0, mage.trees[0].talents.indexOf(locked), 60)!;
    expect(bar().getByText(talentBlockMessage(block, mage.trees[0]))).toBeTruthy();
    expect(screen).toHaveSearchParams(before);
    expect(JSON.stringify(router)).toBe(written);
    await settle();
    expect(said().at(-1)).toMatch(/^Can't add a point\. Needs \d+ points? more in /);
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(1, 51))).toBeTruthy();
  });

  it("keeps twenty rapid taps, each added to the newest build", async () => {
    await open();
    const build = spend(mage.trees, 20);
    expect(build[1].concat(build[2]).every((rank) => rank === 0)).toBe(true);
    const taps = build[0].flatMap((rank, index) => Array<number>(rank).fill(index));
    // Pressed together, before the screen has drawn any of them.
    await act(async () => {
      for (const index of taps) await fireEvent.press(cell(mage.trees[0].talents[index].name));
    });
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(20, 51))).toBeTruthy();
    expect(screen).toHaveSearchParams({ class: "mage", b: expect.any(String), o: expect.any(String) });
  });

  it("says why a closed cell is closed as its hint, as a swipe lands on it, and gives an open one none", async () => {
    await open();
    const locked = mage.trees[0].talents.find((each) => each.tier === 3)!;
    const block = addBlock(mage.trees, emptyBuild(mage.trees), 0, mage.trees[0].talents.indexOf(locked), 60)!;
    expect(cell(locked.name).props.accessibilityHint).toBe(talentBlockMessage(block, mage.trees[0]));
    expect(cell(talent.name).props.accessibilityHint).toBeUndefined();
  });

  it("keeps taps that arrive between the screen's renders, before the route has drawn the earlier ones", async () => {
    await open();
    const target = talent.ranks.length;
    heldWrites.hold = true;
    // Each press is its own event: the screen renders after it (the pick, the announcement) while the route still shows the build from before.
    for (let tap = 0; tap < target; tap += 1) {
      await fireEvent.press(cell(talent.name));
      await act(async () => {});
    }
    expect(rankOf(talent.name)).toBe(`rank 0 of ${target}`);
    await act(async () => heldWrites.release());
    expect(rankOf(talent.name)).toBe(`rank ${target} of ${target}`);
  });

  it("never adds history: Back leaves the calculator", async () => {
    await open();
    for (let tap = 0; tap < 3; tap += 1) await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByRole("tab", { name: treeSplitLabels(mage.trees, spend(mage.trees, 0))[1].spoken }));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("the level", () => {
  it("steps with − and +, commits a typed level when the field is left, and announces it", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.levelDown }));
    expect(screen).toHaveSearchParams({ class: "mage", lvl: "59" });
    const field = screen.getByLabelText(TALENT_MESSAGES.levelLabel);
    await fireEvent.changeText(field, "4");
    await fireEvent.changeText(field, "45");
    expect(screen).toHaveSearchParams({ class: "mage", lvl: "59" });
    await fireEvent(field, "blur");
    expect(screen).toHaveSearchParams({ class: "mage", lvl: "45" });
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(0, 36))).toBeTruthy();
    await settle();
    expect(said().at(-1)).toBe("Level 45, 36 points.");
  });

  it("puts the level back when the field is emptied and left", async () => {
    await open();
    const field = screen.getByLabelText(TALENT_MESSAGES.levelLabel);
    await fireEvent.changeText(field, "");
    await fireEvent(field, "blur");
    expect(screen.getByLabelText(TALENT_MESSAGES.levelLabel).props.value).toBe("60");
    expect(screen).toHaveSearchParams({ class: "mage" });
  });

  it("snaps a level the points need more than to the lowest allowed and says so", async () => {
    const build = spend(mage.trees, 31);
    await open(`${talentBuildHref("mage", build, 40, null)}`);
    expect(screen.getByLabelText(TALENT_MESSAGES.levelLabel).props.value).toBe("40");
    await fireEvent.changeText(screen.getByLabelText(TALENT_MESSAGES.levelLabel), "20");
    await fireEvent(screen.getByLabelText(TALENT_MESSAGES.levelLabel), "blur");
    expect(screen.getByTestId(TALENTS_TEST_IDS.minLevelNote)).toHaveTextContent(TALENT_MESSAGES.minLevelNote(40));
    expect(screen.getByLabelText(TALENT_MESSAGES.levelLabel).props.value).toBe("40");
    expect(screen.getByRole("button", { name: TALENT_MESSAGES.levelDown })).toBeDisabled();
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(31, 31))).toBeTruthy();
    expect(bar().getByText(TALENT_MESSAGES.noPointsLeft(40))).toBeTruthy();
  });

  it("says all the points are spent at 60", async () => {
    await open(talentBuildHref("mage", spend(mage.trees, 51), 60, null));
    expect(bar().getByText(TALENT_MESSAGES.allSpent(51))).toBeTruthy();
  });
});

describe("the trees", () => {
  it("opens a ?talent= link on that talent's tree, picked, and says nothing", async () => {
    const frost = mage.trees[2].talents[1];
    await open(`${MAGE}?talent=${frost.id}`);
    const [, , third] = treeSplitLabels(mage.trees, spend(mage.trees, 0));
    expect(screen.getByRole("tab", { name: third.spoken, selected: true })).toBeTruthy();
    expect(bar().getByText(frost.name)).toBeTruthy();
    expect(cell(frost.name).props.accessibilityLabel).toMatch(/, picked$/);
    await settle();
    expect(said()).toEqual([]);
  });

  it("ignores another class's talent", async () => {
    const [{ talents }] = (await loadTalentClass("warlock")).trees;
    await open(`${MAGE}?talent=${talents[0].id}`);
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
  });

  it("leaves no talent picked in a tree the tabs have moved off", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    expect(bar().getByText(talent.name)).toBeTruthy();
    const [, fire] = treeSplitLabels(mage.trees, spend(mage.trees, 1));
    await fireEvent.press(screen.getByRole("tab", { name: fire.spoken }));
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
  });

  it("puts the keyboard away when it opens a talent's details", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await open();
    await fireEvent(cell(talent.name), "accessibilityAction", { nativeEvent: { actionName: "showDetails" } });
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it("changes tree by tab, replaces the address, announces the tree once and reopens on it", async () => {
    await open();
    const [, fire] = treeSplitLabels(mage.trees, spend(mage.trees, 0));
    await fireEvent.press(screen.getByRole("tab", { name: fire.spoken }));
    expect(screen).toHaveSearchParams({ class: "mage", tree: "1" });
    expect(screen.getByRole("header", { name: new RegExp(`^${mage.trees[1].name} tree`) })).toBeTruthy();
    await settle();
    expect(said()).toEqual([fire.spoken]);
    await open(`${MAGE}?tree=2`);
    expect(screen.getByRole("header", { name: new RegExp(`^${mage.trees[2].name} tree`) })).toBeTruthy();
  });
});

const HIDDEN = { includeHiddenElements: true } as const;

/** Presses the button of the confirmation the screen asked, as the player would. */
function answer(buttonText: string) {
  const [, , buttons] = alert.mock.calls.at(-1) ?? [];
  const button = buttons?.find((each) => each.text === buttonText);
  if (!button) throw new Error(`no ${buttonText} button asked`);
  return act(async () => button.onPress?.());
}

describe("copying the link", () => {
  it("puts the build's address on the clipboard and says so, without any name from the player's own pages", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: "alliance", classId: "mage", level: 30, characterSlug: "test-character-1", zoneId: null, position: null });
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.copyLink));
    const copied = clipboard.mock.calls.at(-1)?.[0] ?? "";
    expect(copied.startsWith(`${WEB_BASE_URL}${MAGE}?`)).toBe(true);
    expect(copied).toMatch(/[?&]b=/);
    expect(copied).toMatch(/[?&]o=/);
    expect(copied).not.toMatch(/test-character-1|character|name/i);
    expect(await screen.findByText(TALENTS_COPY.shareCopied)).toBeTruthy();
  });

  it("is the same address the website builds for that build, level and order", async () => {
    await open(`${MAGE}?lvl=40`);
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.copyLink));
    const build = addPoint(mage.trees, emptyBuild(mage.trees), 0, 0, 40);
    expect(clipboard).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${talentBuildHref("mage", build, 40, [[0, 0]])}`);
  });

  it("leaves out what the page's own address carries: the tab and a one-shot talent link", async () => {
    await open(`${MAGE}?tree=1&talent=${encodeURIComponent(talent.name)}`);
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.copyLink));
    expect(clipboard.mock.calls.at(-1)?.[0]).toBe(`${WEB_BASE_URL}${MAGE}`);
  });

  it("says it couldn't when the clipboard refuses", async () => {
    clipboard.mockRejectedValueOnce(new Error("refused"));
    await open();
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.copyLink));
    expect(await screen.findByText(TALENT_MESSAGES.copyLinkFailed)).toBeTruthy();
  });
});

describe("resetting the build", () => {
  it("has nothing to reset with no point spent", async () => {
    await open();
    expect(screen.getByTestId(TALENTS_TEST_IDS.reset).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    expect(alert).not.toHaveBeenCalled();
  });

  it("asks first, naming the class and how many points, and keeps the build when it is declined", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    expect(alert).toHaveBeenCalledWith(TALENT_MESSAGES.resetTitle("Mage"), TALENT_MESSAGES.resetBody(2), expect.any(Array), expect.anything());
    await answer(TALENT_MESSAGES.keepBuild);
    expect(rankOf(talent.name)).toBe(`rank 2 of ${talent.ranks.length}`);
    expect(screen.queryByText(TALENTS_COPY.resetDone("Mage"))).toBeNull();
  });

  it("words one point as 'your point' rather than 'all 1 point'", () => {
    expect(TALENT_MESSAGES.resetBody(1)).toBe("This takes back your point. You can undo it right after.");
    expect(TALENT_MESSAGES.resetBody(3)).toBe("This takes back all 3 points. You can undo it right after.");
  });

  it("takes every point back when confirmed, and says so with an Undo that puts back the build, level and spend order", async () => {
    await open(`${MAGE}?lvl=40`);
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    expect(rankOf(talent.name)).toBe(`rank 0 of ${talent.ranks.length}`);
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(0, 31))).toBeTruthy();
    // The bar was about the talent that was picked; with the points gone it is back to its hint.
    expect(bar().getByText(TALENT_MESSAGES.barHint)).toBeTruthy();
    expect(bar().queryByText(talent.name)).toBeNull();
    expect(await screen.findByText(TALENTS_COPY.resetDone("Mage"))).toBeTruthy();
    expect(screen.queryAllByTestId(TALENTS_TEST_IDS.orderRow)).toHaveLength(0);
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.undo }));
    expect(rankOf(talent.name)).toBe(`rank 2 of ${talent.ranks.length}`);
    expect(screen.getByText(TALENT_MESSAGES.pointsSpent(2, 31))).toBeTruthy();
    expect(screen.getAllByTestId(TALENTS_TEST_IDS.orderRow)).toHaveLength(2);
  });

  it("closes its Undo toast when the player goes on to another screen, so no dead button is left", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    await screen.findByText(TALENTS_COPY.resetDone("Mage"));
    await act(async () => router.push("/wow-forever/talents"));
    await screen.findByTestId(TALENTS_TEST_IDS.classes);
    expect(screen.queryByText(TALENTS_COPY.resetDone("Mage"))).toBeNull();
    expect(screen.queryByRole("button", { name: TALENT_MESSAGES.undo })).toBeNull();
  });

  it("keeps the points spent after the Reset when its Undo is pressed, and says nothing was restored", async () => {
    const [first, second] = mage.trees[0].talents;
    await open();
    await fireEvent.press(cell(first.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    await screen.findByText(TALENTS_COPY.resetDone("Mage"));
    await fireEvent.press(cell(second.name));
    announce.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.undo }));
    await settle();
    expect(rankOf(second.name)).toBe(`rank 1 of ${second.ranks.length}`);
    expect(rankOf(first.name)).toBe(`rank 0 of ${first.ranks.length}`);
    expect(said()).not.toContain(TALENT_MESSAGES.buildRestored);
  });

  it("says the build is back, once, after an Undo that restored it", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    await screen.findByText(TALENTS_COPY.resetDone("Mage"));
    announce.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.undo }));
    await settle();
    expect(said()).toEqual([TALENT_MESSAGES.buildRestored]);
  });

  it("shows its Undo toast above the pinned bar, so a tap meant for Undo can't land on the bar's Remove", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent(screen.getByTestId(TALENTS_TEST_IDS.bar), "layout", { nativeEvent: { layout: { height: 220, width: 360, x: 0, y: 0 } } });
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    const toast = await screen.findByRole("alert", { name: TALENTS_COPY.resetDone("Mage") });
    expect(StyleSheet.flatten(toast.parent?.props.style).bottom).toBeGreaterThanOrEqual(220);
  });

  it("gives the room back to its Undo toast when the keyboard opens", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent(screen.getByTestId(TALENTS_TEST_IDS.bar), "layout", { nativeEvent: { layout: { height: 220, width: 360, x: 0, y: 0 } } });
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    const toast = await screen.findByRole("alert", { name: TALENTS_COPY.resetDone("Mage") });
    expect(StyleSheet.flatten(toast.parent?.props.style).bottom).toBeGreaterThanOrEqual(220);
    try {
      jest.mocked(useKeyboardState).mockImplementation((selector) => selector?.({ isVisible: true } as never) as never);
      await fireEvent.press(cell(talent.name));
      expect(StyleSheet.flatten(screen.getByRole("alert", { name: TALENTS_COPY.resetDone("Mage") }).parent?.props.style).bottom).toBeLessThan(220);
    } finally {
      jest.mocked(useKeyboardState).mockReset();
    }
  });

  it("gives no room to a toast raised while the screen is not the one showing", async () => {
    const isFocused = jest.mocked(IsFocused.useIsFocused);
    const actual = jest.requireActual("expo-router/build/useIsFocused").useIsFocused;
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent(screen.getByTestId(TALENTS_TEST_IDS.bar), "layout", { nativeEvent: { layout: { height: 220, width: 360, x: 0, y: 0 } } });
    try {
      isFocused.mockReturnValue(false);
      await fireEvent.press(cell(talent.name));
      await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
      await answer(TALENT_MESSAGES.reset);
      const toast = await screen.findByRole("alert", { name: TALENTS_COPY.resetDone("Mage") });
      expect(StyleSheet.flatten(toast.parent?.props.style).bottom).toBeLessThan(220);
    } finally {
      isFocused.mockImplementation(actual);
    }
  });

  it("closes its Undo when the screen is left, so a late Undo can't write a build onto the page the player moved to", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    expect(await screen.findByText(TALENTS_COPY.resetDone("Mage"))).toBeTruthy();
    await act(async () => router.back());
    await act(async () => jest.advanceTimersByTimeAsync(TALENT_ANNOUNCE_DELAY_MS));
    expect(screen.queryByText(TALENTS_COPY.resetDone("Mage"))).toBeNull();
  });
});

describe("the spend order", () => {
  it("is not there before the first point, nor after a reset takes them all back", async () => {
    await open();
    expect(screen.queryByTestId(TALENTS_TEST_IDS.order)).toBeNull();
    await fireEvent.press(cell(talent.name));
    expect(screen.getByTestId(TALENTS_TEST_IDS.order)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.reset));
    await answer(TALENT_MESSAGES.reset);
    expect(screen.queryByTestId(TALENTS_TEST_IDS.order)).toBeNull();
  });

  it("lists each point as its level, tree and talent, with an undo only on the newest", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(cell(talent.name));
    const rows = screen.getAllByTestId(TALENTS_TEST_IDS.orderRow);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Level 10", HIDDEN)).toBeTruthy();
    expect(within(rows[1]).getByText("Level 11", HIDDEN)).toBeTruthy();
    // The row's own label says the level once; the visible "Level N" is left out of what a screen reader reads.
    expect(within(rows[0]).getByText("Level 10", HIDDEN).props.importantForAccessibility).toBe("no-hide-descendants");
    expect(within(rows[1]).getByText(talent.name)).toBeTruthy();
    expect(within(rows[0]).queryByTestId(TALENTS_TEST_IDS.orderUndo)).toBeNull();
    expect(screen.getAllByTestId(TALENTS_TEST_IDS.orderUndo)).toHaveLength(1);
    expect(screen.getByRole("button", { name: TALENTS_COPY.undoLast(talent.name) })).toBeTruthy();
  });

  it("takes the newest point out when its undo is pressed, whichever talent that was", async () => {
    const [first, second] = mage.trees[0].talents;
    await open();
    await fireEvent.press(cell(first.name));
    await fireEvent.press(cell(second.name));
    await fireEvent.press(screen.getByTestId(TALENTS_TEST_IDS.orderUndo));
    expect(rankOf(second.name)).toBe(`rank 0 of ${second.ranks.length}`);
    expect(rankOf(first.name)).toBe(`rank 1 of ${first.ranks.length}`);
    expect(screen.getAllByTestId(TALENTS_TEST_IDS.orderRow)).toHaveLength(1);
  });

  it("is left out of a link that has points but no recorded order", async () => {
    await open(talentBuildHref("mage", spend(mage.trees, 2), 60, null));
    expect(screen.queryByTestId(TALENTS_TEST_IDS.order)).toBeNull();
  });

  it("folds shut to its count and open again", async () => {
    await open();
    await fireEvent.press(cell(talent.name));
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.orderToggle(1) }));
    expect(screen.queryByTestId(TALENTS_TEST_IDS.orderRow)).toBeNull();
    expect(screen.getByText(TALENT_MESSAGES.orderSummary(1), { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.orderToggle(1) }));
    expect(screen.getAllByTestId(TALENTS_TEST_IDS.orderRow)).toHaveLength(1);
  });
});

describe("while loading", () => {
  it("has the loaded screen's blocks, then the trees", async () => {
    let arrive!: () => void;
    load.mockImplementationOnce(() => new Promise((resolve) => (arrive = () => resolve(mage))));
    await renderApp(MAGE);
    const blocks = [TALENTS_TEST_IDS.level, TALENTS_TEST_IDS.shareBar, TALENTS_TEST_IDS.tabs, TALENTS_TEST_IDS.treeHeading, TALENTS_TEST_IDS.tierLine, TALENTS_TEST_IDS.grid, TALENTS_TEST_IDS.about, TALENTS_TEST_IDS.bar];
    for (const id of blocks) expect(screen.getByTestId(id, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: TALENT_MESSAGES.loading })).toBeTruthy();
    await act(async () => arrive());
    await screen.findByRole("header", { name: /tree, \d+ points?$/ });
    for (const id of blocks) expect(screen.getByTestId(id)).toBeTruthy();
  });

  it("says when the trees didn't load and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("offline"));
    await renderApp(MAGE);
    expect(await screen.findByText(TALENTS_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: TALENT_MESSAGES.retry }));
    expect(await screen.findByRole("header", { name: /tree, \d+ points?$/ })).toBeTruthy();
    expect(screen).toHavePathname(MAGE);
  });
});
