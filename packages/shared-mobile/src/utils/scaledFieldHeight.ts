/** A field height in points, grown with the phone's text size and never below what it is at the default size. */
export function scaledFieldHeight(points: number, fontScale: number): number {
  return points * Math.max(1, fontScale);
}
