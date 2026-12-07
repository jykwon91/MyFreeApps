/** What the text in a number field amounts to: nothing, a number it takes, or something it doesn't. */
export type NumberDraft = { kind: "empty" } | { kind: "valid"; value: number } | { kind: "invalid" };
