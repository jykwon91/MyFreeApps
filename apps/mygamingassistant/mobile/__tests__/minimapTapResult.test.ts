import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { MINIMAP_PIN } from "../src/constants/minimap";
import { minimapFrame } from "../src/utils/minimapFrame";
import { buildPins, clusterPins } from "../src/utils/minimapPins";
import { minimapTapResult } from "../src/utils/minimapTapResult";
import { polygonContains } from "../src/utils/polygonContains";
import { pictureToScreen, screenToPicture, zoomAbout } from "../src/utils/worldMapScreen";
import { A_SITE, BOTH_ENDS, B_SITE, NEIGHBOUR, STAND_ONLY } from "../test-support/minimapFixtures";

const frame = minimapFrame(360, 500);
const zones = [A_SITE, B_SITE];
const clustersFor = (lineups: Parameters<typeof buildPins>[0], gap = 0.05) => clusterPins(buildPins(lineups, "both"), gap);
const onScreen = (x: number, y: number) => pictureToScreen(frame, FULL_VIEW, x, y);

describe("the pin's reach", () => {
  it("is half a touch target, as the world map's", () => {
    expect(MINIMAP_PIN.hitRadius).toBe(MIN_TOUCH_TARGET / 2);
  });

  it("takes a tap at the edge of it, and not one beyond", () => {
    const clusters = clustersFor([STAND_ONLY]);
    const pin = onScreen(0.5, 0.5);
    const inside = { x: pin.x + MINIMAP_PIN.hitRadius, y: pin.y };
    const outside = { x: pin.x + MINIMAP_PIN.hitRadius + 1, y: pin.y };
    expect(minimapTapResult(clusters, zones, frame, FULL_VIEW, inside)).toEqual({ kind: "pin", lineupId: STAND_ONLY.id });
    expect(minimapTapResult(clusters, zones, frame, FULL_VIEW, outside).kind).toBe("none");
  });
});

describe("a tap on the minimap", () => {
  it("lands on the nearest pin when two are within reach", () => {
    const clusters = clustersFor([BOTH_ENDS, { ...BOTH_ENDS, id: "near", effective_stand_x: 0.2, effective_stand_y: 0.8, effective_target_x: 0.7 + 10 / 360, effective_target_y: 0.2 }], 0.001);
    const target = onScreen(0.7, 0.2);
    const result = minimapTapResult(clusters, zones, frame, FULL_VIEW, { x: target.x + 2, y: target.y });
    expect(result).toEqual({ kind: "pin", lineupId: BOTH_ENDS.id });
  });

  it("opens a badge's list, not a lineup, where pins are one cluster", () => {
    const clusters = clustersFor([BOTH_ENDS, NEIGHBOUR]);
    const result = minimapTapResult(clusters, zones, frame, FULL_VIEW, onScreen(0.2, 0.8));
    expect(result.kind).toBe("cluster");
    expect(result.kind === "cluster" && result.pins.map((pin) => pin.lineupId).sort()).toEqual([BOTH_ENDS.id, NEIGHBOUR.id].sort());
  });

  it("lands on the zone under it when no pin is in reach", () => {
    expect(minimapTapResult([], zones, frame, FULL_VIEW, onScreen(0.75, 0.25))).toEqual({ kind: "zone", zone: A_SITE });
    expect(minimapTapResult([], zones, frame, FULL_VIEW, onScreen(0.25, 0.75))).toEqual({ kind: "zone", zone: B_SITE });
  });

  it("prefers a pin over the zone it is in", () => {
    const clusters = clustersFor([BOTH_ENDS]);
    expect(minimapTapResult(clusters, zones, frame, FULL_VIEW, onScreen(0.7, 0.2)).kind).toBe("pin");
  });

  it("lands on the zone drawn on top where two overlap, which is the last one listed", () => {
    const overlapping = { ...B_SITE, polygon_points: A_SITE.polygon_points };
    expect(minimapTapResult([], [A_SITE, overlapping], frame, FULL_VIEW, onScreen(0.75, 0.25))).toEqual({ kind: "zone", zone: overlapping });
    expect(minimapTapResult([], [overlapping, A_SITE], frame, FULL_VIEW, onScreen(0.75, 0.25))).toEqual({ kind: "zone", zone: A_SITE });
  });

  it("lands on the zone beneath where a concave outline on top has its notch", () => {
    const below = { ...B_SITE, polygon_points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] };
    const notched = {
      ...A_SITE,
      polygon_points: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.6, y: 0.9 }, { x: 0.6, y: 0.4 }, { x: 0.4, y: 0.4 }, { x: 0.4, y: 0.9 }, { x: 0.1, y: 0.9 }],
    };
    expect(minimapTapResult([], [below, notched], frame, FULL_VIEW, onScreen(0.2, 0.5))).toEqual({ kind: "zone", zone: notched });
    expect(minimapTapResult([], [below, notched], frame, FULL_VIEW, onScreen(0.5, 0.7))).toEqual({ kind: "zone", zone: below });
  });

  it("opens the lineup, not a badge, where its stand and target pins share one spot", () => {
    const sameSpot = { ...STAND_ONLY, effective_target_x: STAND_ONLY.effective_stand_x, effective_target_y: STAND_ONLY.effective_stand_y };
    const clusters = clustersFor([sameSpot]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].pins).toHaveLength(2);
    expect(minimapTapResult(clusters, zones, frame, FULL_VIEW, onScreen(0.5, 0.5))).toEqual({ kind: "pin", lineupId: sameSpot.id });
  });

  it("lands on nothing on bare ground, or beside the picture", () => {
    expect(minimapTapResult([], zones, frame, FULL_VIEW, onScreen(0.5, 0.5)).kind).toBe("none");
    expect(minimapTapResult([], zones, frame, FULL_VIEW, { x: 5, y: 5 }).kind).toBe("none");
  });

  it("reads the spot after zooming, where the pin has moved to", () => {
    const clusters = clustersFor([STAND_ONLY]);
    const zoomed = zoomAbout(frame, FULL_VIEW, 2, { x: 60, y: 150 }, 4);
    const pin = pictureToScreen(frame, zoomed, 0.5, 0.5);
    expect(minimapTapResult(clusters, zones, frame, zoomed, pin)).toEqual({ kind: "pin", lineupId: STAND_ONLY.id });
    expect(minimapTapResult(clusters, zones, frame, zoomed, onScreen(0.5, 0.5)).kind).not.toBe("pin");
  });
});

describe("the picture and the screen", () => {
  it("convert back and forth", () => {
    const view = zoomAbout(frame, FULL_VIEW, 2.5, { x: 100, y: 200 }, 4);
    const there = pictureToScreen(frame, view, 0.3, 0.6);
    const back = screenToPicture(frame, view, there);
    expect(back.x).toBeCloseTo(0.3);
    expect(back.y).toBeCloseTo(0.6);
  });
});

describe("a zone's outline", () => {
  const triangle = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ];
  it("holds the points inside it, and not the ones outside", () => {
    expect(polygonContains(triangle, { x: 0.2, y: 0.2 })).toBe(true);
    expect(polygonContains(triangle, { x: 0.8, y: 0.8 })).toBe(false);
  });
  it("holds nothing when it has fewer than three corners", () => {
    expect(polygonContains(triangle.slice(0, 2), { x: 0.2, y: 0.1 })).toBe(false);
    expect(polygonContains([], { x: 0, y: 0 })).toBe(false);
  });
});
