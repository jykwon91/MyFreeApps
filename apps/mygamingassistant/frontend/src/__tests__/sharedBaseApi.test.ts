import { baseApi } from "@platform/ui";
import { describe, expect, it } from "vitest";
import "@mygamingassistant/api-client/store/gamesApi";
import "@mygamingassistant/api-client/store/lineupPackagesApi";
import "@mygamingassistant/api-client/store/lineupsApi";

// The web store registers only `baseApi`. The api-client's slices must inject into that same
// instance (via @platform/core), or their cache and tags would sit in a reducer the store lacks.
describe("api-client slices on the web store's baseApi", () => {
  it.each(["getGames", "getLineups", "getLineupPackages"])("%s is an endpoint of baseApi", (name) => {
    expect(baseApi.endpoints).toHaveProperty(name);
  });
});
