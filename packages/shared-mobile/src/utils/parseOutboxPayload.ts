/**
 * A stored payload back from JSON. One that won't parse comes back null instead of failing the whole read: that
 * row's sender refuses it (so the owner sees it as failed) and the rows behind it still go.
 */
export function parseOutboxPayload(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
