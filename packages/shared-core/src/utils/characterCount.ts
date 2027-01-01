import { textLength } from "./textLength";

/**
 * "12 / 200": how much of the limit a value uses, always, for a field that shows its count from the
 * first keystroke. `characterCounter` is the same text kept back until the value nears the limit. It is
 * only for the eye, so it must never be announced as an alert.
 */
export function characterCount(value: string, max: number): string {
  return `${textLength(value).toLocaleString("en-US")} / ${max.toLocaleString("en-US")}`;
}
