import { MORE_MENU, SUPPORT_MENU } from "../src/constants/moreMenu";

describe("the More menu", () => {
  it("is Support MyFreeApps alone, its own screen in the app and never the website", () => {
    expect(MORE_MENU).toEqual([SUPPORT_MENU]);
    expect(SUPPORT_MENU.items).toEqual([{ label: "Support MyFreeApps", screen: "/support-myfreeapps" }]);
  });

  it("has a screen of the app behind every row", () => {
    expect(MORE_MENU.flatMap((group) => group.items).filter((item) => !item.screen)).toEqual([]);
  });
});
