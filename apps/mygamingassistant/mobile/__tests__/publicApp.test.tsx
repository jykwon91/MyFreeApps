import { serve } from "@platform/mobile/test-support/fakeServer";
import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { WEB_BASE_URL } from "../src/constants/api";
import { MORE_MENU } from "../src/constants/moreMenu";
import { GAMES_TAB, MORE_TAB, PACKAGES_TAB, TABS } from "../src/constants/tabs";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const OPEN_ON_WEBSITE = "Open on the website";

// How iOS reads out a tab bar item, such as "Games, tab, 1 of 3".
function tabBar(title: string): RegExp {
  return new RegExp(`^${title}, tab, `);
}

describe("the public app", () => {
  it("opens straight on Games, with no sign-in, and asks the server for nothing", async () => {
    const sent = serve({});
    await renderApp();

    expect(await screen.findByRole("header", { name: GAMES_TAB.title })).toBeTruthy();
    expect(screen.queryByText(/sign in/i)).toBeNull();
    expect(sent).toEqual([]);
  });

  it("has a tab for each public page of the website", async () => {
    await renderApp();
    expect(await screen.findByRole("header", { name: GAMES_TAB.title })).toBeTruthy();
    expect(TABS.filter((tab) => !screen.queryByRole("button", { name: tabBar(tab.title) })).map((tab) => tab.title)).toEqual([]);
  });

  it("sends Games to the website until it has a screen", async () => {
    openURL.mockClear();
    await renderApp();
    await fireEvent.press(await screen.findByRole("button", { name: OPEN_ON_WEBSITE }));
    expect(openURL).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${GAMES_TAB.webPath}`);
  });

  it("sends Packages to the website until it has a screen", async () => {
    openURL.mockClear();
    await renderApp(PACKAGES_TAB.webPath);
    expect(await screen.findByRole("header", { name: PACKAGES_TAB.title })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: OPEN_ON_WEBSITE }));
    expect(openURL).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${PACKAGES_TAB.webPath}`);
  });

  it("opens every page in More on the website", async () => {
    await renderApp(`/${MORE_TAB.name}`);
    for (const item of MORE_MENU.flatMap((group) => group.items)) {
      openURL.mockClear();
      await fireEvent.press(await screen.findByRole("link", { name: item.label }));
      expect(openURL).toHaveBeenLastCalledWith(`${WEB_BASE_URL}${item.webPath}`);
    }
  });
});
