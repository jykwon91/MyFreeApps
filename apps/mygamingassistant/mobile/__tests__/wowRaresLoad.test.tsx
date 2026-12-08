import { loadRares } from "@mygamingassistant/api-client/wow/lib/rares/loadRares";
import type { RaresData } from "@mygamingassistant/api-client/wow/types/rares/raresData";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { RARES_MESSAGES, RARES_SKELETON_CARDS, RARES_TEST_IDS } from "../src/constants/wowRares";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/rares/loadRares", () => ({ loadRares: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadRares);
const DATA: RaresData = {
  rares: [{ id: 1, name: "A Rare", classification: "rare", classic: true, seenOn: null, minLevel: 10, maxLevel: 10, spawns: [], drops: [] }],
  zones: [],
};

beforeEach(() => load.mockReset());

describe("the rares while their data loads", () => {
  it("draws the page's own pieces as an outline, under the same test ids", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp("/wow-forever/rares");
    for (const id of [RARES_TEST_IDS.zone, RARES_TEST_IDS.filterBar, RARES_TEST_IDS.macros, RARES_TEST_IDS.count]) {
      expect(await screen.findAllByTestId(id, HIDDEN)).toHaveLength(1);
    }
    expect(screen.getAllByTestId(RARES_TEST_IDS.card, HIDDEN)).toHaveLength(RARES_SKELETON_CARDS);
    expect(screen.getAllByTestId(RARES_TEST_IDS.seen, HIDDEN)).toHaveLength(RARES_SKELETON_CARDS);
    expect(screen.getByLabelText(RARES_MESSAGES.loading, HIDDEN)).toBeTruthy();
  });
});

describe("the rares when their data can't load", () => {
  it("says so with Try again, which loads it again in place and shows the rares", async () => {
    let arrive: (data: RaresData) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp("/wow-forever/rares");
    expect(await screen.findByText(RARES_MESSAGES.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive(DATA));
    expect(await screen.findByText("A Rare")).toBeTruthy();
    expect(screen.queryByText(RARES_MESSAGES.loadError)).toBeNull();
  });
});
