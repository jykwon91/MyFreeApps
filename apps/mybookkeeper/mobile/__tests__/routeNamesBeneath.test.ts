import type { NavigationState } from "expo-router/react-navigation";
import { routeNamesBeneath } from "../src/features/legal/routeNamesBeneath";
import { routeUnderneath } from "../src/features/legal/routeUnderneath";

const STATE = {
  routes: [
    { key: "a", name: "(tabs)" },
    { key: "b", name: "privacy" },
    { key: "c", name: "terms" },
  ],
} as NavigationState;

describe("the routes beneath a screen in a stack", () => {
  it("lists those under it, the first at the bottom", () => {
    expect(routeNamesBeneath(STATE, "c")).toEqual(["(tabs)", "privacy"]);
    expect(routeUnderneath(STATE, "c")).toBe("privacy");
  });

  it("has none under the first route", () => {
    expect(routeNamesBeneath(STATE, "a")).toEqual([]);
    expect(routeUnderneath(STATE, "a")).toBeUndefined();
  });

  it("has none for a route that isn't in the stack", () => {
    expect(routeNamesBeneath(STATE, "missing")).toEqual([]);
    expect(routeUnderneath(STATE, "missing")).toBeUndefined();
  });
});
