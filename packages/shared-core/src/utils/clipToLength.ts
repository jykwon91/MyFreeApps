/**
 * `value` cut to `max` code points, counted as the backend counts them (see `textLength`): a native `maxLength` counts
 * UTF-16 units, so it would stop an emoji query at half the limit the counter shows.
 */
export function clipToLength(value: string, max: number): string {
  let count = 0;
  let end = 0;
  for (const codePoint of value) {
    if (count === max) return value.slice(0, end);
    count += 1;
    end += codePoint.length;
  }
  return value;
}
