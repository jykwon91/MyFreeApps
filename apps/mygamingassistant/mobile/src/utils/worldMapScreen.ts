/**
 * The phone map's touch math, between points on the screen and the map picture. The picture fits the canvas whole at
 * zoom 1 (`frame`); a view (`MapViewport`) is its zoom and the picture point at the canvas's centre, as on the website.
 */
import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import { CLUSTER_DISTANCE } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import { clampViewport, FULL_VIEW, isZoomedIn } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { MAP_CANVAS } from "../constants/wowMap";
import type { MapFrame } from "../types/MapFrame";
import type { ScreenPoint } from "../types/ScreenPoint";

/** The canvas, and the picture fitted into it whole; `obscuredBottom` is how much of its bottom a card covers. */
export function mapFrame(width: number, height: number, obscuredBottom = 0): MapFrame {
  const frameWidth = Math.min(width, (height * MAP_W) / MAP_H);
  return { width, height, frameWidth, frameHeight: (frameWidth * MAP_H) / MAP_W, obscuredBottom: Math.min(obscuredBottom, height) };
}

function clamp(value: number, min: number, max: number): number {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

/** The part of the canvas that can be seen, top to bottom: above the card. */
function visibleBand(frame: MapFrame): { top: number; bottom: number } {
  "worklet";
  return { top: 0, bottom: frame.height - frame.obscuredBottom };
}

/**
 * A view kept on the picture: zoom between the whole map and `maxScale`; across, the picture's edges stay at the
 * frame's (as on the website). Down, it moves as far as the website lets it within the fitted frame, and further
 * when the card covers the bottom: until its top or bottom edge is `MAP_CANVAS.edgeRoom` inside the visible part
 * above the card, so every point of it (and a picked pin's ring and name) can be brought above the card.
 */
export function clampView(frame: MapFrame, view: MapViewport, maxScale: number): MapViewport {
  "worklet";
  const across = clampViewport(view, maxScale);
  const { scale } = across;
  const height = frame.frameHeight * scale;
  const band = visibleBand(frame);
  const middle = band.top + (band.bottom - band.top - height) / 2;
  // As far as the website lets it move within the fitted frame, and also far enough to bring any point above the card.
  const frameTop = (frame.height - frame.frameHeight) / 2;
  const lowest = Math.min(middle, band.bottom - MAP_CANVAS.edgeRoom - height, frameTop + frame.frameHeight - height);
  const highest = Math.max(middle, band.top + MAP_CANVAS.edgeRoom, frameTop);
  const top = clamp(frame.height / 2 - view.centerY * height, lowest, highest);
  return { scale, centerX: across.centerX, centerY: (frame.height / 2 - top) / height };
}

/** The view that puts a picture point (0..1) in the middle of the visible part at `scale`, kept on the picture. */
export function focusView(frame: MapFrame, target: { x: number; y: number; scale: number }, maxScale: number): MapViewport {
  const band = visibleBand(frame);
  const height = frame.frameHeight * target.scale;
  const top = (band.top + band.bottom) / 2 - target.y * height;
  return clampView(frame, { scale: target.scale, centerX: target.x, centerY: (frame.height / 2 - top) / height }, maxScale);
}

/** Screen points per pixel of the map art at this zoom. */
export function pointsPerArtPixel(frame: MapFrame, view: MapViewport): number {
  return (frame.frameWidth * view.scale) / MAP_W;
}

function pictureLeft(frame: MapFrame, view: MapViewport): number {
  "worklet";
  return frame.width / 2 - view.centerX * frame.frameWidth * view.scale;
}

function pictureTop(frame: MapFrame, view: MapViewport): number {
  "worklet";
  return frame.height / 2 - view.centerY * frame.frameHeight * view.scale;
}

/** The picture point (0..1 across and down) under a point of the canvas. */
export function screenToPicture(frame: MapFrame, view: MapViewport, at: ScreenPoint): { x: number; y: number } {
  "worklet";
  return {
    x: (at.x - pictureLeft(frame, view)) / (frame.frameWidth * view.scale),
    y: (at.y - pictureTop(frame, view)) / (frame.frameHeight * view.scale),
  };
}

/** Where a picture point (0..1 across and down) is on the canvas. */
export function pictureToScreen(frame: MapFrame, view: MapViewport, x: number, y: number): ScreenPoint {
  return { x: pictureLeft(frame, view) + x * frame.frameWidth * view.scale, y: pictureTop(frame, view) + y * frame.frameHeight * view.scale };
}

/** Where a pixel of the map art is on the canvas. */
export function artToScreen(frame: MapFrame, view: MapViewport, px: number, py: number): ScreenPoint {
  const perPixel = pointsPerArtPixel(frame, view);
  return { x: pictureLeft(frame, view) + px * perPixel, y: pictureTop(frame, view) + py * perPixel };
}

/** The view zoomed by `factor`, keeping the picture point under `at` where it is. */
export function zoomAbout(frame: MapFrame, view: MapViewport, factor: number, at: ScreenPoint, maxScale: number): MapViewport {
  "worklet";
  const point = screenToPicture(frame, view, at);
  const scale = Math.min(maxScale, Math.max(1, view.scale * factor));
  const left = at.x - point.x * frame.frameWidth * scale;
  const top = at.y - point.y * frame.frameHeight * scale;
  return clampView(
    frame,
    { scale, centerX: (frame.width / 2 - left) / (frame.frameWidth * scale), centerY: (frame.height / 2 - top) / (frame.frameHeight * scale) },
    maxScale,
  );
}

/** The view zoomed by `factor` about the middle of the visible part: the zoom buttons. */
export function zoomAboutCentre(frame: MapFrame, view: MapViewport, factor: number, maxScale: number): MapViewport {
  const band = visibleBand(frame);
  return zoomAbout(frame, view, factor, { x: frame.width / 2, y: (band.top + band.bottom) / 2 }, maxScale);
}

/** The view after a finger moved the picture by (dx, dy) points. */
export function panBy(frame: MapFrame, view: MapViewport, dx: number, dy: number, maxScale: number): MapViewport {
  "worklet";
  return clampView(
    frame,
    { ...view, centerX: view.centerX - dx / (frame.frameWidth * view.scale), centerY: view.centerY - dy / (frame.frameHeight * view.scale) },
    maxScale,
  );
}

/** A double tap: twice as close about where it landed, or back to the whole map from the deepest zoom. */
export function doubleTapView(frame: MapFrame, view: MapViewport, at: ScreenPoint, factor: number, maxScale: number): MapViewport {
  return isAtMaxZoom(view, maxScale) ? FULL_VIEW : zoomAbout(frame, view, factor, at, maxScale);
}

/** How the fitted picture is moved and scaled to show this view (scaled about its own centre). */
export function pictureTransform(frame: MapFrame, view: MapViewport): { translateX: number; translateY: number; scale: number } {
  "worklet";
  return {
    translateX: frame.frameWidth * view.scale * (0.5 - view.centerX),
    translateY: frame.frameHeight * view.scale * (0.5 - view.centerY),
    scale: view.scale,
  };
}

/** The zoom to hand `clusterMarkers` so markers closer than `spacing` points on the screen are one cluster. */
export function clusterScale(frame: MapFrame, view: MapViewport, spacing: number): number {
  return (CLUSTER_DISTANCE * pointsPerArtPixel(frame, view)) / spacing;
}

/** The target nearest a tap, if one is within `radius` points of it. */
export function nearestTarget<T extends { px: number; py: number }>(
  targets: readonly T[],
  frame: MapFrame,
  view: MapViewport,
  at: ScreenPoint,
  radius: number,
): T | null {
  let best: T | null = null;
  let bestDistance = radius;
  for (const target of targets) {
    const screen = artToScreen(frame, view, target.px, target.py);
    const distance = Math.hypot(screen.x - at.x, screen.y - at.y);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

export function isAtMaxZoom(view: MapViewport, maxScale: number): boolean {
  return view.scale >= maxScale - 0.001;
}

/** The whole map is showing: no zooming out or fitting to do. */
export function isAtFit(view: MapViewport): boolean {
  return !isZoomedIn(view);
}
