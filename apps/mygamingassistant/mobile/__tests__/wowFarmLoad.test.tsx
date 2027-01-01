import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { loadFarmData } from "@mygamingassistant/api-client/wow/lib/farm/loadFarmData";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { FarmData } from "@mygamingassistant/api-client/wow/types/farm/farmData";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { FARM_MESSAGES, FARM_SKELETON, FARM_TEST_IDS } from "../src/constants/wowFarm";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/lib/farm/loadFarmData", () => ({ loadFarmData: jest.fn() }));

const HIDDEN = { includeHiddenElements: true };
const PAGE = "/wow-forever/recipes/farm?r=tailoring%3A18458";
const load = jest.mocked(loadFarmData);

beforeAll(() => configureWowPlatform(phoneWowPlatform));
beforeEach(() => load.mockReset());

describe("the farm page while it loads", () => {
  it("draws the recipe, the faction and level card, the materials strip and the cards as an outline, announced once", async () => {
    load.mockReturnValue(new Promise(() => undefined));
    await renderApp(PAGE);
    expect(await screen.findByTestId(FARM_TEST_IDS.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(FARM_TEST_IDS.skeletonChip, HIDDEN)).toHaveLength(FARM_SKELETON.chips);
    expect(screen.getAllByTestId(FARM_TEST_IDS.skeletonMaterial, HIDDEN)).toHaveLength(FARM_SKELETON.sections);
    // Each material card's rows end in the Directions link.
    expect(screen.getAllByTestId(FARM_TEST_IDS.skeletonDirections, HIDDEN)).toHaveLength(FARM_SKELETON.sections * FARM_SKELETON.rows);
    expect(screen.getAllByLabelText(FARM_MESSAGES.loading, HIDDEN)).toHaveLength(1);
    expect(screen.queryByTestId(FARM_TEST_IDS.notFound, HIDDEN)).toBeNull();
  });
});

describe("the farm page when it can't load", () => {
  it("says so with Try again, which loads again in place and shows the materials", async () => {
    const real = jest.requireActual<{ loadFarmData: () => Promise<FarmData> }>("@mygamingassistant/api-client/wow/lib/farm/loadFarmData");
    const data = await real.loadFarmData();
    let arrive: (loaded: FarmData) => void = () => undefined;
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await renderApp(PAGE);
    expect(await screen.findByText(FARM_TEXT.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: FARM_MESSAGES.retry }));
    expect(await screen.findByRole("button", { name: FARM_MESSAGES.retrying })).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => arrive(data));
    expect(await screen.findByTestId(FARM_TEST_IDS.header, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(FARM_TEXT.loadError)).toBeNull();
  });
});
