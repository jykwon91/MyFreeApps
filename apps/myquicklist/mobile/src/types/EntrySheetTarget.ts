import type { ENTRY_SHEET } from "../constants/entrySheet";

/** The note a screen's one sheet is for (by id: the sheet reads the note as it is now), and which sheet. */
export interface EntrySheetTarget {
  entryId: string;
  sheet: (typeof ENTRY_SHEET)[keyof typeof ENTRY_SHEET];
}
