import dataRefresh from "@mygamingassistant/api-client/wow/data/dataRefresh.json";
import { LOGIN_ERRORS } from "@mygamingassistant/api-client/wow/data/serverStatus/loginErrors";
import { REGION_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/useWowRegion";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, type Href } from "expo-router";
import { Linking } from "react-native";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { store } from "../src/lib/store";
import { gameDataLine } from "../src/utils/gameDataLine";
import { GAMES } from "../test-support/gameFixtures";
import { APP_ROUTES, renderApp } from "../test-support/renderApp";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { emptyHistory, liveStatus, statusHistory } from "../test-support/wowStatusFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const ok = (data: unknown) => () => ({ status: 200, data });
const broken = () => ({ status: 500, data: null });
const never: FakeRoute = () => new Promise(() => undefined);
const LIVE = "GET /wow/server-status?region=us";
const HISTORY = "GET /wow/server-status/history?region=us";
const STATUS_URL = "/wow-forever/server-status";

function api(routes: Record<string, FakeRoute> = {}) {
  return serve({
    "GET /games": ok(GAMES),
    [LIVE]: ok(liveStatus()),
    [HISTORY]: ok(statusHistory()),
    "GET /wow/characters/test-character": ok(testCharacter()),
    "GET /wow/server-status?region=eu": ok(liveStatus(4, "eu")),
    "GET /wow/server-status/history?region=eu": ok(emptyHistory("eu")),
    ...routes,
  });
}

beforeEach(() => {
  openURL.mockClear();
  getWowPlatform().storage.remove(REGION_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
});

describe("from the Games tab", () => {
  it("opens the WoW menu, then Server status, and Back returns one screen at a time", async () => {
    api();
    await renderApp();
    await fireEvent.press(await screen.findByRole("button", { name: "World of Warcraft: Forever, Your character, Spellbook, Classes & more" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Server status, All servers online · Americas" }));
    expect(await screen.findByTestId("server-status")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId("server-status")).toBeNull();
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId("wow-menu")).toBeNull();
    expect(screen.getByTestId("games-list")).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });

  it("gives the menu its own Back on iOS, where the nested stack draws none", async () => {
    api();
    await renderApp();
    await fireEvent.press(await screen.findByRole("button", { name: "World of Warcraft: Forever, Your character, Spellbook, Classes & more" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Back" }));
    expect(screen.queryByTestId("wow-menu")).toBeNull();
    expect(screen.getByTestId("games-list")).toBeTruthy();
  });
});

describe("the WoW menu", () => {
  it("lists the built pages under their headings, says more are coming, and never waits for the games", async () => {
    api({ "GET /games": never });
    await renderApp("/wow-forever");
    expect(await screen.findByRole("header", { name: "Realm" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Class" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Classes, / })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Races, / })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Gear" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Items, / })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Item compare, / })).toBeNull();
    expect(screen.getByText("More WoW Forever pages are coming to the app.")).toBeTruthy();
  });

  it("shows a placeholder on the status row while it asks", async () => {
    api({ [LIVE]: never });
    await renderApp("/wow-forever");
    expect(await screen.findByRole("button", { name: "Server status" })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Checking the servers", includeHiddenElements: true })).toBeTruthy();
  });

  it.each([
    [liveStatus(1), "1 of 4 servers offline · Americas"],
    [liveStatus(4), "All servers offline · Americas"],
    [{ ...liveStatus(), rulesets: [] }, "No servers listed for Americas"],
  ])("says how the servers are: %#", async (status, line) => {
    api({ [LIVE]: ok(status) });
    await renderApp("/wow-forever");
    expect(await screen.findByRole("button", { name: `Server status, ${line}` })).toBeTruthy();
  });

  it("still opens the page when the servers can't be checked", async () => {
    api({ [LIVE]: broken, [HISTORY]: broken });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: "Server status, Couldn't check the servers" }));
    expect(await screen.findByTestId("server-status")).toBeTruthy();
  });
});

describe("the live status", () => {
  it("stands in with skeletons while both answers load", async () => {
    api({ [LIVE]: never, [HISTORY]: never });
    await renderApp(STATUS_URL);
    expect(await screen.findByRole("progressbar", { name: "Loading server status" })).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Loading uptime history" })).toBeTruthy();
  });

  it.each([
    [0, "All servers online", 4, 0],
    [2, "2 of 4 servers offline", 2, 2],
    [4, "All servers offline", 0, 4],
  ])("with %i offline", async (offline, summary, online, down) => {
    api({ [LIVE]: ok(liveStatus(offline)) });
    await renderApp(STATUS_URL);
    expect(await screen.findByText(summary)).toBeTruthy();
    expect(screen.queryAllByLabelText(/, Online$/)).toHaveLength(online);
    expect(screen.queryAllByLabelText(/, Offline$/)).toHaveLength(down);
    expect(screen.getByText(/^Checked just now/)).toBeTruthy();
  });

  it("never calls a list with no servers online", async () => {
    api({ [LIVE]: ok({ ...liveStatus(), rulesets: [] }) });
    await renderApp(STATUS_URL);
    expect(await screen.findByText("Blizzard didn't list any servers for Americas right now.")).toBeTruthy();
    expect(screen.queryByText("All servers online")).toBeNull();
  });

  it("says when it can't reach Blizzard, keeps the login help, and tries again", async () => {
    let attempts = 0;
    api({ [LIVE]: () => (++attempts === 1 ? { status: 502, data: null } : { status: 200, data: liveStatus() }) });
    await renderApp(STATUS_URL);
    expect(await screen.findByText("Couldn't reach Blizzard's status page — the servers may still be up.")).toBeTruthy();
    expect(screen.getByText(LOGIN_ERRORS[0].meaning)).toBeTruthy();
    await fireEvent.press(screen.getByRole("link", { name: "Blizzard's server status page" }));
    expect(openURL).toHaveBeenCalledWith("https://worldofwarcraft.blizzard.com/en-us/game/status/us");
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("All servers online")).toBeTruthy();
  });

  it("keeps the last answer, and says so, when a refresh fails", async () => {
    let attempts = 0;
    api({ [LIVE]: () => (++attempts === 1 ? { status: 200, data: liveStatus() } : { status: 502, data: null }) });
    await renderApp(STATUS_URL);
    expect(await screen.findByText("All servers online")).toBeTruthy();
    await act(async () => {
      await store.dispatch(baseApi.util.invalidateTags([]));
      await jest.advanceTimersByTimeAsync(90_000);
    });
    expect(await screen.findByText(/last loaded/i)).toBeTruthy();
    expect(screen.getByText("All servers online")).toBeTruthy();
  });

  it("asks again at once when the app comes back to the front", async () => {
    const sent = api();
    await renderApp(STATUS_URL);
    await screen.findByText("All servers online");
    const asked = () => sent.filter((request) => request.route === LIVE).length;
    const before = asked();
    await act(async () => {
      store.dispatch(baseApi.internalActions.onFocus());
    });
    expect(asked()).toBe(before + 1);
  });

  it("asks again for the region picked, keeps it, and never shows the old region's answer under it", async () => {
    const sent = api();
    await renderApp(STATUS_URL);
    await screen.findByText("All servers online");
    await fireEvent.press(screen.getByRole("button", { name: "Region: Americas" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Europe" }));
    expect(await screen.findByText("All servers offline")).toBeTruthy();
    expect(screen.queryByText("All servers online")).toBeNull();
    expect(screen.getByText(/Nothing recorded for this region yet/)).toBeTruthy();
    expect(sent.some((request) => request.route === "GET /wow/server-status?region=eu")).toBe(true);
    expect(getWowPlatform().storage.read(REGION_STORAGE_KEY)).toBe('"eu"');
  });
});

describe("the uptime history", () => {
  it("keeps the span in the address: 7 days is added, 24 hours is left out", async () => {
    api();
    await renderApp(STATUS_URL);
    expect(await screen.findByRole("image", { name: /^Normal: up .* in the last 24 hours$/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Last 7 days" }));
    expect(screen.getByRole("image", { name: /^Normal: up .* in the last 7 days$/ })).toBeTruthy();
    expect(screen).toHaveSearchParams({ range: "7d" });
    await fireEvent.press(screen.getByRole("tab", { name: "Last 24 hours" }));
    expect(screen.getByRole("image", { name: /^Normal: up .* in the last 24 hours$/ })).toBeTruthy();
    expect(screen).toHaveSearchParams({});
  });

  it("opens on the span a link names, with the menu underneath", async () => {
    api();
    await renderApp(`${STATUS_URL}?range=7d`);
    expect(await screen.findByRole("tab", { name: "Last 7 days", selected: true })).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByTestId("wow-menu")).toBeTruthy();
  });

  it("puts the menu under a link that arrives while the app is open, keeping the span", async () => {
    api();
    await renderApp();
    await screen.findByTestId("games-list");
    await act(async () => router.push(`${STATUS_URL}?range=7d`));
    expect(await screen.findByRole("tab", { name: "Last 7 days", selected: true })).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId("server-status")).toBeNull();
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("games-list")).toBeTruthy();
  });

  it("lists an outage still going, and shows ten until asked for the rest", async () => {
    api({ [HISTORY]: ok(statusHistory(11)) });
    await renderApp(STATUS_URL);
    expect(await screen.findByText(/^Ongoing, 1 h/)).toBeTruthy();
    expect(screen.getByText(/→ still down$/)).toBeTruthy();
    expect(screen.getAllByText(/[AP]M → /)).toHaveLength(10);
    await fireEvent.press(screen.getByRole("button", { name: "Show all 12" }));
    expect(screen.getAllByText(/[AP]M → /)).toHaveLength(12);
    await fireEvent.press(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByText(/[AP]M → /)).toHaveLength(10);
  });

  it("says when it can't load, apart from the live status", async () => {
    api({ [HISTORY]: broken });
    await renderApp(STATUS_URL);
    expect(await screen.findByText("Couldn't load the uptime history.")).toBeTruthy();
    expect(screen.getByText("All servers online")).toBeTruthy();
  });
});

describe("the login help", () => {
  it("finds an error by its number, and says when nothing matches", async () => {
    api();
    await renderApp(STATUS_URL);
    const search = await screen.findByLabelText("Search login errors");
    await fireEvent.changeText(search, "51900319");
    expect(screen.getByText("WOW51900319")).toBeTruthy();
    expect(screen.queryByText("BLZ51900003")).toBeNull();
    await fireEvent.changeText(search, "zzzzqqqq");
    expect(screen.getByText("No error matches that. Try the code without the letters, or a word from the message.")).toBeTruthy();
  });

  it("says where an entry comes from when its tag is tapped", async () => {
    api();
    await renderApp(STATUS_URL);
    await fireEvent.changeText(await screen.findByLabelText("Search login errors"), "51900319");
    await fireEvent.press(screen.getByRole("button", { name: "Unconfirmed: what this means" }));
    expect(await screen.findByText("Written by us from common player reports; not from Blizzard.")).toBeTruthy();
    expect(screen.getByText("Nobody has checked this in Forever yet. Treat it as a best guess.")).toBeTruthy();
  });
});

describe("every WoW screen", () => {
  const routes = Object.keys(APP_ROUTES).filter((route) => route.startsWith("(app)/wow-forever/") && !route.endsWith("_layout"));
  const address = (route: string) => route.replace("(app)", "").replace(/\/index$/, "").replace("[class]", "mage").replace("[race]", "orc").replace("[slug]", "test-character").replace("[id]", "11815");

  it("has screens to check", () => {
    expect(routes.length).toBeGreaterThanOrEqual(6);
  });

  it.each(routes.filter((route) => route !== "(app)/wow-forever/index"))("%s keeps the menu under a link that arrives while the app is open", async (route) => {
    api();
    await renderApp();
    await screen.findByTestId("games-list");
    await act(async () => router.push(address(route) as Href));
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it.each(routes)("%s ends with the source tags' guide, the game data's date and Blizzard's notice", async (route) => {
    api();
    await renderApp(address(route));
    expect(await screen.findByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    expect(screen.getByText(gameDataLine(dataRefresh))).toBeTruthy();
    expect(screen.getByText(/trademarks or registered trademarks of Blizzard/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "How to read these tags" }));
    for (const tag of ["Seen in game", "Official", "Game files", "Classic data"]) {
      expect(screen.getAllByText(tag).length).toBeGreaterThan(0);
    }
  });
});
