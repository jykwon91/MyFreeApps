/** `text` cut to `max` characters, or undefined when there's none. */
export function cutText(text: string | null | undefined, max: number): string | undefined {
  return text ? text.slice(0, max) : undefined;
}
