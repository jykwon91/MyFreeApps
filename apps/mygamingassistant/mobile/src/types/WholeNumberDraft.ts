/** What the text in a whole-number field amounts to: nothing, a number it takes, or something it doesn't. */
export type WholeNumberDraft = { kind: "empty" } | { kind: "valid"; value: number } | { kind: "invalid" };
