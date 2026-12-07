/** Why a number field refused its text: it isn't a number of the right shape, it is outside the range, or it has a thousands comma ("1,000"). */
export type NumberDraftRefusal = "shape" | "range" | "grouping";

/** What the text in a number field amounts to: nothing, a point or comma awaiting its digits, a number it takes, or something it doesn't. */
export type NumberDraft = { kind: "empty" } | { kind: "unfinished" } | { kind: "valid"; value: number } | { kind: "invalid"; reason: NumberDraftRefusal };
