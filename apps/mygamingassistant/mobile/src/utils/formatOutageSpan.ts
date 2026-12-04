import { OUTAGE_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { formatLocalDateTime } from "@mygamingassistant/api-client/wow/lib/serverStatus/formatLocalTime";
import type { Outage } from "@mygamingassistant/api-client/wow/types/serverStatus/outage";

function isSameDay(a: number, b: number, timeZone?: string): boolean {
  const day = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "numeric", day: "numeric", timeZone });
  return day.format(a) === day.format(b);
}

/**
 * "Sat, Nov 7, 2:05 PM → 3:10 PM" in the phone's time zone, with the end's date only when it's another day, and
 * "→ still down" while it lasts. `timeZone` is for tests.
 */
export function formatOutageSpan(outage: Pick<Outage, "start" | "end">, timeZone?: string): string {
  const from = formatLocalDateTime(outage.start, timeZone);
  if (outage.end === null) return `${from} → ${OUTAGE_COPY.stillDown}`;
  const to = isSameDay(outage.start, outage.end, timeZone)
    ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone }).format(outage.end)
    : formatLocalDateTime(outage.end, timeZone);
  return `${from} → ${to}`;
}
