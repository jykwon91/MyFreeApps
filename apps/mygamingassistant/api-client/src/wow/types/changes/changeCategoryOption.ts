import type { ChangeCategory } from "./changeCategory";

/** One category in the switch. */
export interface ChangeCategoryOption {
  id: ChangeCategory;
  /** "Items (6,396)". */
  label: string;
}
