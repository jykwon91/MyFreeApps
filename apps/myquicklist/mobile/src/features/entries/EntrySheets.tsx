import { CHIP_TONE } from "@myquicklist/api-client/constants/chipTone";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { entryChip } from "@myquicklist/api-client/utils/chipLabel";
import { useEffect } from "react";
import { ENTRY_SHEET } from "../../constants/entrySheet";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { EntrySheetTarget } from "../../types/EntrySheetTarget";
import MoveSheet from "./MoveSheet";
import TagSheet from "./TagSheet";

interface EntrySheetsProps {
  target: EntrySheetTarget | null;
  isOpen: boolean;
  /** The rows on screen now: the sheet shows its note as it is in them. */
  entries: readonly Entry[];
  context: EntryRowContext;
  onClose: () => void;
  onClosed?: () => void;
}

/**
 * A screen's one move sheet and one tag sheet, for whichever note's chip or
 * tag was tapped, read from the rows on screen as they change. If the note
 * leaves the screen (deleted, or moved off this listing), the sheet closes.
 */
export default function EntrySheets({ target, isOpen, entries, context, onClose, onClosed }: EntrySheetsProps) {
  const entry = target === null ? undefined : entries.find((each) => each.id === target.entryId);
  const isGone = target !== null && entry === undefined;
  useEffect(() => {
    if (isGone && isOpen) onClose();
  }, [isGone, isOpen, onClose]);
  if (target === null || entry === undefined) return null;
  const { actions, listsById, stalledIds } = context;
  const isStalled = entryChip(entry, listsById, stalledIds.has(entry.client_id)).tone === CHIP_TONE.STALLED;
  return (
    <>
      <MoveSheet
        canRetry={isStalled}
        currentListId={entry.list_id}
        isOpen={isOpen && target.sheet === ENTRY_SHEET.MOVE}
        lists={context.lists}
        onClose={onClose}
        onClosed={onClosed}
        onDelete={() => context.requestDelete(entry.id)}
        onMove={(listId) => actions.move(entry.id, listId)}
        onRetry={() => actions.retrySort(entry.id)}
      />
      <TagSheet
        isOpen={isOpen && target.sheet === ENTRY_SHEET.TAG}
        onChange={(tag) => actions.setTag(entry.id, tag)}
        onClose={onClose}
        onClosed={onClosed}
        tag={entry.consume_tag}
      />
    </>
  );
}
