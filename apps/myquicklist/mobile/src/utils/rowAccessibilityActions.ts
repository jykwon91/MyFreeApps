import { CHIP_COPY, ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { AccessibilityActionInfo } from "react-native";
import { ROW_ACTION } from "../constants/rowAction";
import type { EntryRowCapabilities } from "../types/EntryRowCapabilities";

/**
 * A note row's screen-reader actions: everything its buttons and its swipe do, so none is the only way. Only Delete
 * for a note still on the phone, and none while one is on its way.
 */
export function rowAccessibilityActions(row: EntryRowCapabilities): AccessibilityActionInfo[] {
  const deleteAction: AccessibilityActionInfo = { name: ROW_ACTION.DELETE, label: ENTRY_COPY.deleteNow };
  if (row.isQueued) return [deleteAction];
  if (row.isUnsaved) return [];
  const actions: AccessibilityActionInfo[] = [{ name: ROW_ACTION.MOVE, label: ENTRY_COPY.moveAction }];
  if (row.confirmLabel !== null) actions.push({ name: ROW_ACTION.CONFIRM, label: row.confirmLabel });
  if (row.canRetry) actions.push({ name: ROW_ACTION.RETRY, label: CHIP_COPY.trySortingAgain });
  if (row.isChecklist) actions.push({ name: ROW_ACTION.DONE, label: row.isDone ? ENTRY_COPY.notDoneAction : ENTRY_COPY.doneAction });
  if (row.isConsume) actions.push({ name: ROW_ACTION.TAG, label: ENTRY_COPY.tagMenuLabel });
  actions.push(deleteAction);
  return actions;
}
