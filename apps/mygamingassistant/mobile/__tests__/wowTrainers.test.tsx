import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { TRAINER_SUBJECT_GROUPS } from "@mygamingassistant/api-client/wow/data/trainers/trainerSubjects";
import { MY_PROFESSION_COPY, RANK_ERRAND_COPY, RANK_RECIPES_COPY, TRAINER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { SERVICE_KIND } from "@mygamingassistant/api-client/wow/data/worldMap/serviceKinds";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { loadSpellbookClass } from "@mygamingassistant/api-client/wow/lib/spellbook/loadSpellbookClass";
import { demonUnlocks, levelUnlocks } from "@mygamingassistant/api-client/wow/lib/trainers/levelUnlocks";
import { loadTrainerServices } from "@mygamingassistant/api-client/wow/lib/trainers/loadTrainerServices";
import { professionRankSteps } from "@mygamingassistant/api-client/wow/lib/trainers/professionRankSteps";
import { serviceTrainers } from "@mygamingassistant/api-client/wow/lib/trainers/serviceTrainers";
import type { TrainerServices } from "@mygamingassistant/api-client/wow/types/trainers/trainerServices";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { RANK_TRAINERS_SHOWN } from "../src/constants/wowRank";
import { RECIPES_TEST_ID } from "../src/constants/wowRecipes";
import { PROFESSIONS_TEST_ID } from "../src/constants/wowProfessions";
import { TRAINER_TEST_IDS, TRAINERS_MESSAGES, TRAINER_PANEL_SKELETON_ROWS, TRAINERS_SKELETON, TRAINERS_TEST_ID } from "../src/constants/wowTrainers";
import { MAP_TEST_IDS } from "../src/constants/wowMap";
import TrainerRecipesSkeleton from "../src/features/wow/trainers/TrainerRecipesSkeleton";
import LevelLadder from "../src/features/wow/trainers/LevelLadder";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testCharacter, testCharacterSections } from "../test-support/wowCharacterFixtures";
import { serveEmptyPrices } from "../test-support/serveQuietRoutes";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/trainers/loadTrainerServices", () => ({
  loadTrainerServices: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/trainers/loadTrainerServices").loadTrainerServices),
}));

const HIDDEN = { includeHiddenElements: true };
const LIST = "/wow-forever/trainers";
const loadServices = jest.mocked(loadTrainerServices);
let services: TrainerServices;

const savePlayer = (patch: Record<string, unknown> = {}) =>
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: null, characterSlug: null, zoneId: null, position: null, ...patch });
const savedFaction = () => readStored(PLAYER_SETTINGS_STORAGE_KEY, (raw) => raw as { faction: string }, { faction: "" }).faction;

/** The class page once the unlocks and the trainers are on it (the loading outline has the same test ids but not these words). */
async function openSubject(subject: string) {
  await renderApp(`${LIST}/${subject}`);
  await screen.findByText(TRAINERS_MESSAGES.whereHeading);
}

beforeAll(async () => {
  services = await jest.requireActual<typeof import("@mygamingassistant/api-client/wow/lib/trainers/loadTrainerServices")>("@mygamingassistant/api-client/wow/lib/trainers/loadTrainerServices").loadTrainerServices();
});

beforeEach(() => {
  serveEmptyPrices();
  loadServices.mockClear();
  getWowPlatform().storage.remove(PLAYER_OVERRIDES_STORAGE_KEY);
  savePlayer();
  store.dispatch(baseApi.util.resetApiState());
});

describe("the trainers list", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Trainers, Spells and ranks by level, and where to train them\./ }));
    expect(await screen.findByTestId(TRAINERS_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("lists every class and profession under its group, as the website's picker does, with no word of its own to read in the data", async () => {
    await renderApp(LIST);
    for (const group of TRAINER_SUBJECT_GROUPS) {
      expect(await screen.findByRole("header", { name: group.label })).toBeTruthy();
      for (const subject of group.subjects) expect(screen.getByRole("button", { name: subject.label })).toBeTruthy();
    }
    expect(TRAINER_SUBJECT_GROUPS.flatMap((group) => group.subjects)).toHaveLength(21);
  });

  it("opens a class from its row, and Back returns to the list", async () => {
    await renderApp(LIST);
    await fireEvent.press(await screen.findByRole("button", { name: "Mage" }));
    expect(screen).toHavePathname(`${LIST}/mage`);
    expect(await screen.findByText(TRAINERS_MESSAGES.whereHeading)).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHavePathname(LIST);
  });

  it("says there is no such class or profession for a link to one, with the real ones to pick from", async () => {
    await renderApp(`${LIST}/paladin-of-doom`);
    expect(await screen.findByText(TRAINERS_MESSAGES.unknownSubject("paladin-of-doom"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Tailoring" }));
    expect(screen).toHavePathname(`${LIST}/tailoring`);
    await act(async () => router.back());
    // The dead link was replaced, so Back goes past it, to the WoW menu.
    expect(screen.queryByTestId(TRAINER_TEST_IDS.notFound)).toBeNull();
  });
});

describe("a class's page", () => {
  it("lists what it learns at every level, lowest first, from the same ladder as the website, with the build the levels come from", async () => {
    const ladder = levelUnlocks(await loadSpellbookClass("mage"));
    await openSubject("mage");
    const cards = screen.getAllByTestId(TRAINER_TEST_IDS.level);
    expect(cards).toHaveLength(ladder.length);
    expect(within(cards[0]).getByText(TRAINERS_MESSAGES.levelLabel(ladder[0].level))).toBeTruthy();
    expect(within(cards[0]).getByText(ladder[0].unlocks[0].name)).toBeTruthy();
    expect(screen.getByText(new RegExp(`^Learn levels are from the Forever game files \\(\\d+\\.\\d+\\.\\d+\\.\\d+\\)`))).toBeTruthy();
    expect(screen.queryByText(new RegExp(TRAINERS_MESSAGES.hidePassed))).toBeNull();
  });

  it("folds away the levels below yours behind a link, marks the next one, and shows the rest on a tap", async () => {
    const ladder = levelUnlocks(await loadSpellbookClass("mage"));
    savePlayer({ level: 20 });
    await openSubject("mage");
    const passed = ladder.filter((entry) => entry.level < 20);
    const ahead = ladder.filter((entry) => entry.level >= 20);
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.level)).toHaveLength(ahead.length);
    expect(within(screen.getAllByTestId(TRAINER_TEST_IDS.level)[0]).getByText(TRAINERS_MESSAGES.next)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: TRAINERS_MESSAGES.showPassed(passed[0].level, passed[passed.length - 1].level) }));
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.level)).toHaveLength(ladder.length);
    await fireEvent.press(screen.getByRole("button", { name: TRAINERS_MESSAGES.hidePassed }));
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.level)).toHaveLength(ahead.length);
  });

  it("says everything is unlocked once your level is past the last one that unlocks something", async () => {
    const ladder = levelUnlocks(await loadSpellbookClass("mage")).slice(0, 2);
    await render(<LevelLadder ladder={ladder} level={ladder[1].level + 1} />);
    expect(screen.getByText(TRAINERS_MESSAGES.nothingLeft)).toBeTruthy();
    expect(screen.queryAllByTestId(TRAINER_TEST_IDS.level)).toHaveLength(0);
  });

  it("lists your faction's class trainers: the first few, then all on a tap, each with its area and coordinates", async () => {
    const trainers = serviceTrainers(services, SERVICE_KIND.classTrainer, "mage", FACTION.alliance);
    await openSubject("mage");
    const rows = screen.getAllByTestId(TRAINER_TEST_IDS.npc);
    expect(rows).toHaveLength(RANK_TRAINERS_SHOWN);
    const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    expect(rows[0]).toHaveTextContent(new RegExp(`^${escape(trainers[0].name)} · ${escape(trainers[0].where)} · \\d+\\.\\d, \\d+\\.\\d$`));
    await fireEvent.press(screen.getByRole("button", { name: `Show all ${trainers.length} trainers` }));
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.npc)).toHaveLength(trainers.length);
  });

  it("switches to the Horde's trainers on its radio, and keeps the choice", async () => {
    const horde = serviceTrainers(services, SERVICE_KIND.classTrainer, "mage", FACTION.horde);
    await openSubject("mage");
    await fireEvent.press(within(screen.getByTestId(TRAINER_TEST_IDS.controls)).getByRole("radio", { name: PLAYER_FACTION_OPTIONS.find((option) => option.id === FACTION.horde)?.label ?? "" }));
    expect(savedFaction()).toBe(FACTION.horde);
    expect(within(screen.getAllByTestId(TRAINER_TEST_IDS.npc)[0]).getByText(horde[0].name)).toBeTruthy();
  });

  it("saves the level when the field is left and folds the levels behind it", async () => {
    const ladder = levelUnlocks(await loadSpellbookClass("mage"));
    await openSubject("mage");
    const field = screen.getByLabelText(/^Level \(optional\)/);
    await fireEvent(field, "focus");
    await fireEvent.changeText(field, "30");
    await fireEvent(field, "blur");
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.level)).toHaveLength(ladder.filter((entry) => entry.level >= 30).length);
  });

  it("gives a Warlock its demons' levels and Demon trainers", async () => {
    const demons = demonUnlocks((await loadSpellbookClass("warlock")).demons);
    await openSubject("warlock");
    expect(screen.getByText(TRAINERS_MESSAGES.demonsHeading)).toBeTruthy();
    expect(screen.getByText(TRAINERS_MESSAGES.trainersFor("Demon"))).toBeTruthy();
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.level).length).toBeGreaterThanOrEqual(demons.length);
    expect(screen.getAllByText("Grimoire").length).toBeGreaterThan(0);
  });

  it("gives a Hunter its Pet trainers after its class trainers", async () => {
    await openSubject("hunter");
    expect(screen.getByText(TRAINERS_MESSAGES.trainersFor("Hunter"))).toBeTruthy();
    expect(screen.getByText(TRAINERS_MESSAGES.trainersFor("Pet"))).toBeTruthy();
  });

  it("shows no Pet or Demon trainers for a Mage", async () => {
    await openSubject("mage");
    expect(screen.queryByText(TRAINERS_MESSAGES.demonsHeading)).toBeNull();
    expect(screen.queryByText(TRAINERS_MESSAGES.trainersFor("Pet"))).toBeNull();
  });

  it("opens the spell details from its link, and not the website", async () => {
    await openSubject("mage");
    await fireEvent.press(screen.getByRole("link", { name: TRAINERS_MESSAGES.spellDetails }));
    expect(screen).toHavePathname("/wow-forever/spellbook/mage");
  });

  it("shows each trainer on the World Map, with no Wowhead link, no directions and no link to the website", async () => {
    await openSubject("mage");
    expect(screen.queryByText(/wowhead|directions/i)).toBeNull();
    const links = screen.getAllByRole("link", { name: /^Show on map: .+/ });
    expect(links.length).toBeGreaterThan(0);
    const name = String(links[0].props.accessibilityLabel).replace(/^Show on map: /, "");
    const trainer = [FACTION.alliance, FACTION.horde].flatMap((faction) => serviceTrainers(services, SERVICE_KIND.classTrainer, "mage", faction)).find((npc) => npc.name === name);
    await fireEvent.press(links[0]);
    expect(screen).toHavePathname("/wow-forever/map");
    // The link's own params; the map adds its view to them.
    expect(screen).toHaveSearchParams(expect.objectContaining({ npc: String(trainer?.npcId) }));
    expect(await screen.findByTestId(MAP_TEST_IDS.screen, { includeHiddenElements: true })).toBeTruthy();
  });
});

describe("a profession's page", () => {
  const FIRST_RANKS = ["Apprentice", "Journeyman", "Expert", "Artisan"];

  it("lists each rank with its skill, level and cap, as the website does, then every trainer", async () => {
    await openSubject("tailoring");
    const cards = screen.getAllByTestId(TRAINER_TEST_IDS.rank);
    expect(cards.map((card) => within(card).getAllByRole("header")[0].props.children)).toEqual(FIRST_RANKS);
    expect(within(cards[1]).getByText("Skill 50 · level 10 · cap 150")).toBeTruthy();
    expect(screen.getByText(TRAINERS_MESSAGES.trainersFor("Tailoring"))).toBeTruthy();
  });

  it("lists who teaches a rank to your faction, then the same for the Horde after its radio", async () => {
    const rankSteps = professionRankSteps("tailoring");
    const journeyman = rankSteps[1].craftingRank?.trainers;
    if (journeyman?.kind !== "list") throw new Error("Journeyman Tailoring is not a trainer list");
    await openSubject("tailoring");
    const card = within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[1]);
    expect(card.getByText(journeyman.trainers.A[0].name)).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(TRAINER_TEST_IDS.controls)).getByRole("radio", { name: "Horde" }));
    expect(within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[1]).getByText(journeyman.trainers.H[0].name)).toBeTruthy();
    expect(within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[1]).queryByText(journeyman.trainers.A[0].name)).toBeNull();
  });

  it("lists every trainer of the profession for your faction, capitals first", async () => {
    const trainers = serviceTrainers(services, SERVICE_KIND.professionTrainer, "tailoring", FACTION.alliance);
    await openSubject("tailoring");
    const where = within(screen.getByTestId(TRAINER_TEST_IDS.where));
    expect(where.getAllByTestId(TRAINER_TEST_IDS.npc)).toHaveLength(RANK_TRAINERS_SHOWN);
    expect(where.getByText(trainers[0].name)).toBeTruthy();
    await fireEvent.press(where.getByRole("button", { name: `Show all ${trainers.length} trainers` }));
    expect(where.getAllByTestId(TRAINER_TEST_IDS.npc)).toHaveLength(trainers.length);
  });

  it("gives Cooking's milestones as the website's route does, with the NPC who sells the book", async () => {
    const steps = professionRankSteps("cooking");
    await openSubject("cooking");
    const cards = screen.getAllByTestId(TRAINER_TEST_IDS.rank);
    expect(cards).toHaveLength(steps.length);
    const detail = steps[2].milestone?.detail;
    expect(within(cards[2]).getByText(typeof detail === "string" ? detail : detail?.A ?? "")).toBeTruthy();
  });

  it("says any trainer will do for Apprentice, whatever the profession", async () => {
    await openSubject("herbalism");
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.rank).length).toBeGreaterThan(1);
    expect(within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[0]).getByText(TRAINERS_MESSAGES.anyTrainer)).toBeTruthy();
  });

  it("links to the Professions guide in the app, with no Wowhead link and no directions", async () => {
    await openSubject("tailoring");
    expect(screen.queryByText(/wowhead|directions/i)).toBeNull();
    await fireEvent.press(screen.getByText(TRAINERS_MESSAGES.guideLink("Tailoring")));
    expect(await screen.findByTestId(PROFESSIONS_TEST_ID, HIDDEN)).toBeTruthy();
  });

  it("lists each trainer once per list, so no row's key repeats", () => {
    const subjects = TRAINER_SUBJECT_GROUPS.flatMap((group) => group.subjects);
    for (const subject of subjects) {
      for (const faction of [FACTION.alliance, FACTION.horde]) {
        const kind = subject.kind === "class" ? SERVICE_KIND.classTrainer : SERVICE_KIND.professionTrainer;
        const ids = serviceTrainers(services, kind, subject.id, faction).map((npc) => npc.npcId);
        expect({ subject: subject.id, faction, repeated: ids.filter((id, index) => ids.indexOf(id) !== index) }).toEqual({ subject: subject.id, faction, repeated: [] });
      }
    }
  });

  it("names the book a rank is bought from, its seller and the trip there, for a faction's First Aid", async () => {
    const book = professionRankSteps("firstaid").map((step) => step.craftingRank?.trainers).find((t) => t?.kind === "book");
    if (book?.kind !== "book") throw new Error("First Aid has no book rank");
    await openSubject("firstaid");
    expect(screen.getByText(book.book)).toBeTruthy();
    expect(screen.getByText(`${RANK_ERRAND_COPY.buyFrom(book.price)} ${book.vendors.A.name} (${book.vendors.A.where}).`, { exact: false })).toBeTruthy();
    expect(screen.getByText(book.trip.A)).toBeTruthy();
  });
});

describe("while the data loads and when it fails", () => {
  it("draws the class page's outline under the test ids the loaded page uses", async () => {
    loadServices.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${LIST}/mage`);
    expect(await screen.findAllByTestId(TRAINER_TEST_IDS.level, HIDDEN)).toHaveLength(TRAINERS_SKELETON.cards);
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.npc, HIDDEN)).toHaveLength(TRAINERS_SKELETON.npcs);
    for (const id of [TRAINER_TEST_IDS.unlocks, TRAINER_TEST_IDS.where]) expect(screen.getAllByTestId(id, HIDDEN)).toHaveLength(1);
    expect(screen.getByLabelText(TRAINERS_MESSAGES.loading, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(TRAINER_TEST_IDS.controls)).toBeTruthy();
  });

  it("draws the profession page's outline with rank cards", async () => {
    loadServices.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${LIST}/tailoring`);
    expect(await screen.findAllByTestId(TRAINER_TEST_IDS.rank, HIDDEN)).toHaveLength(TRAINERS_SKELETON.cards);
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.ranks, HIDDEN)).toHaveLength(1);
  });

  it("says it couldn't load the trainers and tries again in place", async () => {
    loadServices.mockRejectedValueOnce(new Error("no file"));
    await renderApp(`${LIST}/mage`);
    await fireEvent.press(await screen.findByRole("button", { name: TRAINERS_MESSAGES.retry }));
    expect(await screen.findByText(TRAINERS_MESSAGES.whereHeading)).toBeTruthy();
    expect(loadServices).toHaveBeenCalledTimes(2);
  });
});

describe("a crafting profession's recipes", () => {
  it("opens what a rank teaches from its toggle, each recipe with its skill and price, and closes it on a second tap", async () => {
    await openSubject("tailoring");
    const card = within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[1]);
    const toggle = await card.findByRole("button", { name: new RegExp(`^What Journeyman teaches · \\d+ recipes`) });
    expect(card.queryAllByTestId(TRAINER_TEST_IDS.recipe)).toHaveLength(0);
    await fireEvent.press(toggle);
    expect(card.getAllByTestId(TRAINER_TEST_IDS.recipe).length).toBeGreaterThan(0);
    expect(card.getAllByText(/^Skill \d+$/).length).toBeGreaterThan(0);
    await fireEvent.press(toggle);
    expect(card.queryAllByTestId(TRAINER_TEST_IDS.recipe)).toHaveLength(0);
  });

  it("opens a recipe on the Recipes screen from its name, and Back returns to the trainers", async () => {
    await openSubject("tailoring");
    const card = within(screen.getAllByTestId(TRAINER_TEST_IDS.rank)[0]);
    await fireEvent.press(await card.findByRole("button", { name: /^What Apprentice teaches · \d+ recipes/ }));
    await fireEvent.press(card.getAllByRole("link")[0]);
    expect(await screen.findByTestId(RECIPES_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByText(TRAINERS_MESSAGES.whereHeading)).toBeTruthy();
  });

  it("has no recipe list on a gathering profession", async () => {
    await openSubject("herbalism");
    expect(screen.queryByTestId(TRAINER_TEST_IDS.rankRecipes)).toBeNull();
    expect(screen.queryByTestId(TRAINER_TEST_IDS.mine)).toBeNull();
  });

  it("opens one trainer's recipes from their name, names the trainer, and closes them on the close button", async () => {
    await openSubject("tailoring");
    const trainer = within(screen.getByTestId(TRAINER_TEST_IDS.where)).getAllByTestId(TRAINER_TEST_IDS.npc)[0];
    expect(screen.getByText(RANK_RECIPES_COPY.trainerHint)).toBeTruthy();
    await fireEvent.press(trainer);
    const panel = await screen.findByTestId(TRAINER_TEST_IDS.panel);
    expect(await within(panel).findAllByTestId(TRAINER_TEST_IDS.recipe)).not.toHaveLength(0);
    expect(within(panel).getByLabelText(new RegExp(TRAINER_PANEL_COPY.yourSkill))).toBeTruthy();
    await fireEvent.press(within(panel).getByRole("button", { name: /^Close .+'s recipes$/ }));
    expect(screen.queryByTestId(TRAINER_TEST_IDS.panel)).toBeNull();
  });

  it("closes a trainer's recipes on Back, and a second Back leaves the page", async () => {
    await renderApp(LIST);
    await fireEvent.press(await screen.findByRole("button", { name: "Tailoring" }));
    await screen.findByText(TRAINERS_MESSAGES.whereHeading);
    await fireEvent.press(within(screen.getByTestId(TRAINER_TEST_IDS.where)).getAllByTestId(TRAINER_TEST_IDS.npc)[0]);
    expect(await screen.findByTestId(TRAINER_TEST_IDS.panel)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId(TRAINER_TEST_IDS.panel)).toBeNull();
    expect(screen).toHavePathname(`${LIST}/tailoring`);
    await act(async () => router.back());
    expect(screen).toHavePathname(LIST);
  });

  it("ends with no trainer open after Back or the close button, however many trainers were opened in a row", async () => {
    await openSubject("tailoring");
    const trainers = () => within(screen.getByTestId(TRAINER_TEST_IDS.where)).getAllByTestId(TRAINER_TEST_IDS.npc);
    await fireEvent.press(trainers()[0]);
    const first = within(await screen.findByTestId(TRAINER_TEST_IDS.panel)).getByRole("button", { name: /^Close .+'s recipes$/ }).props.accessibilityLabel;
    await fireEvent.press(trainers()[1]);
    await screen.findByTestId(TRAINER_TEST_IDS.panel);
    expect(within(screen.getByTestId(TRAINER_TEST_IDS.panel)).getByRole("button", { name: /^Close .+'s recipes$/ }).props.accessibilityLabel).not.toBe(first);
    await fireEvent.press(within(screen.getByTestId(TRAINER_TEST_IDS.panel)).getByRole("button", { name: /^Close .+'s recipes$/ }));
    expect(screen.queryByTestId(TRAINER_TEST_IDS.panel)).toBeNull();
    await fireEvent.press(trainers()[0]);
    await fireEvent.press(trainers()[1]);
    await act(async () => router.back());
    expect(screen.queryByTestId(TRAINER_TEST_IDS.panel)).toBeNull();
  });

  it("closes a trainer opened from a link in place on the close button, with no history entry to go back to", async () => {
    const list = professionRankSteps("tailoring").flatMap((step) => (step.craftingRank?.trainers.kind === "list" ? [step.craftingRank.trainers.trainers.A[0]] : []));
    await renderApp(`${LIST}/tailoring?trainer=${list[0].npcId}`);
    const panel = await screen.findByTestId(TRAINER_TEST_IDS.panel);
    await fireEvent.press(within(panel).getByRole("button", { name: /^Close .+'s recipes$/ }));
    expect(screen.queryByTestId(TRAINER_TEST_IDS.panel)).toBeNull();
    expect(screen).toHavePathname(`${LIST}/tailoring`);
    expect(screen).toHaveSearchParams({ subject: "tailoring" });
  });

  it("draws the trainer's recipe list as an outline of the loaded rows", async () => {
    await render(<TrainerRecipesSkeleton />);
    expect(screen.getAllByTestId(TRAINER_TEST_IDS.panelRecipe, HIDDEN)).toHaveLength(TRAINER_PANEL_SKELETON_ROWS);
    expect(screen.getByLabelText(TRAINER_PANEL_COPY.loading, HIDDEN)).toBeTruthy();
  });

  it("marks the recipes your character knows, can learn and needs more skill for, from its own skill", async () => {
    savePlayer({ characterSlug: "test-character" });
    serve({ "GET /wow/characters/test-character": () => ({ status: 200, data: testCharacter(testCharacterSections()) }) });
    await openSubject("tailoring");
    expect(await screen.findByText(/^Marked for .+: Tailoring 100\/150$/)).toBeTruthy();
    for (const rank of ["Apprentice", "Journeyman", "Expert"]) {
      const toggle = await screen.findByRole("button", { name: new RegExp(`^What ${rank} teaches · \\d+ recipes`) });
      await fireEvent.press(toggle);
    }
    expect(screen.getAllByText(MY_PROFESSION_COPY.canLearn).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Needs skill \d+$/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(MY_PROFESSION_COPY.known).length).toBeGreaterThan(0);
  });

  it("says no character is picked, with a way to pick one, when you have none", async () => {
    await openSubject("tailoring");
    expect(await screen.findByText(MY_PROFESSION_COPY.none)).toBeTruthy();
    expect(screen.getByTestId(TRAINER_TEST_IDS.mine)).toBeTruthy();
  });

  it("makes no trainer name selectable on Cooking", async () => {
    await openSubject("cooking");
    expect(screen.queryByText(RANK_RECIPES_COPY.trainerHint)).toBeNull();
  });
});
