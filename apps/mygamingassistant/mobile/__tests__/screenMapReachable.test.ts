/// <reference types="node" />
import fs from "fs";
import path from "path";
import { listRouteFiles } from "@platform/mobile/test-support/listRouteFiles";
import type { ScreenMap } from "@platform/mobile/test-support/types/ScreenMap";
import { parse } from "yaml";
import { TABS } from "../src/constants/tabs";
import { APP_ROUTES } from "../test-support/renderApp";

const SCREEN_MAP = parse(fs.readFileSync(path.join(__dirname, "..", "screen-map.yaml"), "utf8")) as ScreenMap;
const ROUTES = Object.entries(SCREEN_MAP.routes);

describe("the app the tests render", () => {
  it("is every route file under app/, so no screen goes untested", () => {
    expect(Object.keys(APP_ROUTES).sort()).toEqual(listRouteFiles(path.join(__dirname, "..", "app")).sort());
  });

  it("has a route file for every tab", () => {
    expect(TABS.map((tab) => `(app)/(tabs)/${tab.name}`).filter((route) => !(route in APP_ROUTES))).toEqual([]);
  });
});

describe("screen-map.yaml", () => {
  it("gives every route exactly one of a screen or a reason it is not on the phone", () => {
    const unclear = ROUTES.filter(([, route]) => Number(Boolean(route.screen)) + Number(Boolean(route.not_on_mobile)) !== 1).map(
      ([route]) => route,
    );
    expect(unclear).toEqual([]);
  });

  it("names only screens the app opens", () => {
    const missing = ROUTES.flatMap(([route, { screen }]) => (screen && !(screen in APP_ROUTES) ? [route] : []));
    expect(missing).toEqual([]);
  });

  it("keeps the operator's pages off the phone, with the reason that there is no sign-in", () => {
    const operatorOnly = ["/login", "/sources", "/review", "/settings", "/security", "/lineups/new"];
    expect(operatorOnly.filter((route) => SCREEN_MAP.routes[route]?.not_on_mobile !== "Operator-only; the public app has no sign-in.")).toEqual([]);
  });
});
