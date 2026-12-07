/** How many of `ids` are ticked. Ticks for ids the data no longer has are saved but never counted. */
export function checkedCount(ids: readonly string[], checked: ReadonlySet<string>): number {
  return ids.filter((id) => checked.has(id)).length;
}
