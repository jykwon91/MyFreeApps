import { questLevelText, questStepText } from "@mygamingassistant/api-client/wow/lib/dungeons/describeQuest";
import { loadQuestDetail } from "@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import type { QuestDetailLoad } from "@mygamingassistant/api-client/wow/types/quests/questDetailLoad";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { QUEST_SKELETON_FACTS, QUEST_TEST_ID, QUEST_TEST_IDS, QUESTS_MESSAGES, QUESTS_TEST_ID } from "../src/constants/wowQuests";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail or wait for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail", () => ({
  loadQuestDetail: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail").loadQuestDetail),
}));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadQuestDetail);
/** A quest in a line (three before it, two after), a dungeon quest with two rewards to choose from, and a quest with three to choose from. */
const CHAIN = 192;
const DUNGEON = 2240;
const CHOICES = 4740;
let real: (id: number) => Promise<QuestDetailLoad>;

const page = (id: number) => questPageHref(id);
const facts = () => screen.getAllByTestId(QUEST_TEST_IDS.fact);
const fact = (label: string) => within(facts().find((each) => within(each).queryByRole("header", { name: label })) as never);

async function open(id: number) {
  await renderApp(page(id));
  await screen.findByTestId(QUEST_TEST_IDS.chips, HIDDEN).catch(() => undefined);
  await screen.findByText(QUESTS_MESSAGES.questNumber(id));
}

beforeAll(() => {
  real = jest.requireActual("@mygamingassistant/api-client/wow/lib/quests/loadQuestDetail").loadQuestDetail;
});
beforeEach(() => load.mockClear());

describe("a quest in a line", () => {
  it("shows the title, the level line, the step chip and the quest's number, as the website does", async () => {
    const { quest } = await real(CHAIN);
    await open(CHAIN);
    expect(quest).not.toBeNull();
    if (!quest) return;
    expect(screen.getAllByText(quest.title).length).toBeGreaterThan(0);
    expect(screen.getByText(`${questLevelText(quest)} · Both factions`)).toBeTruthy();
    expect(screen.getByText(questStepText(quest) as string)).toBeTruthy();
    expect(screen.getByText(QUESTS_MESSAGES.inGameFiles)).toBeTruthy();
    expect(within(screen.getByTestId(QUEST_TEST_ID)).getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });

  it("lists the line in order with this quest in words, each other quest a link to its page", async () => {
    const { quest } = await real(CHAIN);
    await open(CHAIN);
    if (!quest) throw new Error("no quest");
    const chain = within(screen.getByTestId(QUEST_TEST_IDS.chain));
    expect(chain.getAllByRole("link")).toHaveLength(quest.chain.length + quest.after.length);
    const total = quest.chain.length + quest.after.length + 1;
    expect(chain.getByLabelText(`${QUESTS_MESSAGES.thisQuest}: ${quest.title}, Step ${quest.chain.length + 1} of ${total}`)).toBeTruthy();
    quest.chain.forEach((each, at) => expect(chain.getByLabelText(new RegExp(`^${each.title}, Step ${at + 1} of ${total}, level ${each.level}`))).toBeTruthy());
    quest.after.forEach((each, at) => expect(chain.getByLabelText(new RegExp(`^${each.title}, Step ${quest.chain.length + 2 + at} of ${total}, level ${each.level}`))).toBeTruthy());
    expect(chain.getByText(`${quest.chain.length + 1}.`)).toBeTruthy();
    expect(chain.getByText(new RegExp(QUESTS_MESSAGES.thisQuest))).toBeTruthy();
  });

  it("pushes the next quest from a step, and Back pops one step at a time", async () => {
    const { quest } = await real(CHAIN);
    await open(CHAIN);
    if (!quest) throw new Error("no quest");
    const next = quest.after[0];
    await fireEvent.press(within(screen.getByTestId(QUEST_TEST_IDS.chain)).getByRole("link", { name: new RegExp(`^${next.title}, Step \\d+ of \\d+, level ${next.level}`) }));
    expect(screen).toHavePathname(page(next.id));
    await act(async () => router.back());
    expect(screen).toHavePathname(page(CHAIN));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("goes back to the quest below instead of piling up a copy when a step leads there", async () => {
    const { quest } = await real(CHAIN);
    await open(CHAIN);
    if (!quest) throw new Error("no quest");
    await fireEvent.press(within(screen.getByTestId(QUEST_TEST_IDS.chain)).getAllByRole("link")[quest.chain.length]);
    expect(screen).toHavePathname(page(quest.after[0].id));
    // That quest's line has this one just before it.
    await fireEvent.press(within(screen.getByTestId(QUEST_TEST_IDS.chain)).getAllByRole("link")[quest.chain.length]);
    expect(screen).toHavePathname(page(CHAIN));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("has Given by, Quest chain and Hand in to, with no Directions or map links and no dungeon link on a quest outside one", async () => {
    await open(CHAIN);
    expect(fact(QUESTS_MESSAGES.given).getByText("Sir S. J. Erlgadin")).toBeTruthy();
    expect(fact(QUESTS_MESSAGES.given).getByText(/Nesingwary's Expedition · 35\.6, 10\.5/)).toBeTruthy();
    expect(fact(QUESTS_MESSAGES.handIn).getByText("Sir S. J. Erlgadin")).toBeTruthy();
    expect(screen.queryByText(/Directions/)).toBeNull();
    expect(screen.queryByText(/World Map/)).toBeNull();
    expect(screen.queryByText(QUESTS_MESSAGES.viewDungeon)).toBeNull();
  });
});

describe("a dungeon quest", () => {
  it("marks the giver as inside the dungeon, lists what to choose from, and links to the dungeon's page, which Back returns from", async () => {
    const { quest, dungeonSlug } = await real(DUNGEON);
    await open(DUNGEON);
    if (!quest) throw new Error("no quest");
    expect(quest.givers[0].insideDungeon).toBe(true);
    expect(within(facts()[0]).getByText(QUESTS_MESSAGES.insideDungeon)).toBeTruthy();
    expect(fact(QUESTS_MESSAGES.rewards).getByText(QUESTS_MESSAGES.chooseOne)).toBeTruthy();
    expect(screen.getAllByTestId(QUEST_TEST_IDS.reward)).toHaveLength(quest.choices.length);
    await fireEvent.press(screen.getByRole("link", { name: QUESTS_MESSAGES.viewDungeon }));
    expect(screen).toHavePathname(`/wow-forever/dungeons/${dungeonSlug}`);
    await act(async () => router.back());
    expect(screen).toHavePathname(`/wow-forever/quests/${DUNGEON}`);
  });
});

describe("a quest with a choice of rewards", () => {
  it("names each reward item, in the website's order, with Choose one of", async () => {
    const { quest } = await real(CHOICES);
    await open(CHOICES);
    if (!quest) throw new Error("no quest");
    expect(quest.choices.length).toBeGreaterThanOrEqual(3);
    const rewards = fact(QUESTS_MESSAGES.rewards);
    expect(rewards.getByText(QUESTS_MESSAGES.chooseOne)).toBeTruthy();
    const names = screen.getAllByTestId(QUEST_TEST_IDS.reward).map((reward) => within(reward).getAllByRole("button")[0].props.accessibilityLabel as string);
    expect(names.map((name) => name.split(",")[0])).toEqual([...quest.choices, ...quest.rewards].map((reward) => reward.name));
  });
});

describe("a quest address with leading zeros", () => {
  it("opens the quest and takes the plain address, so a link to it goes back instead of piling up a copy", async () => {
    await renderApp("/wow-forever/quests/0192");
    await screen.findByText(QUESTS_MESSAGES.questNumber(CHAIN));
    expect(screen).toHavePathname(page(CHAIN));
  });
});

describe("a reward that comes in a stack", () => {
  const STACK = 1370;

  it("shows the count beside the name, and a screen reader hears it with the name", async () => {
    const { quest } = await real(STACK);
    const reward = quest?.choices.find((each) => each.count > 1);
    if (!reward) throw new Error("no stacked reward");
    await open(STACK);
    const row = within(screen.getAllByTestId(QUEST_TEST_IDS.reward).find((each) => within(each).queryByText(`× ${reward.count}`, HIDDEN)) as never);
    expect(row.getByText(reward.name)).toBeTruthy();
    expect(row.getAllByRole("button")[0].props.accessibilityLabel).toContain(`× ${reward.count}`);
  });
});

describe("a quest that isn't there", () => {
  it.each([["a number we haven't got", "99999999"], ["not a number", "abc"]])("says so for %s and offers the search, which replaces it", async (_label, id) => {
    await renderApp(`/wow-forever/quests/${id}`);
    expect(await screen.findByText(QUESTS_MESSAGES.notFoundTitle)).toBeTruthy();
    expect(screen.getByText(QUESTS_MESSAGES.notFoundMessage)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: QUESTS_MESSAGES.searchQuests }));
    expect(await screen.findByTestId(QUESTS_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/quests");
    // Back skips the bad link and goes to the menu it was opened over.
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("while the quest loads", () => {
  it("draws the page's own pieces as an outline, under the same test ids", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(page(CHAIN));
    for (const id of [QUEST_TEST_IDS.title, QUEST_TEST_IDS.meta, QUEST_TEST_IDS.chips]) expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    expect(screen.getAllByTestId(QUEST_TEST_IDS.fact, HIDDEN)).toHaveLength(QUEST_SKELETON_FACTS);
    expect(screen.getByLabelText(QUESTS_MESSAGES.loadingQuest, HIDDEN)).toBeTruthy();
  });

  it("has those pieces once loaded", async () => {
    await open(CHAIN);
    for (const id of [QUEST_TEST_IDS.title, QUEST_TEST_IDS.meta, QUEST_TEST_IDS.chips]) expect(screen.getAllByTestId(id)).toHaveLength(1);
    expect(screen.getAllByTestId(QUEST_TEST_IDS.fact).length).toBeGreaterThanOrEqual(3);
  });

  it("says it couldn't load, and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(page(CHAIN));
    expect(await screen.findByText(QUESTS_MESSAGES.questLoadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(QUESTS_MESSAGES.questNumber(CHAIN))).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
