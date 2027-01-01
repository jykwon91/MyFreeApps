import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { WEB_BASE_URL } from "../src/constants/api";
import { store } from "../src/lib/store";
import { ASCENT, GAMES, LINEUPS, MAPS, MIRAGE, VALORANT_LINEUPS } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";
import { propValues } from "../test-support/renderedProps";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const ok = (data: unknown) => () => ({ status: 200, data });

const API = {
  "GET /games": ok(GAMES),
  "GET /games/cs2/maps": ok(MAPS),
  "GET /games/cs2/maps/mirage": ok(MIRAGE),
  "GET /games/cs2/maps/mirage/zone-density": ok({}),
  "GET /lineups": ok(LINEUPS),
  "GET /games/valorant/maps/ascent": ok(ASCENT),
};

/** The filters in the address; a cleared one is left out, as setParams leaves it undefined. */
function addressFilters(): Record<string, unknown> {
  const { side, util, zone, agent } = app.getSearchParams();
  return Object.fromEntries(Object.entries({ side, util, zone, agent }).filter(([, value]) => value !== undefined));
}

let app: Awaited<ReturnType<typeof renderApp>>;

async function open(url: string): Promise<void> {
  app = await renderApp(url);
}

const openFilters = async () => fireEvent.press(await screen.findByRole("button", { name: /^Filters/ }));

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("a map's filters sheet", () => {
  it("counts the filters on in the header button, and clears them", async () => {
    serve(API);
    await open("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Utility: Flash" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Area: Mid (1)" }));
    expect(await screen.findByRole("button", { name: "Filters (2)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    expect(await screen.findByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByTestId("active-filters")).toBeNull();
  });

  it("keeps the filters in the address, so they come back with the screen", async () => {
    serve(API);
    await open("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Utility: Flash" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "CT" }));
    expect(addressFilters()).toEqual({ util: "flash", side: "side_b" });
    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Both" }));
    expect(addressFilters()).toEqual({});
  });

  it("opens with the filters a link names, as the website does", async () => {
    const sent = serve(API);
    await open("/cs2/mirage?side=side_b&util=flash");
    expect(await screen.findByRole("radio", { name: "CT", checked: true })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Remove filter: Flash" })).toBeTruthy();
    expect(sent.some((request) => request.route === "GET /lineups" && request.params.side === "side_b" && request.params.utility_type_slugs === "flash")).toBe(true);
  });

  it("removes a filter from its chip under the header", async () => {
    serve(API);
    await open("/cs2/mirage?util=flash");
    await fireEvent.press(await screen.findByRole("button", { name: "Remove filter: Flash" }));
    expect(addressFilters()).toEqual({});
  });

  it("always offers a selected zone as a chip, so it can be turned off", async () => {
    serve(API);
    await open("/cs2/mirage?zone=b-site");
    await openFilters();
    expect(await screen.findByRole("checkbox", { name: "Area: B Site (0)", checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Area: B Site (0)" }));
    expect(addressFilters()).toEqual({});
  });

  it("keeps the chips on screen while a changed filter loads", async () => {
    serve(API);
    await open("/cs2/mirage");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Utility: Smoke" }));
    expect(screen.getByRole("checkbox", { name: "Area: Mid (1)" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Area: A Site (2)" })).toBeTruthy();
  });
});

describe("a link's filters the map doesn't have", () => {
  it("are left out, so nothing shows as on while nothing is filtered", async () => {
    const sent = serve(API);
    await open("/cs2/mirage?util=bogus&zone=nowhere&agent=sova");
    expect(await screen.findByRole("button", { name: "Filters" })).toBeTruthy();
    expect(screen.queryByTestId("active-filters")).toBeNull();
    const lineupRequests = sent.filter((request) => request.route === "GET /lineups");
    expect(lineupRequests.length).toBeGreaterThan(0);
    expect(lineupRequests[lineupRequests.length - 1].params.utility_type_slugs).toBeUndefined();
  });
});

describe("the map picture", () => {
  it("stops opening the viewer when it failed, and offers its own retry", async () => {
    serve(API);
    await open("/cs2/mirage");
    expect(await screen.findByRole("imagebutton", { name: "Mirage minimap" })).toBeTruthy();
    await fireEvent(await screen.findByTestId("minimap-thumb"), "error");
    expect(screen.queryByRole("imagebutton", { name: "Mirage minimap" })).toBeNull();
    expect(await screen.findByRole("button", { name: /Map picture didn't load/ })).toBeTruthy();
  });

  it("shows the full-screen map's own failure, and retries by refetching the map", async () => {
    const sent = serve(API);
    await open("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("imagebutton", { name: "Mirage minimap" }));
    await fireEvent(await screen.findByTestId("minimap-canvas"), "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 500 } } });
    const detailRequests = () => sent.filter((request) => request.route === "GET /games/cs2/maps/mirage").length;
    const before = detailRequests();
    await fireEvent(await screen.findByTestId("minimap-viewer-image"), "error", { nativeEvent: { error: "offline" } });
    await fireEvent.press(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(detailRequests()).toBeGreaterThan(before));
  });

  it("loads a minimap the server gave as a path on the website", async () => {
    serve({ ...API, "GET /lineups": ok(VALORANT_LINEUPS), "GET /games/valorant/maps": ok([]) });
    await open("/valorant/ascent");
    await screen.findByRole("imagebutton", { name: "Ascent minimap" });
    expect(JSON.stringify(propValues(screen.toJSON(), "source"))).toContain(`${WEB_BASE_URL}/minimaps/valorant/ascent.png`);
  });

  it("opens the map full screen from its thumbnail", async () => {
    serve(API);
    await open("/cs2/mirage");
    await fireEvent.press(await screen.findByRole("imagebutton", { name: "Mirage minimap" }));
    expect(await screen.findByRole("button", { name: "Close the map" })).toBeTruthy();
  });
});

describe("a Valorant map", () => {
  const VAL_API = { ...API, "GET /lineups": ok(VALORANT_LINEUPS) };

  it("offers its agents, and tells what to do before abilities show", async () => {
    serve(VAL_API);
    await open("/valorant/ascent");
    await openFilters();
    expect(await screen.findByRole("checkbox", { name: "Agent: Sova" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Agent: Killjoy" })).toBeTruthy();
    expect(screen.getByText("Pick an agent to filter by ability")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Atk" })).toBeTruthy();
  });

  it("clears the picked abilities when the agent changes", async () => {
    serve(VAL_API);
    await open("/valorant/ascent");
    await openFilters();
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Agent: Sova" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Utility: Recon Bolt" }));
    expect(addressFilters()).toEqual({ agent: "sova", util: "recon-bolt" });
    await fireEvent.press(screen.getByRole("checkbox", { name: "Agent: Killjoy" }));
    expect(addressFilters()).toEqual({ agent: "killjoy" });
  });

  it("keeps the agent in the address when the games list fails to load", async () => {
    serve({ ...VAL_API, "GET /games": () => ({ status: 500, data: null }) });
    await open("/valorant/ascent?agent=sova");
    await fireEvent.press(await screen.findByRole("radio", { name: "T" }));
    expect(addressFilters()).toEqual({ side: "side_a", agent: "sova" });
  });

  it("leaves out the agent hint when no agent has a lineup on the map", async () => {
    serve({ ...VAL_API, "GET /lineups": ok([]) });
    await open("/valorant/ascent");
    await openFilters();
    expect(await screen.findByRole("button", { name: "Done" })).toBeTruthy();
    expect(screen.queryByText("Pick an agent to filter by ability")).toBeNull();
  });

  it("says no lineups match when only an agent was picked", async () => {
    serve({ ...VAL_API, "GET /lineups": ok(VALORANT_LINEUPS.filter((lineup) => lineup.utility_type?.agent?.slug === "sova")) });
    await open("/valorant/ascent?agent=killjoy");
    expect(await screen.findByText("No lineups match these filters.")).toBeTruthy();
  });
});
