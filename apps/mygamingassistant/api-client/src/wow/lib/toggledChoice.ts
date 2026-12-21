/** `selected` with `value` switched on or off, kept in the options' own order. A value that isn't an option changes nothing. */
export function toggledChoice<T extends string>(options: readonly T[], selected: readonly T[], value: string): T[] {
  return options.filter((option) => (option === value ? !selected.includes(option) : selected.includes(option)));
}
