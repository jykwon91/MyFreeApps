import { NO_FILTERS } from "../src/utils/mapFilters";
import { parseFilterParams, toRouteParams } from "../src/utils/filterParams";

describe("parseFilterParams", () => {
  it("reads the website's own names", () => {
    expect(parseFilterParams({ side: "side_b", util: "smoke,flash", zone: "a-site", agent: "sova" })).toEqual({
      side: "side_b",
      utilities: ["smoke", "flash"],
      zone: "a-site",
      agent: "sova",
    });
  });

  it("reads nothing as no filters", () => {
    expect(parseFilterParams({ side: undefined, util: undefined, zone: undefined, agent: undefined })).toEqual(NO_FILTERS);
  });

  it("ignores a side that isn't one, and anything that isn't a slug", () => {
    const parsed = parseFilterParams({ side: "left", util: "smoke,,<script>,smoke", zone: "../etc", agent: "a b" });
    expect(parsed).toEqual({ side: "any", utilities: ["smoke"], zone: null, agent: "" });
  });

  it("takes the first of a repeated param", () => {
    expect(parseFilterParams({ side: ["side_a", "side_b"], util: undefined, zone: ["mid", "a-site"], agent: undefined })).toMatchObject({ side: "side_a", zone: "mid" });
  });
});

describe("toRouteParams", () => {
  it("leaves out every filter that is off, so it leaves the address", () => {
    expect(toRouteParams(NO_FILTERS)).toEqual({ side: undefined, util: undefined, zone: undefined, agent: undefined });
  });

  it("round-trips what is on", () => {
    const filters = { side: "side_a" as const, utilities: ["smoke", "flash"], zone: "mid", agent: "" };
    expect(toRouteParams(filters)).toEqual({ side: "side_a", util: "smoke,flash", zone: "mid", agent: undefined });
    expect(parseFilterParams(toRouteParams(filters))).toEqual(filters);
  });
});
