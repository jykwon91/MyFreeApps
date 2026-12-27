import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { CRAFT_SKILL_STORAGE_KEY } from "@mygamingassistant/api-client/wow/lib/professions/savedSkill";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_ID, PROFESSIONS_TEST_IDS } from "../src/constants/wowProfessions";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { memoryArchive, refreshState, useArchive as swapArchive } from "../test-support/wowPriceHarness";
import { priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));
// The Gathering guides have their own tests; here they only have to be the guide the picker opens.
jest.mock("../src/features/wow/gathering/GatheringGuide", () => {
  const { Text } = jest.requireActual("react-native");
  return { __esModule: true, default: ({ profession }: { profession: string }) => <Text testID="gathering-stub">{`Gathering guide: ${profession}`}</Text> };
});

const HIDDEN = { includeHiddenElements: true };
const PAGE = "/wow-forever/professions";
const realLoad = jest.requireActual("@mygamingassistant/api-client/wow/crafting/loadCraftingData").loadCraftingData as typeof loadCraftingData;
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const offline: FakeRoute = () => Promise.reject(new Error("offline"));
let restore = () => undefined as void;

/** Linen Cloth, Coarse Thread and Bolt of Linen Cloth: what the first Tailoring rows take. */
const LINEN_PRICES = priceList([
  [2589, 50, "Linen Cloth"],
  [2320, 100, "Coarse Thread"],
  [2996, 200, "Bolt of Linen Cloth"],
]);

async function open(path: string, prices: FakeRoute = ok(LINEN_PRICES)) {
  restore = swapArchive(memoryArchive());
  serve({ "GET /wow/prices": prices, "GET /wow/prices/refresh": ok(refreshState()) });
  await renderApp(path);
}

beforeEach(() => {
  const storage = getWowPlatform().storage;
  storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  storage.remove(CRAFT_SKILL_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  jest.mocked(loadCraftingData).mockReset();
  jest.mocked(loadCraftingData).mockImplementation(realLoad);
});
afterEach(() => restore());

describe("a crafting guide", () => {
  it("opens on the profession in the link: trainers for the faction, the steps, the route and what Forever changed", async () => {
    await open(`${PAGE}?p=tailoring`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.getByText(PROFESSIONS_MESSAGES.subtitle)).toBeTruthy();
    expect(screen.getAllByText("Georgio Bolero", { exact: false }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Magar", { exact: false })).toBeNull();
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.steps, HIDDEN)).toBeTruthy();
    expect(screen.getAllByText("Bolt of Linen Cloth", HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.rank, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.forever, HIDDEN)).toBeTruthy();
  });

  it("names the level field as the character's level, not the skill", async () => {
    await open(`${PAGE}?p=tailoring`);
    expect(await screen.findByText(PROFESSIONS_MESSAGES.levelLabel, HIDDEN)).toBeTruthy();
    expect(screen.getByText(PROFESSIONS_MESSAGES.levelHint(60), { exact: false, ...HIDDEN })).toBeTruthy();
  });

  it("shows the Horde trainers once Horde is picked", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    await fireEvent.press(screen.getByRole("radio", { name: "Horde" }));
    expect((await screen.findAllByText("Magar", { exact: false })).length).toBeGreaterThan(0);
    expect(screen.queryByText("Georgio Bolero", { exact: false })).toBeNull();
  });

  it("marks the row for your skill, says what to craft, and follows the skill as it is changed", async () => {
    await open(`${PAGE}?p=tailoring&skill=30`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    // The prices decide which route is shown, and they arrive after the rows: wait for them, so the route does not change under the assertions.
    await waitFor(() => expect(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).toHaveTextContent(/Estimated cost to/));
    expect(screen.getByText(PROFESSIONS_MESSAGES.youAreHere)).toBeTruthy();
    const firstUntil = /until (\d+)\.$/.exec(screen.getByTestId(PROFESSIONS_TEST_IDS.status, HIDDEN).props.children as string)?.[1];
    expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.current, HIDDEN)).getByText(new RegExp(`–${firstUntil}$`))).toBeTruthy();
    // The marked row is the one skill 30 is on: it starts at or below 30 and runs past it.
    const range = /^(\d+)–(\d+)$/.exec(within(screen.getByTestId(PROFESSIONS_TEST_IDS.current, HIDDEN)).getByText(/^\d+–\d+$/).props.children as string);
    expect(Number(range?.[1])).toBeLessThanOrEqual(30);
    expect(Number(range?.[2])).toBeGreaterThan(30);

    const before = screen.getByTestId(PROFESSIONS_TEST_IDS.status, HIDDEN).props.children as string;
    await fireEvent.changeText(screen.getByLabelText(PROFESSIONS_MESSAGES.skillLabel), "55");
    // The prices may pick another route for a higher skill: the row marked is the one the status names.
    await waitFor(() => expect(screen.getByTestId(PROFESSIONS_TEST_IDS.status, HIDDEN).props.children).not.toBe(before));
    const until = /until (\d+)\.$/.exec(screen.getByTestId(PROFESSIONS_TEST_IDS.status, HIDDEN).props.children as string)?.[1];
    expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.current, HIDDEN)).getByText(new RegExp(`–${until}$`))).toBeTruthy();
    expect(screen.getAllByText(PROFESSIONS_MESSAGES.youAreHere)).toHaveLength(1);
  });

  it("says nothing is marked until a skill is typed", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    expect(screen.queryByText(PROFESSIONS_MESSAGES.youAreHere)).toBeNull();
    expect(screen.getByText(PROFESSIONS_MESSAGES.skillEmpty)).toBeTruthy();
  });

  it("prices the route's materials and its total from the auction house", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    await waitFor(() => expect(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).toHaveTextContent(/Estimated cost to/));
    expect(screen.getAllByText(/each/, HIDDEN).length).toBeGreaterThan(0);
  });

  it("shows the route without prices, and says so, when the auction house can't be reached", async () => {
    await open(`${PAGE}?p=tailoring`, offline);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    expect((await screen.findAllByText("Couldn't load prices — showing routes without prices.", HIDDEN)).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bolt of Linen Cloth", HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.cost, HIDDEN)).not.toHaveTextContent(/Estimated cost to/);
  });

  it("offers the specialization where the profession has them, and keeps the choice", async () => {
    await open(`${PAGE}?p=blacksmithing`);
    const specs = await screen.findByTestId(PROFESSIONS_TEST_IDS.specs, HIDDEN);
    await fireEvent.press(within(specs).getByRole("radio", { name: /Armorsmith/ }));
    await waitFor(() => expect(within(screen.getByTestId(PROFESSIONS_TEST_IDS.specs, HIDDEN)).getByRole("radio", { name: /Armorsmith/ })).toBeChecked());
  });

  it("marks an end-of-route option only one specialization can learn with its name", async () => {
    await open(`${PAGE}?p=blacksmithing`);
    const options = await screen.findAllByTestId(PROFESSIONS_TEST_IDS.options, HIDDEN);
    expect(within(options[options.length - 1]).getAllByText(/ only$/, HIDDEN).length).toBeGreaterThan(0);
  });

  it("stands a skeleton in for the route while it loads, then replaces it with the rows", async () => {
    let arrive: (data: Awaited<ReturnType<typeof loadCraftingData>>) => void = () => {};
    jest.mocked(loadCraftingData).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await open(`${PAGE}?p=tailoring`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.getAllByText("Georgio Bolero", { exact: false }).length).toBeGreaterThan(0);
    arrive(await realLoad("tailoring"));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.skeleton, HIDDEN)).toBeNull();
  });

  it("says the route didn't load, with the rest of the guide in place, and loads it again on Retry", async () => {
    jest.mocked(loadCraftingData).mockRejectedValueOnce(new Error("no file"));
    await open(`${PAGE}?p=tailoring`);
    const panel = await screen.findByTestId(PROFESSIONS_TEST_IDS.error, HIDDEN);
    expect(within(panel).getByText(PROFESSIONS_MESSAGES.routeFailed("Tailoring"))).toBeTruthy();
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.forever, HIDDEN)).toBeTruthy();
    await fireEvent.press(within(panel).getByRole("button", { name: PROFESSIONS_MESSAGES.retry }));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.error, HIDDEN)).toBeNull();
    expect(loadCraftingData).toHaveBeenCalledTimes(2);
  });
});

describe("a secondary guide", () => {
  it("shows Cooking's trainers, route rows, rank milestones and Forever changes", async () => {
    await open(`${PAGE}?p=cooking`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.row, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId(PROFESSIONS_TEST_IDS.rank, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.trainers, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(PROFESSIONS_TEST_IDS.forever, HIDDEN)).toBeTruthy();
    expect(loadCraftingData).not.toHaveBeenCalled();
  });

  it("shows Fishing's own columns", async () => {
    await open(`${PAGE}?p=fishing`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.getAllByText(/^Spot: /, HIDDEN).length).toBeGreaterThan(0);
  });
});

describe("the picker", () => {
  it("lists every profession in its group, with the Gathering guide for a gathering one", async () => {
    await open(`${PAGE}?p=mining`);
    expect(await screen.findByTestId("gathering-stub", HIDDEN)).toHaveTextContent("Gathering guide: mining");
    const picker = screen.getByTestId(PROFESSIONS_TEST_IDS.picker);
    for (const name of ["Alchemy", "Tailoring", "Herbalism", "Mining", "Skinning", "Cooking", "First Aid", "Fishing"]) {
      expect(within(picker).getByRole("radio", { name: new RegExp(`: ${name}$`) })).toBeTruthy();
    }
  });

  it("switches the guide, and the link says which", async () => {
    await open(`${PAGE}?p=tailoring`);
    await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN);
    await fireEvent.press(within(screen.getByTestId(PROFESSIONS_TEST_IDS.picker)).getByRole("radio", { name: /: Skinning$/ }));
    expect(await screen.findByTestId("gathering-stub", HIDDEN)).toHaveTextContent("Gathering guide: skinning");
    expect(screen).toHaveSearchParams({ p: "skinning" });
    expect(screen.queryByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeNull();
    await fireEvent.press(within(screen.getByTestId(PROFESSIONS_TEST_IDS.picker)).getByRole("radio", { name: /: Cooking$/ }));
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams({ p: "cooking" });
  });

  it("opens Cooking when the link names nothing it knows", async () => {
    await open(`${PAGE}?p=nonsense`);
    expect(await screen.findByTestId(PROFESSIONS_TEST_IDS.route, HIDDEN)).toBeTruthy();
    expect(screen.getAllByText(/^Recipe from: /, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByTestId(PROFESSIONS_TEST_ID, HIDDEN)).toBeTruthy();
  });
});
