/** A response header's value by name, whatever case the adapter sent the name in; undefined when it's missing or not text. */
export function headerValue(headers: object | undefined, name: string): string | undefined {
  if (headers === undefined) return undefined;
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && typeof value === "string") return value;
  }
  return undefined;
}
