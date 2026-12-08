import type { FilterChipSpec } from "../types/FilterChipSpec";

/** A screen's active-filter chips (each with its `key`, words and what clears it) in the form the removable chip row takes. */
export function withChipKinds<Chip extends { key: string; label: string }>(chips: readonly Chip[]): (Chip & FilterChipSpec)[] {
  return chips.map((chip) => ({ ...chip, kind: chip.key, value: chip.key }));
}
