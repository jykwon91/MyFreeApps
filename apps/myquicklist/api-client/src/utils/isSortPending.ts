import { CATEGORY_STATUS } from "../constants/categoryStatus";
import type { Entry } from "../types/entry/entry";

export function isSortPending(entry: Entry): boolean {
  return entry.category_status === CATEGORY_STATUS.PENDING;
}
