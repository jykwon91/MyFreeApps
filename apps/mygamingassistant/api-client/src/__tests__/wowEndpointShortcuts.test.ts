import { describe, expect, it } from "vitest";
import { DIRECTIONS_COPY } from "../wow/data/worldMap/directionsCopy";
import { CHOOSE_ON_MAP_SHORTCUT, endpointShortcuts } from "../wow/worldMap/endpointShortcuts";
import { MY_LOCATION, PICK_TARGET } from "../wow/worldMap/trip";

describe("the picks above a directions box's matches", () => {
  it("offers the start Your location, when one is saved, then Choose on map saying what a click does", () => {
    expect(endpointShortcuts(PICK_TARGET.start, "Near Goldshire", DIRECTIONS_COPY.clickPrompts)).toEqual([
      { id: MY_LOCATION, primary: DIRECTIONS_COPY.yourLocation, secondary: "Near Goldshire" },
      { id: CHOOSE_ON_MAP_SHORTCUT, primary: DIRECTIONS_COPY.chooseOnMap, secondary: DIRECTIONS_COPY.clickPrompts.start },
    ]);
  });

  it("offers the start only Choose on map when no location is saved", () => {
    expect(endpointShortcuts(PICK_TARGET.start, null, DIRECTIONS_COPY.clickPrompts).map((s) => s.id)).toEqual([CHOOSE_ON_MAP_SHORTCUT]);
  });

  it("offers the destination only Choose on map, whatever location is saved", () => {
    expect(endpointShortcuts(PICK_TARGET.destination, "Near Goldshire", DIRECTIONS_COPY.clickPrompts)).toEqual([
      { id: CHOOSE_ON_MAP_SHORTCUT, primary: DIRECTIONS_COPY.chooseOnMap, secondary: DIRECTIONS_COPY.clickPrompts.destination },
    ]);
  });

  it("keeps the website's words: a click, for each end", () => {
    expect(DIRECTIONS_COPY.clickPrompts).toEqual({ start: "Click where you're starting", destination: "Click where you're going" });
  });

  it("says what the screen's own pointer does", () => {
    const taps = { start: "Tap start", destination: "Tap end" };
    expect(endpointShortcuts(PICK_TARGET.destination, null, taps)[0].secondary).toBe("Tap end");
  });
});
