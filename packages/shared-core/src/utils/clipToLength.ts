/**
 * `value` cut to `max` code points, counted as the backend counts them (see `textLength`): a native `maxLength` counts
 * UTF-16 units, so it would stop an emoji query at half the limit the counter shows. A fractional `max` is floored and
 * one below zero is zero. Characters made of several code points (a ZWJ emoji sequence) are counted per code point, as
 * the backend does, so one can be cut between its parts.
 */
export function clipToLength(value: string, max: number): string {
  const limit = Math.max(0, Math.floor(max));
  let count = 0;
  let end = 0;
  for (const codePoint of value) {
    if (count === limit) return value.slice(0, end);
    count += 1;
    end += codePoint.length;
  }
  return value;
}
