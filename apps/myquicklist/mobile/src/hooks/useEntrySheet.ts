import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { useCallback, useState } from "react";
import type { EntrySheetTarget } from "../types/EntrySheetTarget";

/**
 * A screen's one move or tag sheet. Closing keeps the note it was for, so the
 * sheet slides away still showing it.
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
    setTarget({ entry, sheet });
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  return { target, isOpen, open, close };
}
