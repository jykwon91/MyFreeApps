import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { useCallback, useState } from "react";
import type { EntrySheetTarget } from "../types/EntrySheetTarget";

/**
 * A screen's one move or tag sheet. It keeps the note's id, not a copy, so a
 * poll that sorts the note while the sheet is open shows in it. Closing keeps
 * the id, so the sheet slides away still showing the note.
 */
export function useEntrySheet(): {
  target: EntrySheetTarget | null;
  isOpen: boolean;
  open: (entry: Entry, sheet: EntrySheetTarget["sheet"]) => void;
  close: () => void;
} {
  const [target, setTarget] = useState<EntrySheetTarget | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback((entry: Entry, sheet: EntrySheetTarget["sheet"]) => {
    setTarget({ entryId: entry.id, sheet });
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  return { target, isOpen, open, close };
}
