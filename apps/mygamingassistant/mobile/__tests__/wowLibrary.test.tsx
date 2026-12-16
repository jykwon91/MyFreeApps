import { LIBRARY_CHECKLIST_STORAGE_KEY, LIBRARY_EMPTY } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import { bookCountText, LIBRARY_LIST_COPY, LIBRARY_NOTE } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { loadLibrary } from "@mygamingassistant/api-client/wow/lib/library/loadLibrary";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { LibraryData } from "@mygamingassistant/api-client/wow/types/library/libraryData";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { LIBRARY_COUNT_ANNOUNCE_DELAY_MS, LIBRARY_MESSAGES, LIBRARY_TEST_ID, LIBRARY_TEST_IDS } from "../src/constants/wowLibrary";
import { TICK_ANNOUNCE_DELAY_MS } from "../src/constants/wowChecklists";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = "/wow-forever/library";
const HIDDEN = { includeHiddenElements: true };
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let data: LibraryData;

const found = () => JSON.parse(getWowPlatform().storage.read(LIBRARY_CHECKLIST_STORAGE_KEY) ?? "[]") as string[];
const cards = () => screen.getAllByTestId(LIBRARY_TEST_IDS.book);
const count = (shown: number, ticked: number) => LIBRARY_LIST_COPY.count(shown, ticked, 40);
const foundBox = (name: string) => screen.getByRole("checkbox", { name: LIBRARY_MESSAGES.foundLabel(name) });
const said = () => announce.mock.calls.map(([message]) => message);

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByLabelText(LIBRARY_MESSAGES.searchLabel, HIDDEN);
}

beforeAll(async () => {
  data = await loadLibrary();
});

beforeEach(() => {
  getWowPlatform().storage.remove(LIBRARY_CHECKLIST_STORAGE_KEY);
  announce.mockClear();
});

describe("opening the library", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Library books, Every library book, and the ones you've found\./ }));
    expect(await screen.findByTestId(LIBRARY_TEST_ID, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({});
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the count with nothing found, the About row, and no subtitle or per-book 'Not known yet'", async () => {
    await open();
    expect(screen.getByText(count(40, 0))).toBeTruthy();
    expect(screen.getByRole("button", { name: LIBRARY_NOTE.summary })).toBeTruthy();
    expect(screen.queryByText(/Not known yet/)).toBeNull();
    expect(screen.queryByText(/^Where:/)).toBeNull();
    expect(screen.queryByText(/The books hidden around the world/)).toBeNull();
  });

  it("says once that who takes the books and how many a reward needs aren't known", async () => {
    await open();
    expect(screen.getAllByText(LIBRARY_MESSAGES.turnInUnknown)).toHaveLength(1);
  });

  it("lists the library cards with their source tag", async () => {
    await open();
    expect(screen.getAllByTestId(LIBRARY_TEST_IDS.card)).toHaveLength(data.cards.length);
    expect(screen.getByText("Stormwind Library Card")).toBeTruthy();
  });
});

describe("the reward quests", () => {
  it("show the title as a link to the quest's page, level, Seen tag and what they give", async () => {
    await open();
    // Lowest level first: Friend of the Library, then the quests seen since.
    const quest = within(screen.getAllByTestId(LIBRARY_TEST_IDS.quest)[0]);
    expect(quest.getByText("Friend of the Library")).toBeTruthy();
    expect(quest.getByRole("link", { name: "Friend of the Library" })).toBeTruthy();
    expect(quest.getByText("Level 20")).toBeTruthy();
    expect(quest.getByText(/Choose one:/)).toBeTruthy();
    expect(quest.getAllByRole("button", { name: /^Seen in game/ })).toHaveLength(1);
  });
});

describe("ticking a book found", () => {
  it("saves the id under the website's key, shows the count, and still has it for the next launch", async () => {
    await open();
    await fireEvent.press(foundBox(data.books[0].name));
    expect(found()).toEqual([String(data.books[0].id)]);
    expect(screen.getByText(count(40, 1))).toBeTruthy();
    expect(foundBox(data.books[0].name).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(readStored(LIBRARY_CHECKLIST_STORAGE_KEY, (raw) => raw as unknown, null)).toEqual([String(data.books[0].id)]);
  });

  it("is read out once the taps stop, with the running count", async () => {
    await open();
    await fireEvent.press(foundBox(data.books[0].name));
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(LIBRARY_MESSAGES.ticked(data.books[0].name, 1, 40), { queue: true });
    await fireEvent.press(foundBox(data.books[0].name));
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(LIBRARY_MESSAGES.unticked(data.books[0].name, 0, 40), { queue: true });
  });

  it("reads the same words again when the same tick comes round a second time", async () => {
    await open();
    const name = data.books[0].name;
    for (let round = 0; round < 2; round += 1) {
      await fireEvent.press(foundBox(name));
      await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS + 5));
      await fireEvent.press(foundBox(name));
      await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS + 5));
    }
    expect(said().filter((message) => message === LIBRARY_MESSAGES.ticked(name, 1, 40))).toHaveLength(2);
  });

  it("says nothing when the screen opens with books already found", async () => {
    writeStored(LIBRARY_CHECKLIST_STORAGE_KEY, [String(data.books[0].id)]);
    await open();
    await act(async () => jest.advanceTimersByTimeAsync(TICK_ANNOUNCE_DELAY_MS + LIBRARY_COUNT_ANNOUNCE_DELAY_MS));
    expect(said()).toEqual([]);
  });

  it("never counts, shows or drops an id the data doesn't have", async () => {
    writeStored(LIBRARY_CHECKLIST_STORAGE_KEY, ["999999999", String(data.books[1].id)]);
    await open();
    expect(screen.getByText(count(40, 1))).toBeTruthy();
    await fireEvent.press(foundBox(data.books[0].name));
    expect(found().sort()).toEqual(["999999999", String(data.books[0].id), String(data.books[1].id)].sort());
  });
});

describe("Clear found", () => {
  it("is offered only with something found, clears, and says how many with an Undo that puts back just those", async () => {
    await open();
    expect(screen.queryByRole("button", { name: LIBRARY_LIST_COPY.clear })).toBeNull();
    await fireEvent.press(foundBox(data.books[0].name));
    await fireEvent.press(foundBox(data.books[1].name));
    await fireEvent.press(screen.getByRole("button", { name: LIBRARY_LIST_COPY.clear }));
    expect(found()).toEqual([]);
    expect(screen.getByText(LIBRARY_LIST_COPY.cleared(2))).toBeTruthy();
    // A tick made after the clear survives the Undo.
    await fireEvent.press(foundBox(data.books[2].name));
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(found().sort()).toEqual([data.books[0], data.books[1], data.books[2]].map((book) => String(book.id)).sort());
  });

  it("keeps ids the data doesn't have out of the count but removes them, and Undo puts them back", async () => {
    writeStored(LIBRARY_CHECKLIST_STORAGE_KEY, ["999999999", String(data.books[0].id)]);
    await open();
    await fireEvent.press(screen.getByRole("button", { name: LIBRARY_LIST_COPY.clear }));
    expect(screen.getByText(LIBRARY_LIST_COPY.cleared(1))).toBeTruthy();
    expect(found()).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(found().sort()).toEqual(["999999999", String(data.books[0].id)].sort());
  });
});

describe("Hide found", () => {
  it("makes a book ticked while it's on leave the list with a toast that says where it went, and Undo brings it back", async () => {
    await open(`${PAGE}?hide=1`);
    const book = data.books[0];
    await fireEvent.press(foundBox(book.name));
    expect(screen.getByText(LIBRARY_MESSAGES.hiddenWhenFound(book.name))).toBeTruthy();
    expect(cards()).toHaveLength(39);
    // The toast says it; the book count isn't read on top of it.
    await act(async () => jest.advanceTimersByTimeAsync(LIBRARY_COUNT_ANNOUNCE_DELAY_MS + TICK_ANNOUNCE_DELAY_MS));
    expect(said().filter((message) => /books$/.test(message))).toEqual([]);
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(found()).toEqual([]);
    expect(cards()).toHaveLength(40);
  });

  it("is a switch that writes onto the route without adding to Back", async () => {
    await open();
    await fireEvent.press(screen.getByRole("switch", { name: LIBRARY_MESSAGES.hideFound }));
    expect(screen).toHaveSearchParams({ hide: "1" });
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("says every matching book is found, with a button that shows them", async () => {
    writeStored(LIBRARY_CHECKLIST_STORAGE_KEY, data.books.map((book) => String(book.id)));
    await open(`${PAGE}?hide=1`);
    expect(await screen.findByText(LIBRARY_EMPTY.allFound)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: LIBRARY_MESSAGES.showFound }));
    expect(await screen.findAllByTestId(LIBRARY_TEST_IDS.found)).toHaveLength(40);
    expect(screen).toHaveSearchParams({});
  });
});

describe("the item level chips and search", () => {
  it("count each level, filter through the route, and keep Back as it was", async () => {
    await open();
    expect(screen.getByRole("radio", { name: "Every level", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("radio", { name: "Item level 50, 8" }));
    expect(screen).toHaveSearchParams({ ilvl: "50" });
    expect(await screen.findByText(count(8, 0))).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("starts from a link's search, keeps typing off the route and reads the count once typing stops", async () => {
    await open(`${PAGE}?q=gnome`);
    expect(await screen.findByDisplayValue("gnome")).toBeTruthy();
    expect(screen.getByText(count(1, 0))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(LIBRARY_MESSAGES.searchLabel), "zzzz");
    await act(async () => jest.advanceTimersByTimeAsync(LIBRARY_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(bookCountText(0), { queue: true });
    expect(screen).toHaveSearchParams({ q: "gnome" });
  });

  it("reads the count again for a second change that leaves the same count", async () => {
    await open();
    const search = screen.getByLabelText(LIBRARY_MESSAGES.searchLabel);
    await fireEvent.changeText(search, "zzzz");
    await act(async () => jest.advanceTimersByTimeAsync(LIBRARY_COUNT_ANNOUNCE_DELAY_MS + 5));
    await fireEvent.changeText(search, "yyyy");
    await act(async () => jest.advanceTimersByTimeAsync(LIBRARY_COUNT_ANNOUNCE_DELAY_MS + 5));
    expect(said().filter((message) => message === bookCountText(0))).toHaveLength(2);
  });

  it("names the empty list and clears the search", async () => {
    await open(`${PAGE}?ilvl=50&q=zzzz`);
    expect(await screen.findByText(LIBRARY_EMPTY.filtered)).toBeTruthy();
    await fireEvent.press(screen.getByText("Clear search and filters"));
    expect(await screen.findByText(count(40, 0))).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });
});

describe("a book's card", () => {
  it("shows its name, item level with the Game files tag, description in quotes, and a Found check named for the book", async () => {
    await open();
    const card = within(cards()[0]);
    expect(card.getByText(data.books[0].name)).toBeTruthy();
    expect(card.getByText("Item level 10")).toBeTruthy();
    expect(card.getByText(`“${data.books[0].description}”`)).toBeTruthy();
    expect(card.getByRole("checkbox", { name: `Found: ${data.books[0].name}` })).toBeTruthy();
  });
});
