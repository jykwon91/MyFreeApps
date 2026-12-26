import { clipToLength } from "./clipToLength";
import { textLength } from "./textLength";

/**
 * What a text box with a limit in code points (see `clipToLength`) should hold after the user typed, as a native
 * `maxLength` would decide it: text that fits is kept; text over the limit typed into a box already at it is refused
 * (the box keeps `current`, so an insertion in the middle never deletes the end, and a keyboard's composing candidate
 * never eats what was typed); a paste into a box with room is cut to the limit.
 */
export function limitTypedText(current: string, incoming: string, max: number): string {
  if (textLength(incoming) <= max) return incoming;
  return textLength(current) >= max ? current : clipToLength(incoming, max);
}
