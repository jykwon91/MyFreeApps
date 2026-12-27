const ROW_DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** "8 turns" / "1 turn": how much was spoken, never how much was corrected. */
export function turnCountLabel(count: number): string {
  return `${count} ${count === 1 ? "turn" : "turns"}`;
}

/** The moment a conversation began, in the reader's own time zone. */
export function sessionDateLabel(iso: string): string {
  return ROW_DATE.format(new Date(iso));
}
