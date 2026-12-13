/** A Classic drop chance; the data rounds very rare ones down to 0. */
export function chanceText(percent: number): string {
  return percent >= 0.1 ? `${percent}%` : "under 0.1%";
}
