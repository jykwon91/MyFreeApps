/** True when `ms` is a time a Date can show (a stored value can be any number). */
export function validTime(ms: unknown): ms is number {
  return typeof ms === "number" && Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime());
}
