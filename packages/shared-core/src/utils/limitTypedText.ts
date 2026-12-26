import { textLength } from "./textLength";

/**
 * What a text box with a limit in code points should hold after the user typed or pasted, as a native `maxLength`
 * decides it: text that fits is kept; otherwise only what was inserted is cut, so the text already there is never
 * lost. The inserted span is what differs between `current` and `incoming` (their common start and end are the old
 * text around it), clipped to the room left once the part it replaced is gone. A character typed at the limit, or a
 * paste into a full box, is cut to nothing; a paste over a selection is cut to fit; a deletion is never cut.
 */
export function limitTypedText(current: string, incoming: string, max: number): string {
  if (textLength(incoming) <= max) return incoming;
  const before = [...current];
  const after = [...incoming];
  const shortest = Math.min(before.length, after.length);
  let head = 0;
  while (head < shortest && before[head] === after[head]) head += 1;
  let tail = 0;
  while (tail < shortest - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1;
  const room = Math.max(0, max - head - tail);
  const inserted = after.slice(head, after.length - tail).slice(0, room);
  return [...after.slice(0, head), ...inserted, ...after.slice(after.length - tail)].join("");
}
