/** The saved texts by key. Anything that isn't an object of texts is refused. */
export function parseStoredTexts(text: string): Map<string, string> {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("The saved WoW settings aren't an object.");
  return new Map(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}
