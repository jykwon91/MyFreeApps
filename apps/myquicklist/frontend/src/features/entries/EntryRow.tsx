import { useState } from "react";
import { ConfirmDialog, LoadingButton } from "@platform/ui";
import { CHIP_ACTION } from "@myquicklist/api-client/constants/chipAction";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { entryChip } from "@myquicklist/api-client/utils/chipLabel";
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
}

/**
 * One note: its words, its chip (the move menu), the done box on a checklist
 * and the tag on a watch-and-listen list. Nothing else of the entry is shown.
 */
export default function EntryRow({ entry, lists, listsById, stalled }: EntryRowProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const actions = useEntryActions(entry.id);
  const chip = entryChip(entry, listsById, stalled);
  const kind = listsById.get(entry.list_id)?.kind;
  const confirm = chip.action !== null && chip.action.kind === CHIP_ACTION.CONFIRM ? chip.action : null;
  const retry = chip.action !== null && chip.action.kind === CHIP_ACTION.RETRY ? chip.action : null;
  const isChecklist = kind === LIST_KIND.CHECKLIST;
  const isConsume = kind === LIST_KIND.CONSUME;

  async function handleDelete() {
    if (await actions.remove()) setConfirmingDelete(false);
  }

  return (
    <li className="flex gap-2 border-b py-3 last:border-b-0" data-testid="entry-row">
      {isChecklist ? (
        <EntryDoneToggle text={entry.text} done={entry.done} onToggle={actions.setDone} />
      ) : null}
      <div className="min-w-0 flex-1 space-y-1">
        <EntryText text={entry.text} done={entry.done} />
        <div className="flex flex-wrap items-center gap-2">
          <MoveToListMenu
            chip={chip}
            lists={lists}
            currentListId={entry.list_id}
            onMove={actions.move}
            onDeleteRequest={() => setConfirmingDelete(true)}
          />
          {confirm !== null ? (
            <button
              type="button"
              onClick={() => actions.move(confirm.listId)}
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
          {isConsume ? <ConsumeTagPicker tag={entry.consume_tag} onChange={actions.setTag} /> : null}
        </div>
      </div>
      <ConfirmDialog
        open={confirmingDelete}
        title={ENTRY_COPY.deleteTitle}
        description={ENTRY_COPY.deleteBody}
        confirmLabel={ENTRY_COPY.deleteConfirm}
        variant="destructive"
        isLoading={actions.isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </li>
  );
}
