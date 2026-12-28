import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { ENTRY_SHEET } from "../constants/entrySheet";

/** The note a screen's one sheet is for, and which sheet. */
export interface EntrySheetTarget {
  entry: Entry;
  sheet: (typeof ENTRY_SHEET)[keyof typeof ENTRY_SHEET];
}
