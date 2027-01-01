import type { MapFrame } from "../types/MapFrame";

/** The canvas, and the square minimap fitted into it whole. */
export function minimapFrame(width: number, height: number): MapFrame {
  const side = Math.min(width, height);
  return { width, height, frameWidth: side, frameHeight: side, obscuredBottom: 0 };
}
