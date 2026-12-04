/** How the class and race screens behave around lists, links and long sections. */
import { loadClassChanges } from "@mygamingassistant/api-client/wow/lib/changes/loadClassChanges";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderApp } from "../test-support/renderApp";
import { scrollIntoView } from "../src/utils/scrollIntoView";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const colorOf = (text: string) => screen.getAllByText(text)[0].props.style.color as string;

describe("a race's classes in the list", () => {
  it("are named in words once one of their icons can't load", async () => {
    await renderApp("/wow-forever/races");
    const human = await screen.findByRole("button", { name: /^Human, / });
    expect(within(human).queryByText("Hunter, Mage, Paladin, Priest, Rogue, Warlock, Warrior", HIDDEN)).toBeNull();
    await fireEvent(within(human).getAllByTestId("game-icon", HIDDEN)[0], "error", { nativeEvent: { error: "offline" } });
    expect(within(human).getByText("Hunter, Mage, Paladin, Priest, Rogue, Warlock, Warrior", HIDDEN)).toBeTruthy();
    expect(within(human).queryAllByTestId("game-icon", HIDDEN)).toHaveLength(0);
  });
});

describe("the class and race lists", () => {
  it.each([
    ["/wow-forever/classes", /^Warrior, /],
    ["/wow-forever/races", /^Human, /],
  ])("mark a row of %s as one that opens", async (url, name) => {
    await renderApp(url);
    expect(within(await screen.findByRole("button", { name })).getByText("›", HIDDEN)).toBeTruthy();
  });
});

describe("a long list of changes", () => {
  it("brings its heading back into view when closed again", async () => {
    const { talents } = await loadClassChanges("mage");
    await renderApp("/wow-forever/classes/mage");
    await fireEvent.press(await screen.findByRole("button", { name: `Show all ${talents.length}` }));
    expect(scrollIntoView).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Show fewer" }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});

describe("a race's racials", () => {
  it("mutes the status of one that hasn't changed", async () => {
    await renderApp("/wow-forever/races/human");
    await screen.findByText("Perception");
    const chips = screen.getAllByTestId("chip").map((chip) => within(chip).queryByText("Same as Classic"));
    expect(chips.filter(Boolean)).toHaveLength(0);
    expect(colorOf("Same as Classic")).toBe(colorOf("Active"));
  });

  it("sets the removed ones apart: only the count in bold, their text muted", async () => {
    await renderApp("/wow-forever/races/human");
    expect(await screen.findByRole("header", { name: "Removed in Forever (2): Diplomacy, Mace Specialization" })).toHaveTextContent(
      "Removed in Forever (2):",
    );
    expect(screen.getByText("Diplomacy, Mace Specialization", HIDDEN)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Removed in Forever (2): Diplomacy, Mace Specialization" }));
    expect(colorOf("Reputation gains increased by 10%.")).toBe(colorOf("Passive"));
  });
});

describe("links back and forth between a race and a class", () => {
  it("goes back to the screen underneath instead of opening a copy of it", async () => {
    await renderApp("/wow-forever/races/human");
    await fireEvent.press(await screen.findByRole("button", { name: "Mage" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Human" }));
    expect(screen).toHavePathname("/wow-forever/races/human");
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever");
  });

  it("opens a race that isn't underneath on top", async () => {
    await renderApp("/wow-forever/races/human");
    await fireEvent.press(await screen.findByRole("button", { name: "Mage" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Gnome" }));
    expect(screen).toHavePathname("/wow-forever/races/gnome");
    await act(async () => router.back());
    expect(screen).toHavePathname("/wow-forever/classes/mage");
  });
});

describe("the filters button", () => {
  it("looks like a button: a border and a filter picture", async () => {
    await renderApp("/wow-forever/races");
    const button = await screen.findByRole("button", { name: "Filters" });
    expect(button).toHaveStyle({ borderWidth: 1 });
    expect(within(button).getByTestId("filters-icon", HIDDEN)).toBeTruthy();
  });
});
