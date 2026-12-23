/**
 * Where a row of tabs scrolls so one is fully in view, or null when it already is. A tab cut off on the left lines up with
 * `margin` from the edge; one cut off on the right ends `margin` short of it. Never past either end of the row.
 */
export function segmentScrollTarget(tab: { x: number; width: number }, view: { offset: number; width: number }, contentWidth: number, margin: number): number | null {
  const maxOffset = Math.max(contentWidth - view.width, 0);
  if (tab.x < view.offset) return Math.min(Math.max(tab.x - margin, 0), maxOffset);
  if (tab.x + tab.width > view.offset + view.width) return Math.min(Math.max(tab.x + tab.width + margin - view.width, 0), maxOffset);
  return null;
}
