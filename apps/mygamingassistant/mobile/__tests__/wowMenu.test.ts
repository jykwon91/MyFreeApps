/// <reference types="node" />
import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import { GOAL_PLANNER_PATH } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import type { ScreenMap } from "@platform/mobile/test-support/types/ScreenMap";
import fs from "fs";
import path from "path";
import { parse } from "yaml";
import { WOW_FEATURE_ICONS } from "../src/constants/wowFeatureIcons";
import { phoneFeatureIconName } from "../src/utils/phoneFeatureIconName";
import { PHONE_TAGLINE_PAGES, PHONE_WOW_DESCRIPTIONS, PHONE_WOW_DETAIL_PAGES, PHONE_WOW_PAGES, PHONE_WOW_SUBPAGES, SERVER_STATUS_PAGE_PATH } from "../src/constants/wowMenu";
import { PROVENANCE_ICON } from "@mygamingassistant/api-client/wow/data/provenance/provenanceIcons";
import { WOW_SYMBOLS } from "../src/constants/wowSymbols";
import { APP_ROUTES } from "../test-support/renderApp";
import { phoneGameTagline, titlesTagline, wowTagline } from "../src/utils/phoneGameTagline";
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

  it("joins the titles on the Games tab, with 'and more' only when there are more pages", () => {
    expect(titlesTagline(["One"], false)).toBe("One");
    expect(titlesTagline(["One", "Two", "Three"], true)).toBe("One, Two, Three & more");
  });

  it("names a fixed list of core pages, so a page added to the menu never changes the headline", () => {
    const core = [...PHONE_TAGLINE_PAGES];
    expect(wowTagline()).toBe("Your character, Spellbook, Classes & more");
    // Library and Rares sit before Spellbook and Classes in the website's order: neither displaces them.
    expect(wowTagline(new Set([...core, "/wow-forever/library", "/wow-forever/rares"]))).toBe("Your character, Spellbook, Classes & more");
    expect(wowTagline(new Set(core))).toBe("Your character, Spellbook, Classes");
  });

  it("names only the core pages the phone has built, in the list's order", () => {
    expect(wowTagline(new Set(["/wow-forever/classes", "/wow-forever/character"]))).toBe("Your character, Classes");
    expect(wowTagline(new Set(["/wow-forever/classes", "/wow-forever/library"]))).toBe("Classes & more");
  });

  it("only lists pages the registry has and the phone has built", () => {
    const paths = new Set(FEATURES.map((feature) => feature.path));
    expect(PHONE_TAGLINE_PAGES.filter((path) => !paths.has(path))).toEqual([]);
    expect(PHONE_TAGLINE_PAGES.filter((path) => !PHONE_WOW_PAGES.has(path))).toEqual([]);
  });

  it("gives WoW's page titles to WoW Forever only", () => {
    expect(phoneGameTagline({ slug: WOW_FOREVER_SLUG, kind: "companion" })).toBe("Your character, Spellbook, Classes & more");
    expect(phoneGameTagline({ slug: "cs2", kind: "lineups" })).toBe("Utility lineups by map");
    expect(phoneGameTagline({ slug: "farm-valley", kind: "companion" })).toBe("");
  });
});

/** The website routes written as a constant, not a literal path, which screen-map.yaml keys by the constant's name. */
const CONSTANT_KEYED_ROUTES: Record<string, string> = { [GUILD_PAGE_PATH]: "GUILD_PAGE_PATH", [GOAL_PLANNER_PATH]: "GOAL_PLANNER_PATH" };

describe("adding a WoW page to the app", () => {
  it("every page in the menu has a route file and a screen in screen-map.yaml", () => {
    const wrong = [...PHONE_WOW_PAGES].filter((page) => {
      const hasChildren = PHONE_WOW_DETAIL_PAGES.has(page) || [...PHONE_WOW_SUBPAGES].some((sub) => sub.startsWith(`${page}/`));
      const route = hasChildren ? `(app)${page}/index` : `(app)${page}`;
      return !(route in APP_ROUTES) || (SCREEN_MAP.routes[page] ?? SCREEN_MAP.routes[CONSTANT_KEYED_ROUTES[page] ?? page])?.screen !== route;
    });
    expect(wrong).toEqual([]);
  });

  it.each([...PHONE_WOW_SUBPAGES])("%s is a page the phone has outside the menu, with a route file and a screen", (page) => {
    expect(PHONE_WOW_PAGES.has(page as never)).toBe(false);
    expect(`(app)${page}` in APP_ROUTES).toBe(true);
    expect((SCREEN_MAP.routes[page] ?? SCREEN_MAP.routes[CONSTANT_KEYED_ROUTES[page] ?? page])?.screen).toBe(`(app)${page}`);
  });

  it("every registry page with a screen in screen-map.yaml is in the menu", () => {
    const screenOf = (path: string) => (SCREEN_MAP.routes[path] ?? SCREEN_MAP.routes[CONSTANT_KEYED_ROUTES[path] ?? path])?.screen;
    // A subpage has a screen and is not in the menu on purpose: it is opened from another page (the guild, from a character's guild badge).
    const missing = FEATURES.filter((feature) => screenOf(feature.path) && !PHONE_WOW_PAGES.has(feature.path) && !PHONE_WOW_SUBPAGES.has(feature.path)).map((feature) => feature.path);
    expect(missing).toEqual([]);
  });

  it("every page in the menu is a registry page, and has a picture", () => {
    const features = builtWowSections().flatMap((section) => section.features);
    expect(features).toHaveLength(PHONE_WOW_PAGES.size);
    expect(features.filter((feature) => !WOW_FEATURE_ICONS[phoneFeatureIconName(feature)]).map((feature) => phoneFeatureIconName(feature))).toEqual([]);
  });

  it("no two pages in the menu share a picture", () => {
    const names = builtWowSections().flatMap((section) => section.features.map(phoneFeatureIconName));
    expect(names.filter((name, at) => names.indexOf(name) !== at)).toEqual([]);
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
    expect(lines.filter((line) => /spellbook|world map|all in one place/i.test(line))).toEqual([]);
  });

  it("every source tag has its picture", () => {
    expect(Object.values(PROVENANCE_ICON).filter((name) => !WOW_SYMBOLS[name])).toEqual([]);
  });
});
