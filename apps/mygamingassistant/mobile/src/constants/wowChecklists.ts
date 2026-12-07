/** The check control is a touch target tall, and its box is drawn inside it. */
export const CHECK_ROW_BOX_SIZE = 24;
export const CHECK_ROW_TEST_ID = "wow-check-row";
/** A tick's announcement is read once the next tap hasn't come for this long, so ticking down a list says the last one. */
export const TICK_ANNOUNCE_DELAY_MS = 600;

export const CHECKLIST_MESSAGES = {
  undo: "Undo",
  /** What pressing Undo does, for a screen reader. */
  undoHint: "Puts the ticks back",
} as const;
