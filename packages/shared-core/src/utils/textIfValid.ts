/** `text` when it fits `max` and matches `pattern`, else undefined: a value a server would refuse is left out. */
export function textIfValid(text: string | null | undefined, max: number, pattern: RegExp): string | undefined {
  return text && text.length <= max && pattern.test(text) ? text : undefined;
}
