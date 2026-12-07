/**
 * writs.json records no turn-in spot today, so the turn-in line and the location filter are checked against a fixture that has them:
 * quest 94004 (Ogre) is recorded on both factions' sides, 94212 (Wisdom) on one, 94300 (Frost) on none.
 */
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen, within } from "@testing-library/react-native";
import { WRITS_MESSAGES, WRITS_TEST_IDS } from "../src/constants/wowWrits";
import { PRICE_TEST_IDS } from "../src/constants/wowPrices";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";
import { WRIT_PRICES, WRITS_WITH_ZONES } from "../test-support/wowWritFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/data/professions/writs/writsData", () => ({
  WRITS_FILE: jest.requireActual("../test-support/wowWritFixtures").WRITS_WITH_ZONES,
}));

const PAGE = "/wow-forever/writs";
const count = (shown: number) => professionCountText(shown, WRITS_WITH_ZONES.writs.length);
let restore = () => undefined as void;

async function open(path = PAGE) {
  restore = swapArchive(memoryArchive());
  serve({ "GET /wow/prices": () => ({ status: 200, data: WRIT_PRICES }), "GET /wow/prices/refresh": () => ({ status: 200, data: refreshState() }) });
  await renderApp(path);
  await screen.findByTestId(PRICE_TEST_IDS.credit);
}

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
});
afterEach(() => restore());

describe("a writ with a recorded turn-in spot", () => {
  it("shows the spot of the house's faction, with where a player saw it, only on the writs that have one", async () => {
    await open(`${PAGE}?house=alliance`);
    expect(screen.getAllByTestId(WRITS_TEST_IDS.turnIn)).toHaveLength(2);
    expect(screen.getByText("Stormwind City")).toBeTruthy();
    expect(screen.getByText("Ironforge")).toBeTruthy();
    expect(screen.queryByText("Orgrimmar")).toBeNull();
    expect(screen.getByText(/62\.1, 71\.4/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Seen/ })).toHaveLength(2);
    expect(screen.queryByText(WRITS_MESSAGES.notKnown)).toBeNull();
  });

  it("shows the horde's spot on the horde house", async () => {
    await open(`${PAGE}?house=horde`);
    expect(screen.getByText("Orgrimmar")).toBeTruthy();
    expect(screen.queryByText("Stormwind City")).toBeNull();
  });

  it("uses no faction on the neutral house: the first spot recorded", async () => {
    await open(`${PAGE}?house=neutral`);
    expect(screen.getByText("Orgrimmar")).toBeTruthy();
    expect(screen.queryByText("Stormwind City")).toBeNull();
  });
});

describe("the location filter", () => {
  it("is in the sheet with each zone and its count, and 'Not known yet' for the rest", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    expect(await screen.findByText(WRITS_MESSAGES.locationLegend)).toBeTruthy();
    for (const label of ["Ironforge (1)", "Stormwind City (1)", "Not known yet (1)"]) {
      expect(screen.getByRole("checkbox", { name: `${WRITS_MESSAGES.locationLegend}: ${label}` })).toBeTruthy();
    }
  });

  it("applies as picked, counts on the button and shows as a chip", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: `${WRITS_MESSAGES.locationLegend}: Ironforge (1)` }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen).toHaveSearchParams({ loc: "Ironforge" });
    expect(await screen.findByText(count(1))).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove filter: Ironforge" })).toBeTruthy();
    const line = within(screen.getByTestId(WRITS_TEST_IDS.turnIn));
    expect(line.getByText("Ironforge")).toBeTruthy();
    expect(line.getByText(/49\.0, 17\.5/)).toBeTruthy();
  });

  it("filters to the writs with no recorded spot through ?loc=unknown", async () => {
    await open(`${PAGE}?loc=unknown`);
    expect(await screen.findByText(count(1))).toBeTruthy();
    expect(screen.queryByTestId(WRITS_TEST_IDS.turnIn)).toBeNull();
    expect(screen.getByRole("button", { name: "Remove filter: Not known yet" })).toBeTruthy();
  });
});
