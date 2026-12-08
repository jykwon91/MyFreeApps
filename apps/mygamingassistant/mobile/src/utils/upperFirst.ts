/** The text with its first letter in capitals, for a phrase written to follow another ("level 60 quest") that now starts a line. */
export function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
