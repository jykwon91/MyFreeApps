import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { WEB_BASE_URL } from "../src/constants/api";
import { MORE_MENU } from "../src/constants/moreMenu";
import { MORE_TAB, PACKAGES_COMING, PACKAGES_TAB, TABS } from "../src/constants/tabs";
import { GAMES } from "../test-support/gameFixtures";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

// The test runner has no app config, so the version row would have nothing to show.
jest.mock("expo-constants", () => {
  const actual = jest.requireActual("expo-constants").default;
  return { __esModule: true, default: { ...actual, expoConfig: { ...actual.expoConfig, version: "1.2.3" } } };
});

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const OPEN_ON_WEBSITE = "Open on the website";

// How iOS reads out a tab bar item, such as "Games, tab, 1 of 3".
function tabBar(title: string): RegExp {
  return new RegExp(`^${title}, tab, `);
}

describe("the public app", () => {
  it("opens straight on Games, with no sign-in, and asks only for the games", async () => {
    const sent = serve({ "GET /games": () => ({ status: 200, data: GAMES }) });
    await renderApp();

    expect(await screen.findByText("Counter-Strike 2")).toBeTruthy();
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(sent.map((request) => request.route)).toEqual(["GET /games"]);
  });

  it("has a tab for each public page of the website", async () => {
    serve({ "GET /games": () => ({ status: 200, data: GAMES }) });
    await renderApp();
    expect(await screen.findByText("Counter-Strike 2")).toBeTruthy();
    expect(TABS.filter((tab) => !screen.queryByRole("button", { name: tabBar(tab.title) })).map((tab) => tab.title)).toEqual([]);
  });

  it("sends Packages to the website until it has a screen", async () => {
    openURL.mockClear();
    await renderApp(PACKAGES_TAB.webPath);
    expect(await screen.findByRole("header", { name: PACKAGES_COMING.heading })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: OPEN_ON_WEBSITE }));
    expect(openURL).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${PACKAGES_TAB.webPath}`);
  });

  it("shows the app's version, and the theme choice above it, on More", async () => {
    await renderApp(`/${MORE_TAB.name}`);
    expect(await screen.findByRole("header", { name: "Theme" })).toBeTruthy();
    expect(screen.getByText("Version 1.2.3")).toBeTruthy();
  });

  it("opens every page in More on the website, except Support, which is a screen in the app", async () => {
    await renderApp(`/${MORE_TAB.name}`);
    const items = MORE_MENU.flatMap((group) => group.items);
    for (const item of items.filter((entry) => entry.webPath)) {
      openURL.mockClear();
      await fireEvent.press(await screen.findByRole("link", { name: item.description ? `${item.label}, ${item.description}` : item.label }));
      expect(openURL).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${item.webPath}`);
    }
    expect(items.filter((entry) => !entry.webPath).map((entry) => entry.label)).toEqual(["Support MyFreeApps"]);
  });

  it("opens Support MyFreeApps as a screen in the app, not the website", async () => {
    await renderApp(`/${MORE_TAB.name}`);
    openURL.mockClear();
    await fireEvent.press(await screen.findByRole("button", { name: "Support MyFreeApps" }));
    expect(await screen.findByRole("header", { name: "Please support MyFreeApps!" })).toBeTruthy();
    expect(openURL).not.toHaveBeenCalled();
  });
});
