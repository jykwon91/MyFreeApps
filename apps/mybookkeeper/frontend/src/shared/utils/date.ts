import { format, parseISO } from "date-fns";

export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  return format(parseISO(date), "MMM d, yyyy");
}

/** A date-only string ("YYYY-MM-DD") in the viewer's locale format, read as a local date. */
export function formatLocaleDate(date: string | null | undefined): string {
  if (!date) return "—";
  return parseISO(date).toLocaleDateString();
}

/** A timestamp as "Nov 30, 2026, 3:04 PM" in the viewer's time zone. */
export function formatDateTime(timestamp: string): string {
  return format(parseISO(timestamp), "MMM d, yyyy, h:mm a");
}
