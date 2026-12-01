import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "@platform/core/store/baseApi";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { gamesApi } from "../store/gamesApi";
import { lineupPackagesApi } from "../store/lineupPackagesApi";
import { lineupsApi } from "../store/lineupsApi";

const sent: Array<{ url: string; method?: string; data?: unknown; params?: Record<string, unknown> }> = [];

vi.mock("@platform/core/store/baseQuery", () => ({
  axiosBaseQuery: async (args: (typeof sent)[number]) => {
    sent.push(args);
    return { data: [] };
  },
}));

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
}

beforeEach(() => {
  sent.length = 0;
});

describe("the lineup library endpoints", () => {
  it("inject into the shared baseApi, so tags and cache are one", () => {
    expect(lineupsApi.reducerPath).toBe(baseApi.reducerPath);
    expect(baseApi.endpoints).toHaveProperty("getLineups");
    expect(baseApi.endpoints).toHaveProperty("getGames");
    expect(baseApi.endpoints).toHaveProperty("getLineupPackages");
  });

  it("leaves blank lineup filters off the request", async () => {
    const store = makeStore();
    await store.dispatch(
      lineupsApi.endpoints.getLineups.initiate({ game_slug: "cs2", map_slug: "mirage", side: "", status: "accepted" }),
    );
    const { url, params } = sent[0];
    expect(url).toBe("/lineups");
    expect(params).toEqual({
      game_slug: "cs2",
      map_slug: "mirage",
      target_zone_slug: undefined,
      side: undefined,
      utility_type_slugs: undefined,
      agent_slugs: undefined,
      status: "accepted",
    });
  });

  it("keeps a zero confidence cap and the paging defaults on the pending queue", async () => {
    const store = makeStore();
    await store.dispatch(lineupsApi.endpoints.getPendingLineups.initiate({ confidence_max: 0 }));
    expect(sent[0].url).toBe("/lineups/pending");
    expect(sent[0].params).toMatchObject({ limit: 50, offset: 0, confidence_max: 0 });
  });

  it("passes a comma list of utilities through as one value", async () => {
    const store = makeStore();
    await store.dispatch(lineupsApi.endpoints.getLineups.initiate({ game_slug: "cs2", utility_type_slugs: "smoke,flash" }));
    expect(sent[0].params).toMatchObject({ game_slug: "cs2", utility_type_slugs: "smoke,flash" });
  });

  it("sends zone density's side and utility only when set", async () => {
    const store = makeStore();
    await store.dispatch(lineupsApi.endpoints.getZoneDensity.initiate({ game_slug: "cs2", map_slug: "mirage", side: "t", util: "" }));
    expect(sent[0].url).toBe("/games/cs2/maps/mirage/zone-density");
    expect(sent[0].params).toEqual({ side: "t", util: undefined });
  });

  it("asks for a map's maps and a package list by their own paths", async () => {
    const store = makeStore();
    await store.dispatch(gamesApi.endpoints.getMaps.initiate("valorant"));
    await store.dispatch(lineupPackagesApi.endpoints.getLineupPackages.initiate({ game_id: "g1" }));
    expect(sent.map((s) => s.url)).toEqual(["/games/valorant/maps", "/lineup-packages"]);
    expect(sent[1].params).toEqual({ game_id: "g1", map_id: undefined, side: undefined });
  });
});
