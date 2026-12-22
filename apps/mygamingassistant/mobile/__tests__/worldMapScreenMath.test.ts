import { FOCUS_SCALE, MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import { CLUSTER_DISTANCE } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import { clampViewport, FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { isWorkletFunction } from "react-native-worklets";
import { MAP_CANVAS } from "../src/constants/wowMap";
import {
  artToScreen,
  clampView,
  clusterScale,
  doubleTapView,
  focusView,
  isAtFit,
  isAtMaxZoom,
  mapFrame,
  nearestTarget,
  panBy,
  pictureTransform,
  pointsPerArtPixel,
  screenToPicture,
  zoomAbout,
  zoomAboutCentre,
} from "../src/utils/worldMapScreen";

const MAX = 4;
// A phone's map area: wider than tall, but narrower than the picture's 3:2, so the picture fits by its width.
const frame = mapFrame(375, 500);
const close = (n: number) => expect.closeTo(n, 6);

describe("the phone map's touch math", () => {
  it("runs on the UI thread with the fingers: what a pan and a pinch use is a worklet", () => {
    for (const fn of [panBy, zoomAbout, clampView, clampViewport, pictureTransform, screenToPicture]) expect(isWorkletFunction(fn)).toBe(true);
  });

  it("fits the whole picture in the canvas, by whichever side runs out first", () => {
    expect(frame).toEqual({ width: 375, height: 500, frameWidth: 375, frameHeight: close((375 * MAP_H) / MAP_W), obscuredBottom: 0 });
    const wide = mapFrame(900, 300);
    expect(wide.frameHeight).toBe(300);
    expect(wide.frameWidth).toBeCloseTo((300 * MAP_W) / MAP_H);
  });

  it("finds the picture point under a finger, and back again", () => {
    expect(screenToPicture(frame, FULL_VIEW, { x: 187.5, y: 250 })).toEqual({ x: close(0.5), y: close(0.5) });
    const view = { scale: 2, centerX: 0.3, centerY: 0.6 };
    const at = artToScreen(frame, view, 0.3 * MAP_W, 0.6 * MAP_H);
    expect(at).toEqual({ x: close(187.5), y: close(250) });
    expect(screenToPicture(frame, view, { x: 10, y: 400 })).toEqual(
      expect.objectContaining({ x: close(0.3 + (10 - 187.5) / (375 * 2)), y: close(0.6 + (400 - 250) / (frame.frameHeight * 2)) }),
    );
  });

  it("zooms about the fingers: the picture point under them stays put", () => {
    const at = { x: 100, y: 300 };
    const before = screenToPicture(frame, FULL_VIEW, at);
    const zoomed = zoomAbout(frame, FULL_VIEW, 2, at, MAX);
    expect(zoomed.scale).toBe(2);
    expect(screenToPicture(frame, zoomed, at)).toEqual({ x: close(before.x), y: close(before.y) });
  });

  it("keeps the zoom between the whole map and the deepest, and the picture on screen", () => {
    expect(zoomAbout(frame, FULL_VIEW, 0.5, { x: 50, y: 50 }, MAX)).toEqual(FULL_VIEW);
    expect(zoomAbout(frame, { scale: 3, centerX: 0.5, centerY: 0.5 }, 10, { x: 187.5, y: 250 }, MAX).scale).toBe(MAX);
    expect(zoomAboutCentre(frame, { scale: 3, centerX: 0.2, centerY: 0.5 }, 2, MAX)).toMatchObject({ scale: MAX });
    expect(zoomAboutCentre(frame, FULL_VIEW, 0.5, MAX)).toEqual(FULL_VIEW);
  });

  it("moves with a drag, but never past the picture's edge", () => {
    const view = { scale: 2, centerX: 0.5, centerY: 0.5 };
    const moved = panBy(frame, view, -75, 0, MAX);
    expect(moved.centerX).toBeCloseTo(0.5 + 75 / (375 * 2));
    expect(panBy(frame, view, 10_000, 10_000, MAX)).toEqual(expect.objectContaining({ centerX: close(0.25) }));
    expect(panBy(frame, FULL_VIEW, 100, 100, MAX)).toEqual(FULL_VIEW);
  });

  it("double-taps twice as close about the tap, and from the deepest zoom back to the whole map", () => {
    expect(doubleTapView(frame, FULL_VIEW, { x: 187.5, y: 250 }, 2, MAX)).toEqual({ scale: 2, centerX: close(0.5), centerY: close(0.5) });
    expect(doubleTapView(frame, { scale: MAX, centerX: 0.4, centerY: 0.4 }, { x: 10, y: 10 }, 2, MAX)).toEqual(FULL_VIEW);
  });

  it("moves and scales the fitted picture about its centre to show a view", () => {
    expect(pictureTransform(frame, FULL_VIEW)).toEqual({ translateX: 0, translateY: 0, scale: 1 });
    expect(pictureTransform(frame, { scale: 2, centerX: 0.25, centerY: 0.5 })).toEqual({ translateX: close(375 * 2 * 0.25), translateY: 0, scale: 2 });
  });

  it("clusters pins closer than the spacing on the screen at any zoom", () => {
    const perPixel = pointsPerArtPixel(frame, FULL_VIEW);
    // 44 points apart on the screen is CLUSTER_DISTANCE apart on the website's scale.
    expect(clusterScale(frame, FULL_VIEW, 44) * (44 / perPixel)).toBeCloseTo(CLUSTER_DISTANCE);
    expect(clusterScale(frame, { scale: 2, centerX: 0.5, centerY: 0.5 }, 44)).toBeCloseTo(2 * clusterScale(frame, FULL_VIEW, 44));
  });

  it("picks the nearest pin within reach of a tap, and none beyond it", () => {
    const pins = [
      { id: "a", px: MAP_W / 2, py: MAP_H / 2 },
      { id: "b", px: MAP_W / 2 + 20, py: MAP_H / 2 },
    ];
    expect(nearestTarget(pins, frame, FULL_VIEW, { x: 187.5 + 1, y: 250 }, 22)?.id).toBe("a");
    expect(nearestTarget(pins, frame, FULL_VIEW, { x: 187.5 + 7, y: 250 }, 22)?.id).toBe("b");
    expect(nearestTarget(pins, frame, FULL_VIEW, { x: 187.5, y: 300 }, 22)).toBeNull();
  });

  it("knows the zoom's limits, for the buttons", () => {
    expect(isAtFit(FULL_VIEW)).toBe(true);
    expect(isAtMaxZoom({ scale: MAX, centerX: 0.5, centerY: 0.5 }, MAX)).toBe(true);
    expect(isAtMaxZoom({ scale: 2, centerX: 0.5, centerY: 0.5 }, MAX)).toBe(false);
  });

  describe("with the picked place's card over the bottom", () => {
    const CARD = 230;
    const covered = mapFrame(375, 500, CARD);
    const above = 500 - CARD;
    /** Where a picture point (0..1 down) is on the canvas in a view. */
    const downAt = (view: { scale: number; centerX: number; centerY: number }, y: number) => artToScreen(covered, view, 0, y * MAP_H).y;

    it("puts a picked place in the middle of what's above the card", () => {
      const view = focusView(covered, { x: 0.5, y: 0.5, scale: FOCUS_SCALE }, MAX);
      expect(downAt(view, 0.5)).toBeCloseTo(above / 2);
    });

    it("keeps a place at the picture's bottom or top edge above the card, with room for its ring and name", () => {
      const room = MAP_CANVAS.selectedRingRadius + MAP_CANVAS.pinNameGap + MAP_CANVAS.pinNameSize;
      for (const scale of [1, 2, FOCUS_SCALE, MAX]) {
        for (const y of [0, 0.14, 0.5, 0.86, 1]) {
          const at = downAt(focusView(covered, { x: 0.5, y, scale }, MAX), y);
          expect({ scale, y, below: at + MAP_CANVAS.selectedRingRadius <= above, aboveTop: at - room >= 0 }).toEqual({ scale, y, below: true, aboveTop: true });
        }
      }
    });

    it("lets a drag bring the picture's bottom edge above the card", () => {
      const pulled = panBy(covered, { scale: 2, centerX: 0.5, centerY: 0.5 }, 0, -10_000, MAX);
      expect(downAt(pulled, 1)).toBeCloseTo(above - MAP_CANVAS.edgeRoom);
    });

    it("zooms the buttons about the middle of what's above the card", () => {
      const view = focusView(covered, { x: 0.5, y: 0.5, scale: 2 }, MAX);
      const zoomed = zoomAboutCentre(covered, view, 1.5, MAX);
      expect(downAt(zoomed, 0.5)).toBeCloseTo(above / 2);
    });
  });
});
