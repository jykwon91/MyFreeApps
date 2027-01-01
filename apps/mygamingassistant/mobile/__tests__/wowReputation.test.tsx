import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { REPUTATION_PROFESSIONS_STORAGE_KEY, REPUTATION_REWARDS_SHOWN, REPUTATION_SKELETON_CARDS, REPUTATION_TEXT, REWARD_SHOW_LABEL } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { REPUTATION_NOTE } from "@mygamingassistant/api-client/wow/data/reputation/reputationNote";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { loadGearData } from "@mygamingassistant/api-client/wow/gear/gearDataLoader";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { loadClientItems } from "@mygamingassistant/api-client/wow/lib/clientItemsLoader";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { buildReputationView } from "@mygamingassistant/api-client/wow/lib/reputation/buildReputationView";
import { classItemScore } from "@mygamingassistant/api-client/wow/lib/reputation/classItemScore";
import { earnQuestText } from "@mygamingassistant/api-client/wow/lib/reputation/earnText";
import { loadReputation } from "@mygamingassistant/api-client/wow/lib/reputation/loadReputation";
import { rewardFacts } from "@mygamingassistant/api-client/wow/lib/reputation/rewardFacts";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { ReputationData } from "@mygamingassistant/api-client/wow/types/reputation/reputationData";
import type { ReputationView } from "@mygamingassistant/api-client/wow/types/reputation/reputationView";
import { REWARD_SHOW, type RewardShow } from "@mygamingassistant/api-client/wow/types/reputation/rewardShow";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { REPUTATION_COUNT_ANNOUNCE_DELAY_MS, REPUTATION_MESSAGES, REPUTATION_ROWS_PER_SKELETON_CARD, REPUTATION_TEST_ID, REPUTATION_TEST_IDS } from "../src/constants/wowReputation";
import { directionsParams } from "../test-support/directionsParams";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/reputation/loadReputation", () => ({
  loadReputation: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/reputation/loadReputation").loadReputation),
}));

const PAGE = "/wow-forever/reputation";
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadReputation);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let data: ReputationData;
let items: ClientItemList;
let equipStats: Awaited<ReturnType<typeof loadGearData>>["equipStats"];

const setPlayer = (patch: { faction?: PlayerFaction; classId?: WowClassId } = {}) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: null, zoneId: null, position: null, ...patch });
const setProfessions = (professions: CraftingProfession[]) => writeStored(REPUTATION_PROFESSIONS_STORAGE_KEY, professions);
const viewFor = (show: RewardShow = REWARD_SHOW.mine, factionId: number | null = null, faction: PlayerFaction = FACTION.alliance, classId: WowClassId = "warlock"): ReputationView =>
  buildReputationView(data, items, { classId, faction, professions: ["tailoring"] }, { show, factionId }, classItemScore(classId, items.clientBuild, equipStats));
const countText = (view: ReputationView) => [REPUTATION_MESSAGES.rewards(view.shown), view.otherSide > 0 ? REPUTATION_TEXT.otherSide(view.otherSide) : ""].filter(Boolean).join(" · ");

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(REPUTATION_TEST_ID);
  await screen.findAllByText(/rewards?( ·|$)/);
}

beforeAll(async () => {
  [data, items] = await Promise.all([loadReputation(), loadClientItems()]);
  equipStats = (await loadGearData()).equipStats;
  load.mockClear();
});

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY, REPUTATION_PROFESSIONS_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  setPlayer();
  setProfessions(["tailoring"]);
  load.mockClear();
  announce.mockClear();
});

describe("opening the reputation rewards", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Reputation rewards, Rewards for each faction standing, and where to buy\./ }));
    expect(await screen.findByTestId(REPUTATION_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("says where the list comes from, as the website does", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: REPUTATION_NOTE.summary }));
    expect(await screen.findByText(REPUTATION_NOTE.tags)).toBeTruthy();
    expect(screen.getByText(REPUTATION_NOTE.prices)).toBeTruthy();
  });

  it("shows what the website shows for an Alliance warlock with tailoring: the same count and a card per faction", async () => {
    await open();
    const view = viewFor();
    expect(screen.getByText(countText(view))).toBeTruthy();
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.faction, HIDDEN).length).toBeGreaterThan(0);
    const [first] = view.groups;
    const card = within(screen.getAllByTestId(REPUTATION_TEST_IDS.faction)[0]);
    expect(card.getAllByText(first.faction.name).length).toBeGreaterThan(0);
    expect(card.getByText(REPUTATION_MESSAGES.rewards(first.rewards.length))).toBeTruthy();
  });

  it("shows each reward with its icon, standing, price, tag and where it is sold or got", async () => {
    const group = viewFor().groups.find((g) => g.rewards.slice(0, REPUTATION_REWARDS_SHOWN).some((r) => r.reward.vendors.length > 0));
    const entry = group?.rewards.slice(0, REPUTATION_REWARDS_SHOWN).find((r) => r.reward.vendors.length > 0);
    if (!group || !entry) throw new Error("no reward with a vendor");
    await open(`${PAGE}?faction=${group.faction.id}`);
    const row = within(screen.getAllByTestId(REPUTATION_TEST_IDS.reward)[group.rewards.indexOf(entry)]);
    expect(row.getByText(entry.reward.name)).toBeTruthy();
    expect(row.getAllByTestId(/^game-icon/, HIDDEN).length).toBeGreaterThan(0);
    expect(row.getByText(entry.reward.rank)).toBeTruthy();
    for (const fact of rewardFacts(entry.reward, entry.item)) expect(row.getByText(fact)).toBeTruthy();
    expect(row.getByLabelText(`${entry.fit.label}: ${entry.fit.reason}`)).toBeTruthy();
    expect(row.getAllByTestId(REPUTATION_TEST_IDS.vendor).length).toBeGreaterThan(0);
  });

  it("gives each reward vendor with a place a Directions link to it, and none to a vendor inside an instance", async () => {
    const group = viewFor().groups.find((g) => g.rewards.slice(0, REPUTATION_REWARDS_SHOWN).some((r) => r.reward.vendors.some((v) => v.spot)));
    const entry = group?.rewards.slice(0, REPUTATION_REWARDS_SHOWN).find((r) => r.reward.vendors.some((v) => v.spot));
    const vendor = entry?.reward.vendors.find((v) => v.spot);
    if (!group || !entry || !vendor?.spot) throw new Error("no reward sold at a place");
    await open(`${PAGE}?faction=${group.faction.id}`);
    const row = within(screen.getAllByTestId(REPUTATION_TEST_IDS.reward)[group.rewards.indexOf(entry)]);
    const links = row.getAllByRole("link", { name: DIRECTIONS_COPY.directionsTo(vendor.name) });
    expect(links.length).toBeGreaterThan(0);
    expect(row.getAllByRole("link", { name: /^Directions to / })).toHaveLength(entry.reward.vendors.filter((v) => v.spot).length);
    await fireEvent.press(links[0]);
    expect(screen).toHavePathname("/wow-forever/map");
    expect(screen).toHaveSearchParams(directionsParams(vendor.spot));
  });

  it("gives each creature to farm for a standing a Directions link", async () => {
    const group = viewFor().groups.find((g) => g.earn && g.earn.kills.some((k) => k.side !== FACTION.horde));
    if (!group?.earn) throw new Error("no faction with creatures to farm");
    const kill = group.earn.kills.find((k) => k.side !== FACTION.horde);
    await open(`${PAGE}?faction=${group.faction.id}`);
    await fireEvent.press(screen.getByRole("button", { name: `${REPUTATION_MESSAGES.earnTitle}, ${group.faction.name}` }));
    expect((await screen.findAllByRole("link", { name: DIRECTIONS_COPY.directionsTo(kill?.name ?? "") })).length).toBeGreaterThan(0);
  });

  it("keeps the first few rewards of a long faction and names the rest on a button", async () => {
    await open(`${PAGE}?faction=${viewFor().groups.find((g) => g.rewards.length > REPUTATION_REWARDS_SHOWN)?.faction.id}`);
    const [group] = viewFor(REWARD_SHOW.mine, viewFor().groups.find((g) => g.rewards.length > REPUTATION_REWARDS_SHOWN)?.faction.id ?? null).groups;
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.reward)).toHaveLength(REPUTATION_REWARDS_SHOWN);
    await fireEvent.press(screen.getByRole("button", { name: `Show all ${group.rewards.length} rewards` }));
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.reward)).toHaveLength(group.rewards.length);
  });

  it("folds how to earn a standing away, and opens it to the top quests", async () => {
    const withQuests = viewFor().groups.find((g) => g.earn && g.earn.quests.some((q) => q.side === FACTION.alliance || q.side === FACTION.neutral));
    if (!withQuests?.earn) throw new Error("no faction with quests");
    await open(`${PAGE}?faction=${withQuests.faction.id}`);
    expect(screen.queryByText(earnQuestText(withQuests.earn.quests[0]))).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: `${REPUTATION_MESSAGES.earnTitle}, ${withQuests.faction.name}` }));
    expect(await screen.findByText(earnQuestText(withQuests.earn.quests.filter((q) => q.side !== FACTION.horde)[0]))).toBeTruthy();
  });

  it("says when how to earn a faction's standing isn't known", async () => {
    const unknown = viewFor().groups.find((g) => !g.earn);
    if (!unknown) throw new Error("every faction has an earn entry");
    await open(`${PAGE}?faction=${unknown.faction.id}`);
    expect(screen.getByText(REPUTATION_TEXT.noEarn)).toBeTruthy();
  });
});

describe("the filters", () => {
  it("shows another tag from the Show sheet, in the route, without adding to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${REPUTATION_MESSAGES.show}, `) }));
    await fireEvent.press(await screen.findByRole("radio", { name: new RegExp(`^${REWARD_SHOW_LABEL.all} \\(\\d+\\)$`) }));
    expect(screen).toHaveSearchParams({ show: "all" });
    expect(await screen.findByText(countText(viewFor(REWARD_SHOW.all)))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("counts each Show choice as the website does", async () => {
    await open();
    const view = viewFor();
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${REPUTATION_MESSAGES.show}, `) }));
    const everything = view.tagCounts.class + view.tagCounts.profession + view.tagCounts.general + view.tagCounts.other;
    expect(await screen.findByRole("radio", { name: `${REWARD_SHOW_LABEL.all} (${everything})` })).toBeTruthy();
    expect(screen.getByRole("radio", { name: `${REWARD_SHOW_LABEL.profession} (${view.tagCounts.profession})` })).toBeTruthy();
  });

  it("picks one faction from its sheet and keeps only its card", async () => {
    await open();
    const target = viewFor().groups[1].faction;
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${REPUTATION_MESSAGES.faction}, `) }));
    await fireEvent.press(await screen.findByRole("radio", { name: target.name }));
    expect(screen).toHaveSearchParams({ faction: String(target.id) });
    expect(await screen.findByText(countText(viewFor(REWARD_SHOW.mine, target.id)))).toBeTruthy();
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.faction, HIDDEN)).toHaveLength(1);
  });

  it("saves the professions picked, under the website's key, and counts them in", async () => {
    await open();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Your professions: Alchemy" }));
    expect(JSON.parse(getWowPlatform().storage.read(REPUTATION_PROFESSIONS_STORAGE_KEY) ?? "[]")).toEqual(["tailoring", "alchemy"]);
    const expected = buildReputationView(data, items, { classId: "warlock", faction: FACTION.alliance, professions: ["tailoring", "alchemy"] }, { show: REWARD_SHOW.mine, factionId: null }, classItemScore("warlock", items.clientBuild, equipStats));
    expect(await screen.findByText(countText(expected))).toBeTruthy();
  });

  it("shows a Horde player the Horde's rewards", async () => {
    setPlayer({ faction: FACTION.horde });
    await open();
    expect(screen.getByText(countText(viewFor(REWARD_SHOW.mine, null, FACTION.horde)))).toBeTruthy();
  });

  it("names an empty result", async () => {
    setProfessions([]);
    await renderApp(`${PAGE}?show=profession`);
    expect(await screen.findByText(REPUTATION_TEXT.empty)).toBeTruthy();
  });

  it("says nothing when the screen opens, and the new count once a change settles", async () => {
    jest.useFakeTimers();
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(REPUTATION_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${REPUTATION_MESSAGES.show}, `) }));
    await fireEvent.press(await screen.findByRole("radio", { name: new RegExp(`^${REWARD_SHOW_LABEL.all} \\(\\d+\\)$`) }));
    await act(async () => jest.advanceTimersByTimeAsync(REPUTATION_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(announce.mock.calls.map(([message]) => message)).toEqual([countText(viewFor(REWARD_SHOW.all))]);
  });
});

describe("while the data loads and when it can't", () => {
  it("draws the page as an outline under the same test ids the loaded screen uses", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(await screen.findAllByTestId(REPUTATION_TEST_IDS.faction, HIDDEN)).toHaveLength(REPUTATION_SKELETON_CARDS);
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.reward, HIDDEN)).toHaveLength(REPUTATION_SKELETON_CARDS * REPUTATION_ROWS_PER_SKELETON_CARD);
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.earn, HIDDEN)).toHaveLength(REPUTATION_SKELETON_CARDS);
    expect(screen.getAllByTestId(REPUTATION_TEST_IDS.directionsSkeleton, HIDDEN)).toHaveLength(REPUTATION_SKELETON_CARDS * REPUTATION_ROWS_PER_SKELETON_CARD);
    for (const id of [REPUTATION_TEST_IDS.filters, REPUTATION_TEST_IDS.count]) expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    expect(screen.getByLabelText(REPUTATION_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });

  it("says it couldn't load the rewards and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText(REPUTATION_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: REPUTATION_MESSAGES.retry }));
    expect(await screen.findAllByTestId(REPUTATION_TEST_IDS.faction, HIDDEN)).not.toHaveLength(0);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
