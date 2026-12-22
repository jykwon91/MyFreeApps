import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { loadClassChanges } from "@mygamingassistant/api-client/wow/lib/changes/loadClassChanges";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import type { ClassChanges } from "@mygamingassistant/api-client/wow/types/changes/classChanges";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { CLASS_CHANGES_PREVIEW } from "../src/constants/wowClasses";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loaders, which a test can make fail or answer for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/changes/loadClassChanges", () => ({
  loadClassChanges: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/changes/loadClassChanges").loadClassChanges),
}));
jest.mock("@mygamingassistant/api-client/wow/lib/races/loadRaces", () => ({
  loadRaces: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/races/loadRaces").loadRaces),
}));

const changes = jest.mocked(loadClassChanges);
const races = jest.mocked(loadRaces);
const realChanges = jest.requireActual<{ loadClassChanges: typeof loadClassChanges }>(
  "@mygamingassistant/api-client/wow/lib/changes/loadClassChanges",
).loadClassChanges;

const line = (entry: ClassChanges["talents"][number]) => (entry.summary ? `${entry.name} — ${entry.summary}` : entry.name);

describe("the classes list", () => {
  it("lists the nine classes with their roles, and opens one over the list", async () => {
    await renderApp("/wow-forever/classes");
    const list = await screen.findByTestId("class-list");
    expect(within(list).getAllByRole("button")).toHaveLength(WOW_CLASSES.length);
    expect(screen.queryByText(/Pick a class to see/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Warrior, Tank · DPS" }));
    expect(await screen.findByTestId("wow-class")).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/classes/warrior");
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/classes");
  });
});

describe("a class", () => {
  it("shows its roles, resource and proficiencies with their sources", async () => {
    await renderApp("/wow-forever/classes/warrior");
    expect(await screen.findByText("Tank · DPS")).toBeTruthy();
    // The header already says the class; its picture would only say it again.
    expect(screen.queryByRole("image", { name: "Warrior" })).toBeNull();
    expect(screen.getByText("Rage")).toBeTruthy();
    expect(screen.getByText("Cloth, Leather, Mail, Plate (trains at level 40)")).toBeTruthy();
    expect(screen.getByText("Shield")).toBeTruthy();
    expect(screen.getByText("Dual wield (trains at level 20)")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Classic data: what this means" }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole("button", { name: "Game files: what this means" }).length).toBeGreaterThanOrEqual(2);
  });

  it("offers each race that can be it, marking new pairings, and opens one", async () => {
    await renderApp("/wow-forever/classes/mage");
    expect(await screen.findByRole("button", { name: "Orc · New in Forever" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tauren" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Human" }));
    expect(await screen.findByTestId("wow-race")).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/races/human");
  });

  it.each(WOW_CLASSES.map((wowClass) => [wowClass.name, wowClass.id]))("links the %s page to its spellbook, and Back returns", async (name, id) => {
    await renderApp(`/wow-forever/classes/${id}`);
    await fireEvent.press(await screen.findByRole("button", { name: `${name} spellbook, All spells and ranks` }));
    expect(screen).toHavePathname(`/wow-forever/spellbook/${id}`);
    expect(await screen.findByText(/^\d+ of \d+ spells$/)).toBeTruthy();
    await act(async () => router.back());
    expect(screen).toHavePathname(`/wow-forever/classes/${id}`);
    expect(screen.getByTestId("wow-class")).toBeTruthy();
  });

  it.each(WOW_CLASSES.map((wowClass) => [wowClass.name, wowClass.id]))("links the %s page to its macros, and Back returns", async (_name, id) => {
    await renderApp(`/wow-forever/classes/${id}`);
    await fireEvent.press(await screen.findByRole("button", { name: /^Macros, / }));
    expect(screen).toHavePathname("/wow-forever/macros");
    expect(screen).toHaveSearchParams({ class: id });
    await act(async () => router.back());
    expect(screen).toHavePathname(`/wow-forever/classes/${id}`);
  });

  it("lists five changed talents and spells until asked for all", async () => {
    const { talents, spells } = await realChanges("mage");
    await renderApp("/wow-forever/classes/mage");
    expect(await screen.findByText(`${talents.length} changed talents`)).toBeTruthy();
    expect(screen.getByText(`${spells.length} changed class spells`)).toBeTruthy();
    expect(screen.getByText(line(talents[4]))).toBeTruthy();
    expect(screen.queryByText(line(talents[5]))).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: `Show all ${talents.length}`, expanded: false }));
    expect(screen.getByRole("button", { name: "Show fewer", expanded: true })).toBeTruthy();
    expect(screen.getByText(line(talents[talents.length - 1]))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.queryByText(line(talents[5]))).toBeNull();
  });

  it("links to the pages the app has, and no other", async () => {
    await renderApp("/wow-forever/classes/mage");
    await screen.findByText(/changed talents$/);
    // Of the class's tools, the spellbook, the talents, the macros, the downrank calculator, the two changes lists and the World Map are in the app.
    expect(screen.getByRole("button", { name: /^Spell changes vs Classic/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Talent changes vs Classic/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Mage spellbook/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Mage talents/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Downrank calculator/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Find class trainers/ })).toBeTruthy();
    // The two "See all in Changes" links, now that the app has that page, and the talents' names, which open the calculator.
    const links = screen.getAllByRole("link").map((link) => within(link).getByText(/./).props.children);
    expect(links.filter((text) => text === "See all in Changes →")).toHaveLength(2);
    expect(links).toHaveLength(2 + CLASS_CHANGES_PREVIEW);
  });

  it("says when nothing changed", async () => {
    changes.mockResolvedValueOnce({ talents: [], spells: [] });
    await renderApp("/wow-forever/classes/rogue");
    expect(await screen.findByText("No changed talents found.")).toBeTruthy();
    expect(screen.getByText("No changed class spells found.")).toBeTruthy();
  });

  it("says when the changes or the races won't load, and tries each again by itself", async () => {
    changes.mockRejectedValueOnce(new Error("no file"));
    races.mockRejectedValueOnce(new Error("no file"));
    await renderApp("/wow-forever/classes/priest");
    expect(await screen.findByText("Couldn't load what changed for Priest.")).toBeTruthy();
    expect(screen.getByText("Couldn't load the races.")).toBeTruthy();
    expect(screen.getByText("Cloth")).toBeTruthy();
    await fireEvent.press(screen.getAllByRole("button", { name: "Try again" })[1]);
    expect(await screen.findByText(/changed talents$/)).toBeTruthy();
    expect(screen.getByText("Couldn't load the races.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Human" })).toBeTruthy();
  });

  it("stands in with skeletons, and keeps the button busy while it tries again", async () => {
    changes.mockRejectedValueOnce(new Error("no file"));
    races.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp("/wow-forever/classes/druid");
    expect(screen.getByRole("progressbar", { name: "Loading playable races" })).toBeTruthy();
    changes.mockReturnValueOnce(new Promise(() => undefined));
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Trying again…", busy: true })).toBeTruthy();
  });

  it("says there's no such class, and a pick takes the dead link's place", async () => {
    await renderApp("/wow-forever/classes/bard");
    expect(await screen.findByText('There\'s no class called "bard".')).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Mage, / }));
    expect(screen).toHavePathname("/wow-forever/classes/mage");
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});
