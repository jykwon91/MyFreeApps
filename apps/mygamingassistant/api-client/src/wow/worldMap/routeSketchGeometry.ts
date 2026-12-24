import type { WorldPoint } from "../types/worldMap";

/** The plan view a route sketch draws (north up) as plain numbers: the website draws it in SVG, the phone in react-native-svg. */

/** Yards of room around the drawing. */
export const SKETCH_PAD = 20;
/** How far a floor node's dot reaches (a walk graph node covers about 12 yd). */
export const SKETCH_GROUND_RADIUS = 7;
/** A route spanning less height than this is drawn in one colour. */
export const SKETCH_LEVEL_YARDS = 8;
/** Route colours by height band, highest first. */
export const SKETCH_BAND = { high: 0, middle: 1, low: 2 } as const;
const BAND_COUNT = 3;

/** World X is north, world Y is west. */
export function sketchX(p: WorldPoint): number {
  return -p.wy;
}

export function sketchY(p: WorldPoint): number {
  return -p.wx;
}

/** The points of a line, as an SVG `points` value. */
export function sketchLine(points: readonly WorldPoint[]): string {
  return points.map((p) => `${sketchX(p).toFixed(1)},${sketchY(p).toFixed(1)}`).join(" ");
}

export interface SketchBox {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

/** The drawing's frame: the floor and the path, with room around them. */
export function sketchBox(ground: readonly WorldPoint[], path: readonly WorldPoint[]): SketchBox {
  const all = [...ground, ...path];
  const xs = all.map(sketchX);
  const ys = all.map(sketchY);
  const x0 = Math.min(...xs) - SKETCH_PAD;
  const y0 = Math.min(...ys) - SKETCH_PAD;
  return { x0, y0, w: Math.max(...xs) + SKETCH_PAD - x0, h: Math.max(...ys) + SKETCH_PAD - y0 };
}

/** Markers and labels are sized in drawing units whatever the place's size. */
export function sketchUnit(box: SketchBox): number {
  return Math.max(box.w, box.h) / 100;
}

/** Where a marker's name goes: on the side facing the middle, so it stays inside the drawing. */
export function sketchLabelAt(p: WorldPoint, unit: number, midX: number): { x: number; y: number; textAnchor: "start" | "end" } {
  // Above and to the side: the first numbered marker sits right on the point.
  const y = sketchY(p) - 2.5 * unit;
  if (sketchX(p) > midX) return { x: sketchX(p) - 2 * unit, y, textAnchor: "end" };
  return { x: sketchX(p) + 2 * unit, y, textAnchor: "start" };
}

export interface SketchRun {
  band: number;
  points: WorldPoint[];
}

/** The path cut where its height band changes (one run when it stays level). */
export function sketchLevelRuns(path: readonly WorldPoint[]): SketchRun[] {
  const zs = path.map((p) => p.z ?? 0);
  const lo = Math.min(...zs);
  const span = Math.max(...zs) - lo;
  if (span < SKETCH_LEVEL_YARDS) return [{ band: SKETCH_BAND.middle, points: [...path] }];
  const runs: SketchRun[] = [];
  for (let i = 1; i < path.length; i++) {
    const mid = ((zs[i - 1] + zs[i]) / 2 - lo) / span;
    const band = Math.min(BAND_COUNT - 1, Math.floor((1 - mid) * BAND_COUNT));
    const last = runs[runs.length - 1];
    if (last && last.band === band) last.points.push(path[i]);
    else runs.push({ band, points: [path[i - 1], path[i]] });
  }
  return runs;
}

/** Whether the colours say something: the path climbs or drops enough to be cut into bands. */
export function sketchHasLevels(runs: readonly SketchRun[]): boolean {
  return runs.length > 1 || runs[0]?.band !== SKETCH_BAND.middle;
}
