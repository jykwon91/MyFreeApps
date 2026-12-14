import raidPrepVerification from "../../data/verification/raidPrepItems.json";

const NOT_CONFIRMED: ReadonlySet<string> = new Set([
  ...(raidPrepVerification.missing as readonly (string | number)[]).map(String),
  ...Object.keys(raidPrepVerification.differs),
]);

/** True when the Raid prep item's name matched Blizzard's item API: an item the check found missing or different shows no such tag. */
export function isRaidItemChecked(itemId: number): boolean {
  return !NOT_CONFIRMED.has(String(itemId));
}
