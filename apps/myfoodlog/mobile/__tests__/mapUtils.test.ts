import type { Place } from "@myfoodlog/api-client/types/place/place";
import { lightColors } from "@platform/mobile";
import { mapPinsOf } from "../src/utils/mapPinsOf";
import { pinColorOf } from "../src/utils/pinColorOf";
import { regionFor } from "../src/utils/regionFor";

function place(id: string, lat: number | null, lng: number | null, list_state: Place["list_state"] = null): Place {
  return { id, client_id: id, provider: "osm", provider_ref: null, name: id, address: null, cuisine: null, lat, lng, list_state, never_nudge: false, created_at: "x", updated_at: "x" };
}

describe("pin colours", () => {
  it("is green for go back, red for skip and grey for neither", () => {
    expect(pinColorOf("go_back", lightColors)).toBe(lightColors.chartPositive);
    expect(pinColorOf("skip", lightColors)).toBe(lightColors.chartNegative);
    expect(pinColorOf(null, lightColors)).toBe(lightColors.inputBorder);
    expect(new Set([lightColors.chartPositive, lightColors.chartNegative, lightColors.inputBorder]).size).toBe(3);
  });
});

describe("which places are pinned", () => {
  it("pins those with both coordinates, keeps their list state, and counts the rest", () => {
    const { pins, unmapped } = mapPinsOf([place("a", 1, 2, "go_back"), place("b", null, null), place("c", 3, 4)]);

    expect(pins).toEqual([
      { id: "a", name: "a", latitude: 1, longitude: 2, listState: "go_back" },
      { id: "c", name: "c", latitude: 3, longitude: 4, listState: null },
    ]);
    expect(unmapped).toBe(1);
  });
});

describe("the region a map opens on", () => {
  it("is none without pins", () => {
    expect(regionFor([])).toBeNull();
  });

  it("is centred on the pins with room round them", () => {
    const region = regionFor([
      { id: "a", name: "a", latitude: 10, longitude: 20, listState: null },
      { id: "b", name: "b", latitude: 12, longitude: 26, listState: null },
    ]);

    expect(region).toMatchObject({ latitude: 11, longitude: 23 });
    expect(region?.latitudeDelta).toBeCloseTo(2.8);
    expect(region?.longitudeDelta).toBeCloseTo(8.4);
  });

  it("never zooms closer than a few blocks, for one pin or pins on top of each other", () => {
    expect(regionFor([{ id: "a", name: "a", latitude: 10, longitude: 20, listState: null }])).toEqual({ latitude: 10, longitude: 20, latitudeDelta: 0.02, longitudeDelta: 0.02 });
  });
});
