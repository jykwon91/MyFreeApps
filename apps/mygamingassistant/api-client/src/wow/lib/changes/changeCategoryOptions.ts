import { CHANGE_CATEGORIES, CHANGE_CATEGORY_LABEL } from "../../data/changes/changeCategories";
import type { ChangeCategoryOption } from "../../types/changes/changeCategoryOption";
import type { ChangeCategory } from "../../types/changes/changeCategory";
import type { ChangeCounts } from "../../types/changes/changeCounts";

/** The category switch: each category in the page's order, with how many rows it holds. */
export function changeCategoryOptions(counts: Readonly<Record<ChangeCategory, ChangeCounts>>): ChangeCategoryOption[] {
  return CHANGE_CATEGORIES.map((id) => {
    const total = counts[id].changed + counts[id].new;
    return { id, label: `${CHANGE_CATEGORY_LABEL[id]} (${total.toLocaleString()})` };
  });
}
