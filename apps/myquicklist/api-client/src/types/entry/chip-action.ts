/** The one-tap button beside a chip: confirm the categorizer's guess, or ask it again. */
export type ChipAction =
  | { kind: "confirm"; listId: string; label: string; ariaLabel: string }
  | { kind: "retry"; label: string };
