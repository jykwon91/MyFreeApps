import { LoadingButton } from "@platform/ui";
import { CHIP_ACTION } from "@myquicklist/api-client/constants/chipAction";
import { CHIP_TONE } from "@myquicklist/api-client/constants/chipTone";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { entryChip } from "@myquicklist/api-client/utils/chipLabel";
import { isUnsaved } from "@myquicklist/api-client/utils/isUnsaved";
import { useEntryActions } from "@/hooks/useEntryActions";
import { CHIP_BUTTON_CLASS } from "@/constants/entryMenu";
import ConsumeTagPicker from "./ConsumeTagPicker";
import EntryDoneToggle from "./EntryDoneToggle";
import EntryText from "./EntryText";
import MoveToListMenu from "./MoveToListMenu";

interface EntryRowProps {
  entry: Entry;
  lists: readonly QuickList[];
  listsById: ReadonlyMap<string, QuickList>;
  stalled: boolean;
  /** Moving the note to another list takes it off this listing. */
  removesOnMove: boolean;
  onDeleteRequest: (entry: Entry) => void;
}

/**
 * One note: its words, its chip (the move menu), the done box on a checklist
 * and the tag on a watch-and-listen list. Nothing else of the entry is shown.
 * Until the server has the note, its controls are disabled.
 */
export default function EntryRow({ entry, lists, listsById, stalled, removesOnMove, onDeleteRequest }: EntryRowProps) {
  const actions = useEntryActions(entry.id, listsById, removesOnMove);
  const chip = entryChip(entry, listsById, stalled);
  const unsaved = isUnsaved(entry);
  const kind = listsById.get(entry.list_id)?.kind;
  const confirm = chip.action !== null && chip.action.kind === CHIP_ACTION.CONFIRM ? chip.action : null;
  const retry = chip.action !== null && chip.action.kind === CHIP_ACTION.RETRY ? chip.action : null;
  const isChecklist = kind === LIST_KIND.CHECKLIST;
  const isConsume = kind === LIST_KIND.CONSUME;
  const onStalledRetry = chip.tone === CHIP_TONE.STALLED ? actions.retrySort : undefined;

  return (
    <li className="flex gap-2 border-b py-3 last:border-b-0" data-testid="entry-row">
      {isChecklist ? (
        <EntryDoneToggle text={entry.text} done={entry.done} disabled={unsaved} onToggle={actions.setDone} />
      ) : null}
      <div className="min-w-0 flex-1 space-y-1">
        <EntryText text={entry.text} done={entry.done} />
        <div className="flex flex-wrap items-center gap-2">
          <MoveToListMenu
            chip={chip}
            lists={lists}
            currentListId={entry.list_id}
            disabled={unsaved}
            onMove={actions.move}
            onDeleteRequest={() => onDeleteRequest(entry)}
            onRetry={onStalledRetry}
          />
          {confirm !== null ? (
            <button
              type="button"
              onClick={(event) => actions.move(confirm.listId, event.currentTarget)}
              aria-label={confirm.ariaLabel}
              className={`${CHIP_BUTTON_CLASS} border border-dashed border-primary/50 text-primary`}
            >
              {confirm.label}
            </button>
          ) : null}
          {retry !== null ? (
            <LoadingButton
              variant="ghost"
              size="sm"
              isLoading={actions.isRetrying}
              loadingText={retry.label}
              onClick={actions.retrySort}
              className="min-h-[44px]"
            >
              {retry.label}
            </LoadingButton>
          ) : null}
          {isConsume ? <ConsumeTagPicker tag={entry.consume_tag} disabled={unsaved} onChange={actions.setTag} /> : null}
        </div>
      </div>
    </li>
  );
}
