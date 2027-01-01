import { describe, expect, it } from "vitest";
import { applyCascadeChange } from "../gameMapZoneUtilityCascade";

const FULL = {
  gameId: "g1",
  mapId: "m1",
  standZoneId: "s1",
  targetZoneId: "t1",
  utilityTypeId: "u1",
};

describe("applyCascadeChange", () => {
  it("resets map, zones and utility when the game changes", () => {
    expect(applyCascadeChange(FULL, "game", "g2")).toEqual({
      gameId: "g2",
      mapId: "",
      standZoneId: "",
      targetZoneId: "",
      utilityTypeId: "",
    });
  });

  it("resets both zones but keeps the utility when the map changes", () => {
    expect(applyCascadeChange(FULL, "map", "m2")).toEqual({
      gameId: "g1",
      mapId: "m2",
      standZoneId: "",
      targetZoneId: "",
      utilityTypeId: "u1",
    });
  });

  it.each([
    ["standZone", { standZoneId: "x" }],
    ["targetZone", { targetZoneId: "x" }],
    ["utility", { utilityTypeId: "x" }],
  ] as const)("changing %s touches nothing else", (field, patch) => {
    expect(applyCascadeChange(FULL, field, "x")).toEqual({ ...FULL, ...patch });
  });
});
