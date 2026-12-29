/** Escapes text for use inside a RegExp, so item names with ( + . match literally. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
