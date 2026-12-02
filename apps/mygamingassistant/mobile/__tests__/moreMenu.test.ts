import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { DESCRIBED_PAGES } from "../src/constants/companionMenu";
import { MORE_MENU, SUPPORT_MENU, WOW_FOREVER_MENU } from "../src/constants/moreMenu";

const WOW = COMPANION_GAMES[WOW_FOREVER_SLUG];

describe("the More menu", () => {
  it("lists every page of the website's WoW Forever menu, plus its Overview", () => {
    const paths = WOW_FOREVER_MENU.flatMap((group) => group.items).map((item) => item.webPath);
    expect(paths.sort()).toEqual([WOW.landingPath, ...WOW.features.map((feature) => feature.path)].sort());
  });

  it("only describes pages the website's registry has", () => {
    const paths: readonly string[] = WOW.features.map((feature) => feature.path);
    expect(DESCRIBED_PAGES.filter((path) => !paths.includes(path))).toEqual([]);
  });

  it("ends with Support MyFreeApps", () => {
    expect(MORE_MENU[MORE_MENU.length - 1]).toBe(SUPPORT_MENU);
    // Its own screen in the app, never the website.
    expect(SUPPORT_MENU.items).toEqual([{ label: "Support MyFreeApps", screen: "/support-myfreeapps" }]);
  });
});
