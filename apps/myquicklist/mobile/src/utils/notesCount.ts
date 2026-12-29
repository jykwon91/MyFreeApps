import { formatCount } from "@myquicklist/api-client/utils/formatCount";

/** "1 note", "3 notes". */
export function notesCount(count: number): string {
  if (count === 1) return "1 note";
  return `${formatCount(count)} notes`;
}
