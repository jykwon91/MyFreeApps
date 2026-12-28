/** `text` cut to `max` characters, and whether anything was cut (a paste longer than the room left). */
export function fitToLimit(text: string, max: number): { text: string; wasCut: boolean } {
  if (text.length <= max) return { text, wasCut: false };
  return { text: text.slice(0, max), wasCut: true };
}
