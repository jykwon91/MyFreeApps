/** `text` cut to `max` UTF-16 units without splitting a character's surrogate pair, or undefined when there's none. */
export function cutText(text: string | null | undefined, max: number): string | undefined {
  if (!text) return undefined;
  if (text.length <= max) return text;
  const last = text.charCodeAt(max - 1);
  const splitsPair = last >= 0xd800 && last <= 0xdbff;
  return text.slice(0, splitsPair ? max - 1 : max);
}
