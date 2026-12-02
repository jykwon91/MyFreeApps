import { describe, expect, it } from "vitest";
import type { Lineup } from "../types/game";
import { groupByZone } from "../utils/groupByZone";
import { compareLineups, compareZones } from "../utils/lineupOrdering";
import { makeLineup, utilityTypeRead, zoneRead } from "../testSupport/lineupFixtures";

interface Spec {
  id: string;
  zone?: string | null;
  zoneSlug?: string;
  util?: string | null;
  side?: Lineup["side"];
}

function lineup(spec: Spec): Lineup {
  return makeLineup({
    id: spec.id,
    side: spec.side === undefined ? "any" : spec.side,
    target_zone: spec.zone === null ? null : zoneRead(spec.zone ?? "Mid", spec.zoneSlug ?? "mid"),
    utility_type: spec.util ? utilityTypeRead(spec.util) : null,
  });
}

const ids = (lineups: Lineup[]): string[] => lineups.map((each) => each.id);

describe("compareZones", () => {
  it("orders A Site, B Site, Mid, then others alphabetically", () => {
    const sorted = ["Window", "Mid", "B Site", "Apps", "A Site"].sort(compareZones);
    expect(sorted).toEqual(["A Site", "B Site", "Mid", "Apps", "Window"]);
  });

  it("accepts hyphen and underscore prefixes, case-insensitively", () => {
    expect(compareZones("a-site long", "B_SITE")).toBeLessThan(0);
    expect(compareZones("Mid Doors", "b site")).toBeGreaterThan(0);
  });

  it("returns 0 for identical names", () => {
    expect(compareZones("Apps", "Apps")).toBe(0);
  });
});

describe("compareLineups", () => {
  it("orders by utility first", () => {
    const smoke = lineup({ id: "s", util: "smoke", side: "side_b" });
    const flash = lineup({ id: "f", util: "flash", side: "side_a" });
    expect(compareLineups(smoke, flash)).toBeLessThan(0);
    expect(compareLineups(flash, smoke)).toBeGreaterThan(0);
  });

  it("breaks utility ties by side: first, second, both", () => {
    const first = lineup({ id: "t", util: "smoke", side: "side_a" });
    const second = lineup({ id: "ct", util: "smoke", side: "side_b" });
    const both = lineup({ id: "b", util: "smoke", side: "any" });
    expect([both, second, first].sort(compareLineups).map((each) => each.id)).toEqual(["t", "ct", "b"]);
  });

  it("treats a null side as both and an unknown side last", () => {
    const none = lineup({ id: "n", util: "smoke", side: null });
    const both = lineup({ id: "a", util: "smoke", side: "any" });
    const odd = lineup({ id: "o", util: "smoke", side: "weird" as unknown as Lineup["side"] });
    expect(compareLineups(none, both)).toBe(0);
    expect(compareLineups(both, odd)).toBeLessThan(0);
  });

  it("sorts an unknown or missing utility last", () => {
    const smoke = lineup({ id: "s", util: "smoke" });
    expect(compareLineups(smoke, lineup({ id: "x", util: null }))).toBeLessThan(0);
    expect(compareLineups(smoke, lineup({ id: "y", util: "sonar" }))).toBeLessThan(0);
  });
});

describe("groupByZone", () => {
  it("returns an empty array for empty input", () => {
    expect(groupByZone([])).toEqual([]);
  });

  it("groups by zone name and orders the zones", () => {
    const groups = groupByZone([
      lineup({ id: "1", zone: "Window", zoneSlug: "window" }),
      lineup({ id: "2", zone: "B Site", zoneSlug: "b-site" }),
      lineup({ id: "3", zone: "A Site", zoneSlug: "a-site" }),
      lineup({ id: "4", zone: "B Site", zoneSlug: "b-site" }),
    ]);
    expect(groups.map((group) => group.zoneName)).toEqual(["A Site", "B Site", "Window"]);
    expect(groups.map((group) => group.zoneSlug)).toEqual(["a-site", "b-site", "window"]);
    expect(ids(groups[1].lineups).sort()).toEqual(["2", "4"]);
  });

  it("sorts lineups within a group by utility then side", () => {
    const [group] = groupByZone([
      lineup({ id: "flash-t", util: "flash", side: "side_a" }),
      lineup({ id: "smoke-any", util: "smoke", side: "any" }),
      lineup({ id: "smoke-t", util: "smoke", side: "side_a" }),
    ]);
    expect(ids(group.lineups)).toEqual(["smoke-t", "smoke-any", "flash-t"]);
  });

  it("keeps input order for fully tied lineups", () => {
    const [group] = groupByZone([
      lineup({ id: "a", util: "smoke", side: "side_a" }),
      lineup({ id: "b", util: "smoke", side: "side_a" }),
      lineup({ id: "c", util: "smoke", side: "side_a" }),
    ]);
    expect(ids(group.lineups)).toEqual(["a", "b", "c"]);
  });

  it("buckets lineups without a target zone under Unknown Zone", () => {
    const groups = groupByZone([lineup({ id: "1", zone: null })]);
    expect(groups).toHaveLength(1);
    expect(groups[0].zoneName).toBe("Unknown Zone");
    expect(groups[0].zoneSlug).toBe("unknown");
  });

  it("does not mutate the input array", () => {
    const input = [lineup({ id: "1", zone: "Window", zoneSlug: "window" }), lineup({ id: "2", zone: "A Site", zoneSlug: "a-site" })];
    groupByZone(input);
    expect(ids(input)).toEqual(["1", "2"]);
  });
});
