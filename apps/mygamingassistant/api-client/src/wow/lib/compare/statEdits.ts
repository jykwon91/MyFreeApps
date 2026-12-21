import { STAT_KEYS, STAT_LABELS, isStatKey, type StatKey, type StatValues } from "../../data/statKeys";

/** "12 Stamina", or "no Stamina" when the item doesn't have it. */
export function statAmountText(key: StatKey, value: number | undefined): string {
  return value === undefined ? `no ${STAT_LABELS[key]}` : `${value} ${STAT_LABELS[key]}`;
}

export function withoutStat(stats: StatValues, key: StatKey): StatValues {
  const next = { ...stats };
  delete next[key];
  return next;
}

/** The stats with `from` turned into `to`, keeping its amount; unchanged when `to` isn't a stat or is the same. */
export function renamedStat(stats: StatValues, from: StatKey, to: string): StatValues {
  if (!isStatKey(to) || to === from) return stats;
  return { ...withoutStat(stats, from), [to]: stats[from] ?? 0 };
}

/** The stats an item has, in the order the editor lists them. */
export function presentStatKeys(stats: StatValues): StatKey[] {
  return STAT_KEYS.filter((k) => stats[k] !== undefined);
}

/** The first stat the item doesn't have yet (what "Add stat" adds), or undefined with all of them. */
export function firstUnusedStat(stats: StatValues): StatKey | undefined {
  return STAT_KEYS.find((k) => stats[k] === undefined);
}

/** The stats a row's picker offers: its own and every one the item doesn't have. */
export function statChoices(stats: StatValues, key: StatKey): StatKey[] {
  return STAT_KEYS.filter((k) => k === key || stats[k] === undefined);
}

/** Baseline stats the player took away. */
export function removedStatKeys(stats: StatValues, changed: ReadonlySet<StatKey>): StatKey[] {
  return STAT_KEYS.filter((k) => changed.has(k) && stats[k] === undefined);
}
