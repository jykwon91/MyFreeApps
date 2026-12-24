/**
 * "in 3 days", "yesterday", "now": English relative time for an engine with no `Intl.RelativeTimeFormat` (Hermes, the
 * phone's), word for word what `new Intl.RelativeTimeFormat("en", { numeric: "auto" })` says.
 */
const SPECIAL: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  second: { 0: "now" },
  minute: { 0: "this minute" },
  hour: { 0: "this hour" },
  day: { [-1]: "yesterday", 0: "today", 1: "tomorrow" },
  month: { [-1]: "last month", 0: "this month", 1: "next month" },
  year: { [-1]: "last year", 0: "this year", 1: "next year" },
};

/** The count with thousands separated, as Intl writes it: "1,000". */
function grouped(count: number): string {
  return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function englishRelativeTime(value: number, unit: Intl.RelativeTimeFormatUnit): string {
  const special = SPECIAL[unit]?.[value];
  if (special !== undefined) return special;
  const count = Math.abs(value);
  const shown = grouped(count);
  let name: string = unit;
  if (count !== 1) name = `${unit}s`;
  if (value < 0) return `${shown} ${name} ago`;
  return `in ${shown} ${name}`;
}
