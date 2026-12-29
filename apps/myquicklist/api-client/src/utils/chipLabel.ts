import { CATEGORY_STATUS } from "../constants/categoryStatus";
import { DAILY_CAP_REACHED_ERROR, LOW_CONFIDENCE_ERROR } from "../constants/categorizerErrorCode";
import { CHIP_ACTION } from "../constants/chipAction";
import { CHIP_TONE } from "../constants/chipTone";
import { CHIP_COPY } from "../constants/copy";
import type { Entry } from "../types/entry/entry";
import type { EntryChip } from "../types/entry/entry-chip";
import type { QuickList } from "../types/quick-list/quick-list";

function onUnsorted(list: QuickList | undefined): boolean {
  return list === undefined || list.is_system;
}

function unsortedChip(entry: Entry, list: QuickList | undefined, listsById: ReadonlyMap<string, QuickList>): EntryChip {
  const label = onUnsorted(list) ? CHIP_COPY.unsorted : (list?.name ?? CHIP_COPY.unsorted);
  if (entry.category_error === DAILY_CAP_REACHED_ERROR) {
    const retry = { kind: CHIP_ACTION.RETRY, label: CHIP_COPY.trySortingAgain };
    return { label: CHIP_COPY.dailyLimitReached, tone: CHIP_TONE.UNSORTED, action: retry };
  }
  if (entry.category_error !== LOW_CONFIDENCE_ERROR) {
    return { label, tone: CHIP_TONE.UNSORTED, action: { kind: CHIP_ACTION.RETRY, label: CHIP_COPY.trySortingAgain } };
  }
  const suggested = entry.suggested_list_id === null ? undefined : listsById.get(entry.suggested_list_id);
  if (suggested === undefined || suggested.id === entry.list_id) {
    const chooseLabel = onUnsorted(list) ? CHIP_COPY.chooseList : label;
    return { label: chooseLabel, tone: CHIP_TONE.UNSORTED, action: null };
  }
  return {
    label,
    tone: CHIP_TONE.UNSORTED,
    action: {
      kind: CHIP_ACTION.CONFIRM,
      listId: suggested.id,
      label: CHIP_COPY.suggestion(suggested.name),
      ariaLabel: CHIP_COPY.confirmSuggestion(suggested.name),
    },
  };
}

/**
 * What a note's chip says. Never a raw error code: a note the categorizer
 * couldn't place is "Unsorted" (with "Try sorting again"), and one it was
 * unsure about offers its guess as a one-tap "Groceries?" or asks the owner
 * to choose. `stalled` is a note still pending after the polling window.
 */
export function entryChip(entry: Entry, listsById: ReadonlyMap<string, QuickList>, stalled: boolean): EntryChip {
  const list = listsById.get(entry.list_id);
  if (entry.category_status === CATEGORY_STATUS.PENDING) {
    if (stalled) return { label: CHIP_COPY.stillSorting, tone: CHIP_TONE.STALLED, action: null };
    return { label: CHIP_COPY.sorting, tone: CHIP_TONE.PENDING, action: null };
  }
  if (entry.category_status === CATEGORY_STATUS.FAILED) return unsortedChip(entry, list, listsById);
  if (onUnsorted(list)) return { label: CHIP_COPY.unsorted, tone: CHIP_TONE.UNSORTED, action: null };
  return { label: list?.name ?? CHIP_COPY.unsorted, tone: CHIP_TONE.FILED, action: null };
}

/** The chip of a note still on the phone: it can't be moved until the server has it, so it offers nothing. */
export function queuedChip(): EntryChip {
  return { label: CHIP_COPY.savedOnPhone, tone: CHIP_TONE.QUEUED, action: null };
}
