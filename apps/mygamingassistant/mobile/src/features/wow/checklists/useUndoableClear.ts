import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { useToast } from "@platform/mobile";
import { useCallback } from "react";
import { CHECKLIST_MESSAGES } from "../../../constants/wowChecklists";

/**
 * Clears a checklist and says how many ticks went, with an Undo that puts back exactly those (ticks made after the clear stay).
 * `ids` are the ones the screen shows: ticks for ids the data no longer has are cleared too, but never counted.
 */
export function useUndoableClear(checklist: Checklist, ids: readonly string[], cleared: (count: number) => string): () => void {
  const { showToast } = useToast();
  const { checked, clear } = checklist;
  return useCallback(() => {
    const count = checkedCount(ids, checked);
    const undo = clear();
    showToast(cleared(count), "success", { label: CHECKLIST_MESSAGES.undo, accessibilityHint: CHECKLIST_MESSAGES.undoHint, onPress: undo });
  }, [checked, clear, cleared, ids, showToast]);
}
