import { COMPARE_COPY } from "../../data/compare/compareCopy";
import type { CompareItem } from "../../types/compareItem";
import { isEditedFromGameFiles } from "../itemNumbers";

/** Where a card's numbers came from; for a game-file item, whether the player has edited them since. */
export function itemSourceText(item: CompareItem): string {
  return isEditedFromGameFiles(item) ? COMPARE_COPY.sourceEdited : COMPARE_COPY.sourceLabels[item.source];
}
