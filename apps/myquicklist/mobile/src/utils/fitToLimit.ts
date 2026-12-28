// The first half of a surrogate pair: cutting after one leaves half a character.
const HIGH_SURROGATE_START = 0xd800;
const HIGH_SURROGATE_END = 0xdbff;

/**
 * `text` cut to at most `max` UTF-16 units (the server's and the counter's measure), and whether
 * anything was cut (a paste longer than the room left). It never cuts between the two halves of an
 * emoji or other character outside the Basic Multilingual Plane.
 */
export function fitToLimit(text: string, max: number): { text: string; wasCut: boolean } {
  if (text.length <= max) return { text, wasCut: false };
  const last = text.charCodeAt(max - 1);
  const splitsPair = last >= HIGH_SURROGATE_START && last <= HIGH_SURROGATE_END;
  return { text: text.slice(0, splitsPair ? max - 1 : max), wasCut: true };
}
