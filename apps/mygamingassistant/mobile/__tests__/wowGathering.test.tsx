import { goldLinkText } from "@mygamingassistant/api-client/wow/gathering/goldLinkText";
import { GATHERING_GUIDES } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { loadSkinningData } from "@mygamingassistant/api-client/wow/gathering/loadSkinningData";
import type { NodeGatheringGuide } from "@mygamingassistant/api-client/wow/types/gathering/nodeGatheringGuide";
import { GATHERING_PROFESSION } from "@mygamingassistant/api-client/wow/types/gathering/gatheringProfession";
import { fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { GATHERING_MESSAGES, GATHERING_SKELETON_ZONES, GATHERING_TEST_IDS } from "../src/constants/wowGathering";
import RootLayout from "../app/_layout";
import GatheringGuide from "../src/features/wow/gathering/GatheringGuide";
import "../src/lib/store";
import { accessibleAncestors } from "../test-support/accessibleAncestors";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/gathering/loadGatheringData", () => ({ loadGatheringData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadGatheringData").loadGatheringData) }));
jest.mock("@mygamingassistant/api-client/wow/gathering/loadSkinningData", () => ({ loadSkinningData: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadSkinningData").loadSkinningData) }));

const HIDDEN = { includeHiddenElements: true };
const realNodes = jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadGatheringData").loadGatheringData as typeof loadGatheringData;
const realSkinning = jest.requireActual("@mygamingassistant/api-client/wow/gathering/loadSkinningData").loadSkinningData as typeof loadSkinningData;

function open(profession: (typeof GATHERING_PROFESSION)[keyof typeof GATHERING_PROFESSION], skill?: number) {
  const query = skill ? `?skill=${skill}` : "";
  return renderRouter({ _layout: RootLayout, index: () => <GatheringGuide faction="A" level={20} profession={profession} zoneId={null} />, "wow-forever/gold": () => null }, { initialUrl: `/${query}` });
}

beforeEach(() => {
  jest.mocked(loadGatheringData).mockClear();
  jest.mocked(loadSkinningData).mockClear();
  jest.mocked(loadGatheringData).mockImplementation(realNodes);
  jest.mocked(loadSkinningData).mockImplementation(realSkinning);
});

describe("the Mining guide", () => {
  it("shows the nodes worth skill at your skill, the zones to go to, and the route by skill band", async () => {
    await open(GATHERING_PROFESSION.mining, 40);
    expect(await screen.findByText(GATHERING_MESSAGES.nowTitle("mine"))).toBeTruthy();
    const now = await screen.findByTestId(GATHERING_TEST_IDS.now, HIDDEN);
    expect(within(now).getByText("Copper Vein", HIDDEN)).toBeTruthy();
    const zones = screen.getAllByTestId(GATHERING_TEST_IDS.zone, HIDDEN);
    expect(zones.length).toBeGreaterThan(0);
    // Every zone ends in the Directions link to its busiest spot, outside the zone's one spoken group.
    for (const zone of zones) {
      const links = within(zone).getAllByRole("link", { name: /^Directions to /, ...HIDDEN });
      expect(links).toHaveLength(1);
      expect(accessibleAncestors(links[0])).toBe(0);
    }
    expect(screen.getAllByTestId(GATHERING_TEST_IDS.band, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.getByText(GATHERING_MESSAGES.routeTitle)).toBeTruthy();
  });

  it("has no link to the Making gold page", async () => {
    await open(GATHERING_PROFESSION.mining, 40);
    await screen.findByTestId(GATHERING_TEST_IDS.now, HIDDEN);
    expect(screen.queryByRole("link", { name: /to sell for gold/ })).toBeNull();
  });

  it("holds the node table and smelting folded shut until opened", async () => {
    await open(GATHERING_PROFESSION.mining, 40);
    const table = await screen.findByTestId(GATHERING_TEST_IDS.nodeTable, HIDDEN);
    expect(screen.queryByText(/^Orange \d+$/, HIDDEN)).toBeNull();
    await fireEvent.press(within(table).getByRole("button", HIDDEN));
    expect((await screen.findAllByText(/^Orange \d+$/, HIDDEN)).length).toBeGreaterThan(0);
    const crafts = screen.getByTestId(GATHERING_TEST_IDS.crafts, HIDDEN);
    await fireEvent.press(within(crafts).getByRole("button", HIDDEN));
    expect(await screen.findByText(GATHERING_MESSAGES.campItems, HIDDEN)).toBeTruthy();
  });

  it("says when you are capped at a rank's cap", async () => {
    const cap = GATHERING_GUIDES.mining.ranks[0].cap;
    await open(GATHERING_PROFESSION.mining, cap);
    expect(await screen.findByTestId(GATHERING_TEST_IDS.capped, HIDDEN)).toBeTruthy();
  });
});

describe("the Herbalism guide", () => {
  it("links to the herbs that sell best, in the app, and Mining has no such link", async () => {
    await open(GATHERING_PROFESSION.herbalism, 60);
    expect(await screen.findByRole("link", { name: goldLinkText("Herb") })).toBeTruthy();
    expect(goldLinkText("Herb")).toBe("Best herbs to sell for gold");
  });

  it("carries your skill to the gold page, so a skill from a link isn't dropped on the way", async () => {
    await open(GATHERING_PROFESSION.herbalism, 60);
    await fireEvent.press(await screen.findByRole("link", { name: goldLinkText("Herb") }));
    expect(screen).toHavePathname("/wow-forever/gold");
    expect(screen).toHaveSearchParams({ skill: "60" });
  });

  it("shows herbs, with no smelting", async () => {
    await open(GATHERING_PROFESSION.herbalism, 60);
    expect(await screen.findByTestId(GATHERING_TEST_IDS.now, HIDDEN)).toBeTruthy();
    expect(screen.getAllByTestId(GATHERING_TEST_IDS.zone, HIDDEN).length).toBeGreaterThan(0);
    expect(screen.queryByTestId(GATHERING_TEST_IDS.crafts, HIDDEN)).toBeNull();
  });
});

describe("the Skinning guide", () => {
  it("shows the beast levels for your skill and level, the zones, and leather by level when opened", async () => {
    await open(GATHERING_PROFESSION.skinning, 115);
    expect(await screen.findByTestId(GATHERING_TEST_IDS.skinNow, HIDDEN)).toBeTruthy();
    const zones = screen.getAllByTestId(GATHERING_TEST_IDS.zone, HIDDEN);
    expect(zones.length).toBeGreaterThan(0);
    for (const zone of zones) {
      const links = within(zone).getAllByRole("link", { name: /^Directions to /, ...HIDDEN });
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(accessibleAncestors(link)).toBe(0);
    }
    const leather = screen.getByTestId(GATHERING_TEST_IDS.leather, HIDDEN);
    await fireEvent.press(within(leather).getByRole("button", HIDDEN));
    expect((await screen.findAllByText(GATHERING_MESSAGES.yourRange, { ...HIDDEN, exact: false })).length).toBeGreaterThan(0);
  });
});

describe("while the data loads, and when it fails", () => {
  it("shows an outline of the same shape, then the guide", async () => {
    let arrive: (value: Awaited<ReturnType<typeof loadGatheringData>>) => void = () => {};
    jest.mocked(loadGatheringData).mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await open(GATHERING_PROFESSION.mining, 40);
    expect(await screen.findByTestId(GATHERING_TEST_IDS.skeleton, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(GATHERING_TEST_IDS.now, HIDDEN)).toBeNull();
    // Each zone is its lines, then its Directions link.
    expect(screen.getAllByTestId(GATHERING_TEST_IDS.directionsSkeleton, HIDDEN)).toHaveLength(GATHERING_SKELETON_ZONES);
    expect(screen.getAllByTestId(GATHERING_TEST_IDS.zoneSkeleton, HIDDEN)).toHaveLength(GATHERING_SKELETON_ZONES);
    arrive(await realNodes(GATHERING_GUIDES.mining as NodeGatheringGuide));
    expect(await screen.findByTestId(GATHERING_TEST_IDS.now, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(GATHERING_TEST_IDS.skeleton, HIDDEN)).toBeNull();
  });

  it("offers Try again in place, and shows the guide once it works", async () => {
    jest.mocked(loadSkinningData).mockRejectedValueOnce(new Error("no file"));
    await open(GATHERING_PROFESSION.skinning, 115);
    await fireEvent.press(await screen.findByRole("button", { name: GATHERING_MESSAGES.retry }));
    expect(await screen.findByTestId(GATHERING_TEST_IDS.skinNow, HIDDEN)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(GATHERING_MESSAGES.loadFailed("skin"))).toBeNull());
    expect(loadSkinningData).toHaveBeenCalledTimes(2);
  });
});
