import { useCallback, useEffect, useState } from "react";
import { ITEM_TOOLTIP_STATUS } from "../data/itemPages/itemTooltipStatus";
import { cachedItemTooltip, cachedOtherItemTooltip, cachedRecipeItemTooltip, loadItemTooltip } from "../lib/itemPages/itemTooltipLoader";
import type { ItemTooltipSettled as Settled } from "../types/itemPages/itemTooltipSettled";
import type { ItemTooltipState } from "../types/itemPages/itemTooltipState";

/**
 * An open tooltip's data: instant when its shard is cached, else it loads.
 * Mount it only while the tooltip is open, so each open after a failure tries again.
 */
export function useItemTooltipData(itemId: number): ItemTooltipState {
  const [settled, setSettled] = useState<Settled | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (cachedItemTooltip(itemId) !== undefined) return;
    let live = true;
    loadItemTooltip(itemId).then(
      () => live && setSettled({ itemId, failed: false, attempt }),
      () => live && setSettled({ itemId, failed: true, attempt }),
    );
    return () => {
      live = false;
    };
  }, [itemId, attempt]);

  const cached = cachedItemTooltip(itemId);
  if (cached) return { status: ITEM_TOOLTIP_STATUS.READY, data: cached };
  if (cached === null) {
    const recipe = cachedRecipeItemTooltip(itemId);
    if (recipe) return { status: ITEM_TOOLTIP_STATUS.RECIPE, data: recipe };
    const other = cachedOtherItemTooltip(itemId);
    return other ? { status: ITEM_TOOLTIP_STATUS.OTHER, data: other } : { status: ITEM_TOOLTIP_STATUS.MISSING };
  }
  if (settled?.itemId === itemId && settled.failed && settled.attempt === attempt) return { status: ITEM_TOOLTIP_STATUS.ERROR, retry };
  return { status: ITEM_TOOLTIP_STATUS.LOADING };
}
