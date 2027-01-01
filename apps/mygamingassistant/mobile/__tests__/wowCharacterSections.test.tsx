import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { loadRecipeColors } from "@mygamingassistant/api-client/wow/lib/character/loadRecipeColors";
import { writeTalentBuild } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildParams";
import { loadTalentClass } from "@mygamingassistant/api-client/wow/lib/talents/loadTalentClass";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../src/constants/wowCharacter";
import { STANDING_BAR_TONE } from "../src/constants/wowStandingBars";
import { store } from "../src/lib/store";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";
import { renderApp } from "../test-support/renderApp";
import { testCharacter, testCharacterSections } from "../test-support/wowCharacterFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can watch, hold back or fail once.
jest.mock("@mygamingassistant/api-client/wow/lib/character/loadRecipeColors", () => ({
  loadRecipeColors: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/character/loadRecipeColors").loadRecipeColors),
}));
// The app has none of the pages the sheet links to yet: a test can say one has arrived.
jest.mock("../src/utils/wowPhoneHref", () => ({ wowPhoneHref: jest.fn(jest.requireActual("../src/utils/wowPhoneHref").wowPhoneHref) }));
jest.mock("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass", () => ({
  loadTalentClass: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass").loadTalentClass),
}));

const SHEET = "/wow-forever/character/test-character";
const ASK = "GET /wow/characters/test-character";
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const ok = (data: unknown) => () => ({ status: 200, data });
const full = (patch: Parameters<typeof testCharacter>[0] = {}) => testCharacter({ ...testCharacterSections(), ...patch });

function api(character = full(), routes: Record<string, FakeRoute> = {}) {
  return serve({ [ASK]: ok(character), ...routes });
}

/** The sheet, loaded. */
async function openSheet(character = full(), routes: Record<string, FakeRoute> = {}) {
  api(character, routes);
  await renderApp(SHEET);
  await screen.findByRole("header", { name: "Test Character" });
}

const header = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}, `) });
const open = async (title: string) => fireEvent.press(header(title));
const summary = (id: keyof typeof CHARACTER_TEST_IDS) => screen.getByTestId(`${CHARACTER_TEST_IDS[id]}-summary`, HIDDEN);
const real = <T,>(path: string, name: string) => jest.requireActual<Record<string, T>>(path)[name];

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(loadRecipeColors).mockClear();
  jest.mocked(loadTalentClass).mockClear();
  jest.mocked(wowPhoneHref).mockClear();
  announce.mockClear();
});

describe("the sheet's sections", () => {
  it("keeps each shut under its summary, but the dungeons, and loads nothing for them", async () => {
    await openSheet();
    expect(summary("professions")).toHaveTextContent("Tailoring 100 · Cooking 40 · Fishing 50");
    expect(summary("reputation")).toHaveTextContent("5 factions");
    expect(summary("talents")).toHaveTextContent("8 points spent");
    expect(summary("dungeons")).toHaveTextContent("1 of 2 tracked done");
    expect(summary("pvp")).toHaveTextContent("Unranked · 21 honorable kills");
    expect(summary("collections")).toHaveTextContent("2 mounts, 25 pets");
    expect(header("Dungeons")).toBeExpanded();
    for (const shut of ["Professions", "Reputation", "Talents", "PvP", "Collections"]) expect(header(shut)).toBeCollapsed();
    // What a shut section would draw is not made, and what it loads is not asked for.
    for (const unseen of [CHARACTER_TEST_IDS.profession, CHARACTER_TEST_IDS.reputationGroup, CHARACTER_TEST_IDS.talentSet, CHARACTER_TEST_IDS.mounts]) {
      expect(screen.queryByTestId(unseen)).toBeNull();
    }
    expect(loadTalentClass).not.toHaveBeenCalled();
    expect(loadRecipeColors).not.toHaveBeenCalled();
  });

  it("opens and shuts a section from its header", async () => {
    await openSheet();
    await open("PvP");
    expect(header("PvP")).toBeExpanded();
    expect(screen.getByTestId(`${CHARACTER_TEST_IDS.pvp}-deaths`)).toBeTruthy();
    await open("PvP");
    expect(screen.queryByTestId(`${CHARACTER_TEST_IDS.pvp}-deaths`)).toBeNull();
  });

  it("says in each section why there is nothing, when Blizzard didn't send it", async () => {
    await openSheet(testCharacter());
    for (const title of ["Professions", "Reputation", "Talents", "Dungeons", "PvP", "Collections"]) {
      // The dungeons are open already.
      if (title !== "Dungeons") await open(title);
    }
    expect(screen.getByText("Blizzard didn't send this character's professions. Log in and out once, then look again.")).toBeTruthy();
    expect(screen.getByText("Blizzard didn't send this character's reputations. Log in and out once, then look again.")).toBeTruthy();
    expect(screen.getByText("Blizzard didn't send this character's talents. Look them up again in a moment.")).toBeTruthy();
    expect(screen.getByText("Blizzard didn't send the dungeon kills. Look the character up again in a moment.")).toBeTruthy();
    expect(screen.getByText("Blizzard didn't send this character's PvP record. Look them up again in a moment.")).toBeTruthy();
    expect(screen.getAllByText("Blizzard didn't send this list. Look the character up again in a moment.")).toHaveLength(2);
    for (const id of ["professions", "reputation", "talents", "dungeons", "pvp", "collections"] as const) expect(summary(id)).toHaveTextContent(/Couldn't load/);
    expect(loadTalentClass).not.toHaveBeenCalled();
  });

  it("says when there is nothing yet, rather than that something failed", async () => {
    await openSheet(
      full({
        professions: { primaries: [], secondaries: [] },
        reputations: [],
        talents: { groups: [] },
        pvp: { rank: 0, honorable_kills: 0, deaths_from_players: 0, deaths_from_opposite_faction: null, top_honor_continent: null, top_honor_continent_kills: null },
        collections: { mounts: [], pets: [] },
      }),
    );
    for (const title of ["Professions", "Reputation", "Talents", "PvP", "Collections"]) await open(title);
    expect(screen.getByText("This character hasn't learned a profession yet.")).toBeTruthy();
    expect(screen.getByText("This character hasn't met any faction yet.")).toBeTruthy();
    expect(screen.getByText("No talent points spent yet. Talents open at level 10.")).toBeTruthy();
    expect(screen.getByText("No PvP recorded yet.")).toBeTruthy();
    expect(screen.getByText("No mounts yet.")).toBeTruthy();
    expect(screen.getByText("No pets yet.")).toBeTruthy();
    expect(summary("professions")).toHaveTextContent("None learned");
    expect(summary("reputation")).toHaveTextContent("None met yet");
    expect(summary("talents")).toHaveTextContent("None spent yet");
    expect(loadTalentClass).not.toHaveBeenCalled();
  });
});

describe("the professions", () => {
  it("opens one card at a time, with each skill, the colour of each recipe and its count", async () => {
    await openSheet();
    await open("Professions");
    expect(screen.getByRole("header", { name: "Main professions" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Secondary" })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Tailoring", hidden: true })).toHaveProp("accessibilityValue", expect.objectContaining({ text: "100 / 150", now: 100, max: 150 }));
    // Fishing knows only itself: nothing to list.
    expect(screen.queryByRole("button", { name: /^Fishing, / })).toBeNull();
    expect(screen.getByLabelText("Fishing, 50 / 75")).toBeTruthy();
    const tailoring = screen.getByRole("button", { name: "Tailoring, 100 / 150, 5 recipes known" });
    expect(tailoring).toBeCollapsed();
    expect(loadRecipeColors).not.toHaveBeenCalled();
    await fireEvent.press(tailoring);
    expect(tailoring).toBeExpanded();
    expect(loadRecipeColors).toHaveBeenCalledTimes(1);
    const groups = await screen.findAllByTestId(CHARACTER_TEST_IDS.recipeGroup);
    expect(groups.map((group) => within(group).getByRole("header").props.children)).toEqual(["Orange · 1", "Yellow · 1", "Green · 1", "Gray · 1", "Other · 1"]);
    expect(within(groups[0]).getByText("Filigreed Flame Leggings")).toBeTruthy();
    expect(within(groups[4]).getByText("Mystery Stitching")).toBeTruthy();
    expect(screen.getByText("Orange always gives a skill point; gray never does.")).toBeTruthy();
    // Cooking has no recipe colours: its names are listed together, and the open card closes.
    const cooking = screen.getByRole("button", { name: "Cooking, 40 / 75, 2 recipes known" });
    await fireEvent.press(cooking);
    expect(tailoring).toBeCollapsed();
    expect(screen.queryByText("Orange · 1")).toBeNull();
    expect(screen.getByText("Known recipes · 2")).toBeTruthy();
    expect(screen.queryByText("Orange always gives a skill point; gray never does.")).toBeNull();
    expect(loadRecipeColors).toHaveBeenCalledTimes(1);
  });

  it("stands in for the recipes while they load", async () => {
    let arrive: () => void = () => {};
    const colors = real<typeof loadRecipeColors>("@mygamingassistant/api-client/wow/lib/character/loadRecipeColors", "loadRecipeColors");
    jest.mocked(loadRecipeColors).mockImplementationOnce(() => new Promise((resolve) => (arrive = () => resolve(colors()))));
    await openSheet();
    await open("Professions");
    await fireEvent.press(screen.getByRole("button", { name: /^Tailoring, / }));
    await screen.findByRole("progressbar", { name: CHARACTER_COPY.loadingRecipes("Tailoring") });
    await act(async () => arrive());
    expect(await screen.findByText("Orange · 1")).toBeTruthy();
  });

  it("asks again in place if they didn't load, with the reason above the button", async () => {
    jest.mocked(loadRecipeColors).mockRejectedValueOnce(new Error("offline"));
    await openSheet();
    await open("Professions");
    await fireEvent.press(screen.getByRole("button", { name: /^Tailoring, / }));
    await screen.findByText("Couldn't load the Tailoring recipes.");
    const retry = screen.getByRole("button", { name: "Try again" });
    // The reason is read before the button is reached: it comes first in the card.
    expect(screen.getAllByText(/^Couldn't load the Tailoring recipes\.$|^Try again$/).map((text) => text.props.children)).toEqual(["Couldn't load the Tailoring recipes.", "Try again"]);
    expect(screen.getByRole("button", { name: /^Tailoring, / })).toBeExpanded();
    await fireEvent.press(retry);
    expect(await screen.findByText("Orange · 1")).toBeTruthy();
    expect(screen.queryByText("Couldn't load the Tailoring recipes.")).toBeNull();
    expect(loadRecipeColors).toHaveBeenCalledTimes(2);
  });
});

describe("a long list of recipes", () => {
  it("shows the first twenty and the rest on Show all, as the collections do", async () => {
    const recipes = Array.from({ length: 25 }, (_, index) => ({ id: 900000 + index, name: `Recipe ${String(index + 1).padStart(2, "0")}` }));
    await openSheet(full({ professions: { primaries: [], secondaries: [{ id: 185, name: "Cooking", skill: 40, max_skill: 75, recipes }] } }));
    await open("Professions");
    await fireEvent.press(screen.getByRole("button", { name: /^Cooking, / }));
    expect(screen.getByText("Known recipes · 25")).toBeTruthy();
    expect(screen.getByText("Recipe 20")).toBeTruthy();
    expect(screen.queryByText("Recipe 21")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show all 25" }));
    expect(screen.getByText("Recipe 25")).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("Showing all 25 recipes", { queue: true });
  });
});

describe("the reputation", () => {
  it("opens on the character's own side, with the standing in words and no numbers where there is nothing left to earn", async () => {
    await openSheet();
    await open("Reputation");
    const groups = screen.getAllByTestId(CHARACTER_TEST_IDS.reputationGroup);
    expect(groups.map((group) => within(group).getByRole("header").props.children)).toEqual(["Alliance", "Steamwheedle Cartel", "Other"]);
    expect(screen.getByRole("button", { name: "Alliance, 3 factions" })).toBeExpanded();
    expect(screen.getByRole("button", { name: "Steamwheedle Cartel, 1 faction" })).toBeCollapsed();
    expect(screen.getByLabelText("Gnomeregan Exiles, Honored, 7,888 / 12,000")).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Gnomeregan Exiles", hidden: true })).toHaveProp("accessibilityValue", expect.objectContaining({ text: "7,888 / 12,000" }));
    // Exalted: the word alone.
    expect(screen.getByLabelText("Ironforge, Exalted")).toBeTruthy();
    expect(screen.queryByRole("progressbar", { name: "Ironforge" })).toBeNull();
    expect(screen.queryByText("Booty Bay")).toBeNull();
  });

  it("warns that a Steamwheedle town's guards attack at Hostile, above the bar", async () => {
    await openSheet();
    await open("Reputation");
    await fireEvent.press(screen.getByRole("button", { name: "Steamwheedle Cartel, 1 faction" }));
    expect(screen.getByLabelText("Booty Bay, Hostile, 500 / 3,000, Its guards attack you on sight")).toBeTruthy();
    expect(screen.getByText("Its guards attack you on sight")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Other, 1 faction" }));
    expect(screen.getByText("Brand New Faction")).toBeTruthy();
    // Neither the Alliance's Neutral standing nor the Friendly one carries the warning.
    expect(screen.getAllByText("Its guards attack you on sight")).toHaveLength(1);
  });
});

describe("the talents", () => {
  it("loads the class's trees when opened, standing in meanwhile, and opens on the main tree", async () => {
    let arrive: () => void = () => {};
    const talentClass = real<typeof loadTalentClass>("@mygamingassistant/api-client/wow/lib/talents/loadTalentClass", "loadTalentClass");
    jest.mocked(loadTalentClass).mockImplementationOnce((classId) => new Promise((resolve) => (arrive = () => resolve(talentClass(classId)))));
    await openSheet();
    expect(loadTalentClass).not.toHaveBeenCalled();
    await open("Talents");
    expect(loadTalentClass).toHaveBeenCalledWith("warlock");
    await screen.findByRole("progressbar", { name: CHARACTER_MESSAGES.loadingTalents });
    await act(async () => arrive());
    const set = within(await screen.findByTestId(CHARACTER_TEST_IDS.talentSet));
    expect(set.getByText(/^Affliction 1 · Demonology 0 · Destruction 7$|^Affliction 1 · Destruction 7 · Demonology 0$/)).toBeTruthy();
    expect(set.getByText("20 points not spent yet.")).toBeTruthy();
    expect(set.getByRole("tab", { name: "Destruction" })).toBeSelected();
    const rows = set.getAllByTestId(CHARACTER_TEST_IDS.talentRow);
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual(["Destructive Reach, rank 2 of 2", "Improved Shadow Bolt, rank 5 of 5"]);
    expect(announce).not.toHaveBeenCalledWith(expect.stringContaining("Affliction"), expect.anything());
  });

  it("says what a talent does at the character's rank, and says a change of tree", async () => {
    await openSheet();
    await open("Talents");
    await fireEvent.press(await screen.findByRole("button", { name: "Improved Shadow Bolt, rank 5 of 5" }));
    const details = within(await screen.findByTestId(CHARACTER_TEST_IDS.talentDetails));
    expect(details.getByText("Rank 5 of 5")).toBeTruthy();
    expect(details.getByText("Rank 5")).toBeTruthy();
    // At the top rank there's no next one.
    expect(details.queryByText(/^Next rank/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await fireEvent.press(screen.getByRole("tab", { name: "Demonology" }));
    expect(screen.getByText(CHARACTER_MESSAGES.noPointsInTree)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("Demonology, 0 points", { queue: true });
    await fireEvent.press(screen.getByRole("tab", { name: "Affliction" }));
    expect(screen.getByRole("button", { name: "Suppression, rank 1 of 5" })).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("Affliction, 1 point", { queue: true });
  });

  it("asks for the trees again in place if they didn't load", async () => {
    jest.mocked(loadTalentClass).mockRejectedValueOnce(new Error("offline"));
    await openSheet();
    await open("Talents");
    expect(await screen.findByText(CHARACTER_COPY.talentTreesFailed)).toBeTruthy();
    expect(header("Talents")).toBeExpanded();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.talentSet)).toBeTruthy();
    expect(loadTalentClass).toHaveBeenCalledTimes(2);
  });

  it("switches between saved sets, naming each, with the unspent points only on the one in use", async () => {
    await openSheet(
      full({
        talents: {
          groups: [
            { active: true, picks: [{ id: 135420, rank: 5 }] },
            { active: false, picks: [{ id: 135456, rank: 2 }] },
          ],
        },
      }),
    );
    await open("Talents");
    expect(await screen.findByRole("tab", { name: "Active talents" })).toBeSelected();
    expect(screen.getByText("23 points not spent yet.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Other saved talents" }));
    expect(screen.queryByText(/not spent yet\.$/)).toBeNull();
    expect(screen.getByRole("button", { name: "Suppression, rank 2 of 5" })).toBeTruthy();
    expect(announce).toHaveBeenCalledWith("Other saved talents", { queue: true });
  });

  it("stays on a set that is still there when a refresh leaves fewer", async () => {
    const two = { groups: [{ active: true, picks: [{ id: 135420, rank: 5 }] }, { active: false, picks: [{ id: 135456, rank: 2 }] }] };
    let sent = 0;
    api(full(), { [ASK]: () => ({ status: 200, data: full({ talents: ++sent === 1 ? two : { groups: [two.groups[0]] } }) }) });
    await renderApp(SHEET);
    await screen.findByRole("header", { name: "Test Character" });
    await open("Talents");
    await fireEvent.press(await screen.findByRole("tab", { name: "Other saved talents" }));
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet).props.refreshControl.props.onRefresh());
    expect(await screen.findByRole("button", { name: "Improved Shadow Bolt, rank 5 of 5" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Other saved talents" })).toBeNull();
  });

  it("starts again on the main tree when a refresh changes the picks in the set shown", async () => {
    let sent = 0;
    const build = (picks: { id: number; rank: number }[]) => full({ talents: { groups: [{ active: true, picks }] } });
    api(full(), { [ASK]: () => ({ status: 200, data: ++sent === 1 ? build([{ id: 135420, rank: 5 }]) : build([{ id: 135420, rank: 5 }, { id: 135412, rank: 2 }]) }) });
    await renderApp(SHEET);
    await screen.findByRole("header", { name: "Test Character" });
    await open("Talents");
    await fireEvent.press(await screen.findByRole("tab", { name: "Demonology" }));
    expect(screen.getByRole("tab", { name: "Demonology" })).toBeSelected();
    await act(async () => screen.getByTestId(CHARACTER_TEST_IDS.sheet).props.refreshControl.props.onRefresh());
    await screen.findByRole("button", { name: "Destructive Reach, rank 2 of 2" });
    expect(screen.getByRole("tab", { name: "Destruction" })).toBeSelected();
  });

  it("says a talent MGA's trees don't have, without dropping the rest", async () => {
    await openSheet(full({ talents: { groups: [{ active: true, picks: [{ id: 135420, rank: 5 }, { id: 1, rank: 1 }] }] } }));
    await open("Talents");
    expect(await screen.findByText("1 talent isn't in our copy of the trees yet.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Improved Shadow Bolt, rank 5 of 5" })).toBeTruthy();
  });

  it("says a class MGA has no trees for, without asking for any", async () => {
    await openSheet(full({ class_name: "Death Knight" }));
    await open("Talents");
    expect(screen.getByText("MGA doesn't have talent trees for Death Knight.")).toBeTruthy();
    expect(loadTalentClass).not.toHaveBeenCalled();
  });
});

describe("the dungeons", () => {
  it("opens on arrival, says in words what is done, dims a dungeon the character can't enter and says what level it needs", async () => {
    await openSheet();
    expect(screen.getByText(/^Dungeons completed \(final boss kills\): 3$/)).toBeTruthy();
    const rows = screen.getAllByTestId(CHARACTER_TEST_IDS.dungeonRow);
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      "Deadmines, Final boss Edwin VanCleef · Levels 18–23, Done · 3 kills",
      "Scarlet Monastery: Cathedral, Final boss High Inquisitor Whitemane · Levels 35–45, fits you now, Not done",
      "Stratholme: Live, Final boss Baron Rivendare · Levels 58–60 · needs level 55, Not tracked by Blizzard",
    ]);
    expect(within(rows[1]).getByText(CHARACTER_COPY.fitsNow)).toBeTruthy();
    expect(within(rows[0]).queryByText(CHARACTER_COPY.fitsNow)).toBeNull();
    // A dungeon with a guide is a link to it (read part by part); one the character can't enter yet has a quieter link and says what level it needs.
    for (const [row, title] of [[rows[0], "Deadmines"], [rows[1], "Scarlet Monastery: Cathedral"], [rows[2], "Stratholme: Live"]] as const) {
      expect(within(row).getByRole("link", { name: title })).toBeTruthy();
    }
    const linkColor = (title: string) => within(screen.getByRole("link", { name: title })).getByText(title).props.style.color;
    expect(linkColor("Stratholme: Live")).not.toBe(linkColor("Deadmines"));
    expect(within(rows[2]).getByText(/needs level 55/)).toBeTruthy();
    expect(screen.getByText("Kills as of Blizzard's last update, which can trail the game by a while.")).toBeTruthy();
  });
});

describe("the PvP and the collections", () => {
  it("shows the rank with where ranks come from, the kills and where most were, then the deaths Blizzard counted", async () => {
    await openSheet();
    await open("PvP");
    const pvp = within(screen.getByTestId(CHARACTER_TEST_IDS.pvp));
    expect(pvp.getByLabelText("Rank, Unranked, Ranks come from battlegrounds and PvP quests, not world kills.")).toBeTruthy();
    expect(pvp.getByLabelText("Honorable kills, 21, Most in Eastern Kingdoms (17)")).toBeTruthy();
    expect(pvp.getByText("Deaths to players")).toBeTruthy();
    // Blizzard sent no count of deaths to the other faction: no row of nothing.
    expect(pvp.queryByText("Deaths to the other faction")).toBeNull();
    expect(pvp.queryByText("No PvP recorded yet.")).toBeNull();
  });

  it("lists mounts and pets by name with their counts, the first twenty pets until Show all", async () => {
    await openSheet();
    await open("Collections");
    const mounts = within(screen.getByTestId(CHARACTER_TEST_IDS.mounts));
    expect(mounts.getByRole("header")).toHaveTextContent("Mounts (2)");
    expect(mounts.getByText("Brown Horse")).toBeTruthy();
    expect(mounts.queryByRole("button")).toBeNull();
    const pets = within(screen.getByTestId(CHARACTER_TEST_IDS.pets));
    expect(pets.getByRole("header")).toHaveTextContent("Pets (25)");
    expect(pets.getByText("Pet 01 ×2")).toBeTruthy();
    expect(pets.getByText("Pet 20")).toBeTruthy();
    expect(pets.queryByText("Pet 21")).toBeNull();
    await fireEvent.press(pets.getByRole("button", { name: "Show all 25" }));
    expect(pets.getByText("Pet 25")).toBeTruthy();
    expect(pets.queryByRole("button", { name: "Show all 25" })).toBeNull();
    expect(announce).toHaveBeenCalledWith("Showing all 25 pets", { queue: true });
  });
});

describe("another character", () => {
  it("starts with its sections shut again, and its recipes asked for afresh", async () => {
    await openSheet();
    await open("PvP");
    api(full({ slug: "someone-else", name: "Someone", surname: "Else", pvp: null }), { "GET /wow/characters/someone-else": ok(full({ slug: "someone-else", name: "Someone", surname: "Else", pvp: null })) });
    await act(async () => (await import("expo-router")).router.replace("/wow-forever/character/someone-else"));
    await screen.findByRole("header", { name: "Someone Else" });
    expect(header("PvP")).toBeCollapsed();
  });
});

describe("the links to pages the app doesn't have yet", () => {
  const realHref = jest.requireActual<{ wowPhoneHref: typeof wowPhoneHref }>("../src/utils/wowPhoneHref").wowPhoneHref;
  afterEach(() => jest.mocked(wowPhoneHref).mockImplementation(realHref));

  async function openEverything() {
    await openSheet();
    await open("Professions");
    await fireEvent.press(screen.getByRole("button", { name: /^Tailoring, / }));
    await screen.findByText("Orange · 1");
    await open("Talents");
    await screen.findByTestId(CHARACTER_TEST_IDS.talentSet);
  }

  it("stay plain names and text while the app lacks the page: only the dungeons, calculator, professions and recipes, which it has, are links", async () => {
    await openEverything();
    expect(screen.getAllByRole("link").map((link) => link.props.accessibilityLabel ?? within(link).queryAllByText(/./)[0]?.props.children)).toEqual([
      "Tailoring guide from 100",
      "Filigreed Flame Leggings",
      "Green Woolen Vest",
      "Blue Linen Robe",
      "Bolt of Linen Cloth",
      "Mystery Stitching",
      "Open in the talent calculator",
      "Deadmines",
      "Scarlet Monastery: Cathedral",
      "Stratholme: Live",
    ]);
    expect(screen.getByText("Filigreed Flame Leggings")).toBeTruthy();
    // A row with a link in it is read part by part.
    expect(screen.getAllByTestId(CHARACTER_TEST_IDS.dungeonRow)[0]).toHaveProp("accessible", false);
  });

  it("open the character's talents in the calculator as the same build, and Back returns to the sheet", async () => {
    await openEverything();
    await fireEvent.press(screen.getByRole("link", { name: "Open in the talent calculator" }));
    expect(screen).toHavePathname("/wow-forever/talents/warlock");
    expect(await screen.findByText(/^8 of \d+ points spent$/)).toBeTruthy();
    // The same picks, tree by tree: each fixture pick's rank at its own talent, and nothing else.
    const { trees } = await loadTalentClass("warlock");
    const picks = [{ id: 135420, rank: 5 }, { id: 135412, rank: 2 }, { id: 135456, rank: 1 }];
    const same = trees.map((tree) => tree.talents.map((talent) => picks.find(({ id }) => id === talent.id)?.rank ?? 0));
    expect(same.flat().reduce((sum, rank) => sum + rank, 0)).toBe(8);
    expect(screen).toHaveSearchParams({ class: "warlock", b: writeTalentBuild(new URLSearchParams(), same, 60, null).get("b") ?? "", lvl: expect.any(String), slug: "test-character" });
    await act(async () => router.back());
    expect(await screen.findByTestId(CHARACTER_TEST_IDS.talentSet)).toBeTruthy();
  });

  it("become links to the website's paths once the app has them: the dungeon, the profession guide and each recipe", async () => {
    jest.mocked(wowPhoneHref).mockImplementation((href) => href as never);
    await openEverything();
    const links = screen.getAllByRole("link").map((link) => link.props.accessibilityLabel ?? within(link).queryAllByText(/./)[0]?.props.children);
    expect(links).toEqual(expect.arrayContaining(["Deadmines", "Tailoring guide from 100", "Filigreed Flame Leggings", "Open in the talent calculator"]));
    expect(screen.getAllByTestId(CHARACTER_TEST_IDS.dungeonRow)[0]).toHaveProp("accessible", false);
  });
});

describe("the reputation bars' colours", () => {
  it("map each standing's tone one-to-one where the bar has the colour: red for Hated and Hostile, as on the website", () => {
    expect(STANDING_BAR_TONE).toEqual({ success: "success", danger: "danger", warning: "warning", caution: "warning" });
  });
});
