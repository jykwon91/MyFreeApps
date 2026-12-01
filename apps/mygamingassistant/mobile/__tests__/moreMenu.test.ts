/// <reference types="node" />
import fs from "fs";
import path from "path";
import { MORE_MENU, SUPPORT_MENU, WOW_FOREVER_MENU } from "../src/constants/moreMenu";

const REGISTRY = fs.readFileSync(path.join(__dirname, "..", "..", "frontend", "src", "games", "registry.ts"), "utf8");
const OVERVIEW = { path: "/wow-forever", category: "start", title: "Overview" };
const MENU_TITLE_PREFIX = "WoW Forever · ";

const CATEGORY_TITLES = new Map([...REGISTRY.matchAll(/\{ id: "(\w+)", title: "([^"]+)", iconName/g)].map((match) => [match[1], match[2]]));
const FEATURES = [...REGISTRY.matchAll(/path: "([^"]+)",\s*category: "(\w+)",\s*title: "([^"]+)"/g)].map((match) => ({
  path: match[1],
  category: match[2],
  title: match[3],
}));

describe("the More menu", () => {
  it("reads the website's registry", () => {
    expect(FEATURES.length).toBeGreaterThan(20);
    expect(CATEGORY_TITLES.size).toBe(7);
  });

  it("lists every WoW Forever page the website's menu does, in its groups and order", () => {
    const expected = [...CATEGORY_TITLES].map(([id, title]) => ({
      title: `${MENU_TITLE_PREFIX}${title}`,
      items: [...(id === OVERVIEW.category ? [OVERVIEW] : []), ...FEATURES.filter((feature) => feature.category === id)].map((feature) => ({
        label: feature.title,
        webPath: feature.path,
      })),
    }));
    expect(WOW_FOREVER_MENU).toEqual(expected);
  });

  it("ends with Support MyFreeApps", () => {
    expect(MORE_MENU[MORE_MENU.length - 1]).toBe(SUPPORT_MENU);
    expect(SUPPORT_MENU.items).toEqual([{ label: "Support MyFreeApps", webPath: "/support-myfreeapps" }]);
  });
});
