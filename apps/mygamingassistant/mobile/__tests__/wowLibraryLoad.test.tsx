import { loadLibrary } from "@mygamingassistant/api-client/wow/lib/library/loadLibrary";
import { LIBRARY_SKELETON_ROWS } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import type { LibraryData } from "@mygamingassistant/api-client/wow/types/library/libraryData";
import { act, screen } from "@testing-library/react-native";
import { fireEvent } from "@testing-library/react-native";
import { LIBRARY_MESSAGES, LIBRARY_SKELETON_CARDS, LIBRARY_TEST_IDS } from "../src/constants/wowLibrary";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/library/loadLibrary", () => ({ loadLibrary: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadLibrary);
const DATA: LibraryData = {
  books: [{ id: 1, name: "A Book", description: "A fine addition to any library's collection.", itemLevel: 10, quality: "common" }],
  cards: [],
  quests: [],
};

beforeEach(() => load.mockReset());

describe("the library while its data loads", () => {
  it("draws the page's own pieces as an outline, under the same test ids", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/library");
    for (const id of [LIBRARY_TEST_IDS.rewards, LIBRARY_TEST_IDS.cards, LIBRARY_TEST_IDS.search, LIBRARY_TEST_IDS.levels, LIBRARY_TEST_IDS.hideFound, LIBRARY_TEST_IDS.count]) {
      expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(LIBRARY_TEST_IDS.card, HIDDEN)).toHaveLength(LIBRARY_SKELETON_CARDS);
    expect(screen.getAllByTestId(LIBRARY_TEST_IDS.book, HIDDEN)).toHaveLength(LIBRARY_SKELETON_ROWS);
    expect(screen.getAllByTestId(LIBRARY_TEST_IDS.found, HIDDEN)).toHaveLength(LIBRARY_SKELETON_ROWS);
    expect(screen.getByLabelText(LIBRARY_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });
});

describe("the library when its data can't load", () => {
  it("says so with Try again, which loads it again in place and shows the books", async () => {
    let arrive: (data: LibraryData) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/library");
    expect(await screen.findByText(LIBRARY_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive(DATA));
    expect(await screen.findByText("A Book")).toBeTruthy();
    expect(screen.queryByText(LIBRARY_MESSAGES.loadError)).toBeNull();
  });
});
