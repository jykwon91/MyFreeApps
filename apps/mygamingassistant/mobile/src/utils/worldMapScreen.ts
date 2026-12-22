/**
 * The phone map's touch math, between points on the screen and the map picture. The picture fits the canvas whole at
 * zoom 1 (`frame`); a view (`MapViewport`) is its zoom and the picture point at the canvas's centre, as on the website.
 */
import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import { CLUSTER_DISTANCE } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import { clampViewport, FULL_VIEW, isZoomedIn } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import type { MapFrame } from "../types/MapFrame";
import type { ScreenPoint } from "../types/ScreenPoint";

/** The canvas, and the picture fitted into it whole. */
export function mapFrame(width: number, height: number): MapFrame {
  const frameWidth = Math.min(width, (height * MAP_W) / MAP_H);
  return { width, height, frameWidth, frameHeight: (frameWidth * MAP_H) / MAP_W };
}

/** Screen points per pixel of the map art at this zoom. */
export function pointsPerArtPixel(frame: MapFrame, view: MapViewport): number {
  return (frame.frameWidth * view.scale) / MAP_W;
}

function pictureLeft(frame: MapFrame, view: MapViewport): number {
  return frame.width / 2 - view.centerX * frame.frameWidth * view.scale;
}

function pictureTop(frame: MapFrame, view: MapViewport): number {
  return frame.height / 2 - view.centerY * frame.frameHeight * view.scale;
}

/** The picture point (0..1 across and down) under a point of the canvas. */
export function screenToPicture(frame: MapFrame, view: MapViewport, at: ScreenPoint): { x: number; y: number } {
  return {
    x: (at.x - pictureLeft(frame, view)) / (frame.frameWidth * view.scale),
    y: (at.y - pictureTop(frame, view)) / (frame.frameHeight * view.scale),
  };
}

/** Where a pixel of the map art is on the canvas. */
export function artToScreen(frame: MapFrame, view: MapViewport, px: number, py: number): ScreenPoint {
  const perPixel = pointsPerArtPixel(frame, view);
  return { x: pictureLeft(frame, view) + px * perPixel, y: pictureTop(frame, view) + py * perPixel };
}

/** The view zoomed by `factor`, keeping the picture point under `at` where it is. */
export function zoomAbout(frame: MapFrame, view: MapViewport, factor: number, at: ScreenPoint, maxScale: number): MapViewport {
  const point = screenToPicture(frame, view, at);
  const scale = Math.min(maxScale, Math.max(1, view.scale * factor));
  const left = at.x - point.x * frame.frameWidth * scale;
  const top = at.y - point.y * frame.frameHeight * scale;
  return clampViewport(
    { scale, centerX: (frame.width / 2 - left) / (frame.frameWidth * scale), centerY: (frame.height / 2 - top) / (frame.frameHeight * scale) },
    maxScale,
  );
}

/** The view zoomed by `factor` about the canvas's centre: the zoom buttons. */
export function zoomAboutCentre(view: MapViewport, factor: number, maxScale: number): MapViewport {
  return clampViewport({ ...view, scale: Math.min(maxScale, Math.max(1, view.scale * factor)) }, maxScale);
}

/** The view after a finger moved the picture by (dx, dy) points. */
export function panBy(frame: MapFrame, view: MapViewport, dx: number, dy: number, maxScale: number): MapViewport {
  return clampViewport(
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
