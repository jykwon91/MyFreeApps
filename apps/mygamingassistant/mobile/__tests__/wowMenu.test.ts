/// <reference types="node" />
import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import type { ScreenMap } from "@platform/mobile/test-support/types/ScreenMap";
import fs from "fs";
import path from "path";
import { parse } from "yaml";
import { WOW_FEATURE_ICONS } from "../src/constants/wowFeatureIcons";
import { PHONE_WOW_DESCRIPTIONS, PHONE_WOW_DETAIL_PAGES, PHONE_WOW_PAGES, SERVER_STATUS_PAGE_PATH } from "../src/constants/wowMenu";
import { PROVENANCE_ICON } from "@mygamingassistant/api-client/wow/data/provenance/provenanceIcons";
import { WOW_SYMBOLS } from "../src/constants/wowSymbols";
import { APP_ROUTES } from "../test-support/renderApp";
import { phoneGameTagline, titlesTagline } from "../src/utils/phoneGameTagline";
import { builtWowSections, hasUnbuiltWowPages } from "../src/utils/wowMenu";

const SCREEN_MAP = parse(fs.readFileSync(path.join(__dirname, "..", "screen-map.yaml"), "utf8")) as ScreenMap;
const FEATURES = COMPANION_GAMES[WOW_FOREVER_SLUG].features;
/** About what two lines of a menu row hold on a narrow phone. */
const MENU_LINE_MAX = 55;

describe("the WoW menu's pages", () => {
  it("keeps the registry's order, under its headings, leaving out empty ones", () => {
    const sections = builtWowSections(new Set(["/wow-forever/changes", "/wow-forever/map", "/wow-forever/server-status"]));
    expect(sections.map((section) => [section.category.title, section.features.map((feature) => feature.title)])).toEqual([
      ["Start here", ["World Map"]],
      ["Realm", ["Server status", "Changes vs Classic"]],
    ]);
  });

  it("knows whether the website has pages the app doesn't", () => {
    expect(hasUnbuiltWowPages()).toBe(true);
    expect(hasUnbuiltWowPages(new Set(FEATURES.map((feature) => feature.path)))).toBe(false);
  });

  it("names the first three titles on the Games tab, then says there are more", () => {
    expect(titlesTagline(["One"])).toBe("One");
    expect(titlesTagline(["One", "Two", "Three"])).toBe("One, Two, Three");
    expect(titlesTagline(["One", "Two", "Three", "Four"])).toBe("One, Two, Three & more");
  });

  it("gives WoW's page titles to WoW Forever only", () => {
    expect(phoneGameTagline({ slug: WOW_FOREVER_SLUG, kind: "companion" })).toBe("Your character, Library books, Spellbook & more");
    expect(phoneGameTagline({ slug: "cs2", kind: "lineups" })).toBe("Utility lineups by map");
    expect(phoneGameTagline({ slug: "farm-valley", kind: "companion" })).toBe("");
  });
});

describe("adding a WoW page to the app", () => {
  it("every page in the menu has a route file and a screen in screen-map.yaml", () => {
    const wrong = [...PHONE_WOW_PAGES].filter((page) => {
      const route = PHONE_WOW_DETAIL_PAGES.has(page) ? `(app)${page}/index` : `(app)${page}`;
      return !(route in APP_ROUTES) || SCREEN_MAP.routes[page]?.screen !== route;
    });
    expect(wrong).toEqual([]);
  });

  it("every registry page with a screen in screen-map.yaml is in the menu", () => {
    const missing = FEATURES.filter((feature) => SCREEN_MAP.routes[feature.path]?.screen && !PHONE_WOW_PAGES.has(feature.path)).map((feature) => feature.path);
    expect(missing).toEqual([]);
  });

  it("every page in the menu is a registry page, and has a picture", () => {
    const features = builtWowSections().flatMap((section) => section.features);
    expect(features).toHaveLength(PHONE_WOW_PAGES.size);
    expect(features.filter((feature) => !WOW_FEATURE_ICONS[feature.iconName]).map((feature) => feature.iconName)).toEqual([]);
  });

  it.each([...PHONE_WOW_DETAIL_PAGES])("%s is in the menu, and has a page per entry with a route file and a screen", (page) => {
    expect(PHONE_WOW_PAGES.has(page)).toBe(true);
    const entries = Object.keys(APP_ROUTES).filter((route) => route.startsWith(`(app)${page}/[`));
    expect(entries).toHaveLength(1);
    const param = entries[0].slice(entries[0].indexOf("[") + 1, -1);
    expect(SCREEN_MAP.routes[`${page}/:${param}`]?.screen).toBe(entries[0]);
  });

  it("every page's menu line fits its two lines and names nothing the app doesn't have", () => {
    const lines = [...PHONE_WOW_PAGES]
      .filter((page) => page !== SERVER_STATUS_PAGE_PATH)
      .map((page) => PHONE_WOW_DESCRIPTIONS[page] ?? "");
    expect(lines.filter((line) => line.length === 0 || line.length > MENU_LINE_MAX)).toEqual([]);
    expect(lines.filter((line) => /spellbook|talent|world map|all in one place/i.test(line))).toEqual([]);
  });

  it("every source tag has its picture", () => {
    expect(Object.values(PROVENANCE_ICON).filter((name) => !WOW_SYMBOLS[name])).toEqual([]);
  });
});
