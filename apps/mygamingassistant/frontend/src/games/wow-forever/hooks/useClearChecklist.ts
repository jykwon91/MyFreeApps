import { useCallback } from "react";
import { showUndoToast } from "@/games/wow-forever/lib/checklists/showUndoToast";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";

/** Clears a checklist and says how many ticks went, with an Undo that puts back exactly those. `ids` are the ones the page shows. */
export function useClearChecklist(checklist: Checklist, ids: readonly string[], cleared: (count: number) => string): () => void {
  const { checked, clear } = checklist;
  return useCallback(() => {
    const count = checkedCount(ids, checked);
    showUndoToast(cleared(count), clear());
  }, [checked, clear, ids, cleared]);
}
