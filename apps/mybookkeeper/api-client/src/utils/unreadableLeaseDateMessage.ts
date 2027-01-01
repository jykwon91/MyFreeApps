import { unreadableLeaseDateKeys } from "./unreadableLeaseDateKeys";

interface LabelledField {
  key: string;
  display_label: string;
}

/**
 * What to tell the person when the server couldn't read a move-in or move-out date, naming each field by its label
 * (the raw key when a label is blank), or null when the failure is something else.
 */
export function unreadableLeaseDateMessage(error: unknown, fields: readonly LabelledField[]): string | null {
  const keys = unreadableLeaseDateKeys(error);
  if (keys === null) return null;
  const labels = keys.map((key) => fields.find((field) => field.key === key)?.display_label.trim() || key);
  return `I couldn't read the date in ${labels.join(", ")}. Use a form like 2026-05-01 or May 1, 2026.`;
}
