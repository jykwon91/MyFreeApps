import { RACES_NOTE_PARAGRAPHS } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { filterRaces, shownRacialCount } from "@mygamingassistant/api-client/wow/lib/races/filterRaces";
import { DEFAULT_RACE_FILTERS } from "@mygamingassistant/api-client/wow/lib/races/raceFilterParams";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/races/loadRaces", () => ({
  loadRaces: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/races/loadRaces").loadRaces),
}));

const load = jest.mocked(loadRaces);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

/** "3 races · 16 racials", from the data the app carries. */
async function countFor(patch: Partial<RaceFilters>): Promise<string> {
  const { races } = await loadRaces();
  const shown = filterRaces(races, { ...DEFAULT_RACE_FILTERS, ...patch });
  return `${shown.length} races · ${shownRacialCount(shown)} racials`;
}

beforeEach(() => announce.mockClear());

describe("the races list", () => {
  it("lists every race under its faction, each read with its classes and racials", async () => {
    await renderApp("/wow-forever/races");
    expect(await screen.findByText(await countFor({}))).toBeTruthy();
    expect(screen.getByRole("header", { name: "Alliance" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Horde" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Human, Classes: Hunter, Mage, Paladin, Priest, Rogue, Warlock, Warrior, 6 racials · 2 changed · 1 new · 2 removed" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /^High Order Skyborne, New race in Forever, Classes: / })).toBeTruthy();
    expect(announce).not.toHaveBeenCalled();
  });

  it("filters in the address without adding to Back, and reads out the new count", async () => {
    await renderApp("/wow-forever/races");
    await fireEvent.press(await screen.findByRole("checkbox", { name: /^Faction: Horde · / }));
    const horde = await countFor({ faction: "horde" });
    expect(screen.getByText(horde)).toBeTruthy();
    expect(screen).toHaveSearchParams({ faction: "horde" });
    expect(screen.queryByRole("header", { name: "Alliance" })).toBeNull();
    expect(announce).toHaveBeenCalledWith(horde, { queue: true });

    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Can be a: Warlock" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: /^Racial status: Only changed · / }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ faction: "horde", class: "warlock", changed: "1" });
    expect(screen.getByText(await countFor({ faction: "horde", classId: "warlock", changedOnly: true }))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();

    await act(async () => router.back());
    expect(screen.queryByTestId("wow-races")).toBeNull();
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("tells the changed status apart from Only changed", async () => {
    await renderApp("/wow-forever/races");
    await fireEvent.press(await screen.findByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: /^Racial status: Changed in Forever · / }));
    expect(screen).toHaveSearchParams({ status: "changed" });
    expect(screen.getByRole("checkbox", { name: /^Racial status: Changed in Forever · /, checked: true })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /^Racial status: Only changed · /, checked: false })).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: /^Racial status: Only changed · / }));
    expect(screen).toHaveSearchParams({ status: "changed", changed: "1" });
  });

  it("opens filtered from a link, names the matching racials, and each filter comes off", async () => {
    await renderApp("/wow-forever/races?faction=horde&class=warlock&status=new");
    expect(await screen.findByText(await countFor({ faction: "horde", classId: "warlock", status: "new" }))).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Orc, .*, New: Shatter Curse$/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: New in Forever" }));
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Warlock" }));
    expect(screen).toHaveSearchParams({ faction: "horde" });
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("offers a reset when nothing matches", async () => {
    await renderApp("/wow-forever/races?faction=alliance&class=shaman&status=unchanged");
    expect(await screen.findByText("No racials match these filters.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText(await countFor({}))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("opens a race over the list", async () => {
    await renderApp("/wow-forever/races");
    await fireEvent.press(await screen.findByRole("button", { name: /^Orc, / }));
    expect(await screen.findByTestId("wow-race")).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/races/orc");
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/races");
  });

  it("says where it all comes from", async () => {
    await renderApp("/wow-forever/races");
    await fireEvent.press(await screen.findByRole("button", { name: "Where this comes from" }));
    expect(await screen.findByText(/read from the Forever game files \(Game files\)/)).toBeTruthy();
    expect(screen.getByText(RACES_NOTE_PARAGRAPHS[2][0] as string)).toBeTruthy();
  });

  it("stands in with a skeleton, says when it can't load, and tries again", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp("/wow-forever/races");
    expect(await screen.findByText("Couldn't load the races.")).toBeTruthy();
    load.mockReturnValueOnce(new Promise(() => undefined));
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Trying again…", busy: true })).toBeTruthy();
  });

  it("shows a skeleton while it loads", async () => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp("/wow-forever/races");
    expect(screen.getByRole("progressbar", { name: "Loading races" })).toBeTruthy();
  });
});

describe("a race", () => {
  it("shows where it starts, and opens that zone on the World Map", async () => {
    await renderApp("/wow-forever/races/human");
    expect(await screen.findByText("Elwynn Forest")).toBeTruthy();
    expect(screen.getByText("Alliance")).toBeTruthy();
    expect(screen.queryByText("New race in Forever")).toBeNull();
    await fireEvent.press(screen.getByRole("link", { name: "Show on the World Map" }));
    expect(screen).toHavePathname("/wow-forever/map");
    // Elwynn Forest.
    // The link's own params; the map adds its view to them.
    expect(screen).toHaveSearchParams(expect.objectContaining({ m: "1429" }));
  });

  it("marks a new race and an unconfirmed start", async () => {
    await renderApp("/wow-forever/races/high-order-skyborne");
    expect(await screen.findByText("Zephras Isle")).toBeTruthy();
    expect(screen.getByText("New race in Forever")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unconfirmed: what this means" })).toBeTruthy();
  });

  it("puts Classic's text beside a changed racial's, with its old name", async () => {
    await renderApp("/wow-forever/races/human");
    expect(await screen.findByText("Was: Sword Specialization")).toBeTruthy();
    expect(screen.getAllByText("Classic Era")).toHaveLength(2);
    expect(screen.getAllByText("Forever")).toHaveLength(2);
    expect(screen.getAllByText("Changed in Forever")).toHaveLength(2);
    expect(screen.getByText("Same as Classic")).toBeTruthy();
    expect(screen.getAllByText("Active")).toHaveLength(2);
  });

  it("keeps the removed racials closed until asked, whatever the list was filtered to", async () => {
    await renderApp("/wow-forever/races/human?status=new");
    const removed = await screen.findByRole("button", { name: "Removed in Forever (2): Diplomacy, Mace Specialization" });
    expect(screen.getByRole("header", { name: "Perception" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Diplomacy" })).toBeNull();
    await fireEvent.press(removed);
    expect(screen.getByRole("header", { name: "Diplomacy" })).toBeTruthy();
  });

  it("gives a line per class, and explains a missing number", async () => {
    await renderApp("/wow-forever/races/gnome");
    expect((await screen.findAllByText(/^Mage: /)).length).toBeGreaterThan(0);
    await act(async () => router.replace("/wow-forever/races/dwarf"));
    expect(await screen.findByText(/is a number the game files don't include/)).toBeTruthy();
  });

  it("opens one of its classes", async () => {
    await renderApp("/wow-forever/races/orc");
    await fireEvent.press(await screen.findByRole("button", { name: "Mage · New in Forever" }));
    expect(await screen.findByTestId("wow-class")).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/classes/mage");
  });

  it("says the game has no such race, and offers the list in its place", async () => {
    await renderApp("/wow-forever/races/murloc");
    expect(await screen.findByText("That race isn't in the game files.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "See all races" }));
    expect(await screen.findByTestId("wow-races")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});
