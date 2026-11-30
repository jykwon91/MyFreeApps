import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";

export interface SplitSpendingCategories {
  live: SpendingCategory[];
  archived: SpendingCategory[];
}
