import { CHIP_TONE } from "@myquicklist/api-client/constants/chipTone";
import { entryChip } from "@myquicklist/api-client/utils/chipLabel";
import { ENTRY_SHEET } from "../../constants/entrySheet";
import type { EntryRowContext } from "../../types/EntryRowContext";
import type { EntrySheetTarget } from "../../types/EntrySheetTarget";
import MoveSheet from "./MoveSheet";
import TagSheet from "./TagSheet";

interface EntrySheetsProps {
  target: EntrySheetTarget | null;
  isOpen: boolean;
  context: EntryRowContext;
  onClose: () => void;
  onClosed?: () => void;
}

/** A screen's one move sheet and one tag sheet, for whichever note's chip or tag was tapped. */
export default function EntrySheets({ target, isOpen, context, onClose, onClosed }: EntrySheetsProps) {
  if (target === null) return null;
  const { entry } = target;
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
