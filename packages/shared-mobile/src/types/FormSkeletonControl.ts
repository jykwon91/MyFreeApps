/**
 * The controls a form skeleton draws: a text box, a row that opens a list, a date with its buttons, an on/off row, a
 * read-only fact, a button, a list of options (each row by its label, so a long label wraps as it does in the form) or
 * a note box (with its least height in points).
 */
export type FormSkeletonControl = "input" | "picker" | "date" | "switch" | "fact" | "button" | { choice: readonly string[] } | { multiline: number };
