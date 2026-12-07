import type { FilterChipOption } from "../types/FilterChipOption";

/**
 * A group's chips, each with how many items it would show. A chip with none is dimmed and can't be picked, unless it is
 * picked, so it can always be turned off.
 */
export function itemFacetOptions<T extends string>(
  options: readonly T[],
  label: (option: T) => string,
  counts: ReadonlyMap<string, number>,
  selected: readonly T[],
): FilterChipOption[] {
  return options.map((option) => {
    const count = counts.get(option) ?? 0;
    return { value: option, label: `${label(option)} ${count.toLocaleString()}`, disabled: count === 0 && !selected.includes(option) };
  });
}

/** `selected` with `value` switched on or off, kept in the options' order. A value that isn't an option changes nothing. */
export function toggledFacet<T extends string>(options: readonly T[], selected: readonly T[], value: string): T[] {
  return options.filter((option) => (option === value ? !selected.includes(option) : selected.includes(option)));
}
