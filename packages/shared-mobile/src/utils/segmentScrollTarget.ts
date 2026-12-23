/**
 * Where a row of tabs scrolls so one is fully in view, or null when it already is. A tab cut off on the left lines up with
 * `margin` from the edge; one cut off on the right ends `margin` short of it, unless it is wider than the row can show, when it
 * lines up by its start (so the label begins in view rather than ending in it). Never past either end of the row.
 */
export function segmentScrollTarget(tab: { x: number; width: number }, view: { offset: number; width: number }, contentWidth: number, margin: number): number | null {
  const maxOffset = Math.max(contentWidth - view.width, 0);
  const clamp = (target: number) => Math.min(Math.max(target, 0), maxOffset);
  if (tab.x < view.offset) return clamp(tab.x - margin);
  if (tab.x + tab.width <= view.offset + view.width) return null;
  const fits = tab.width + 2 * margin <= view.width;
  return clamp(fits ? tab.x + tab.width + margin - view.width : tab.x - margin);
}
