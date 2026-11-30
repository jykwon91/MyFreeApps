import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import type { SplitSpendingCategories } from "../../types/SplitSpendingCategories";

/** Live categories first, then archived ones, each in the order the server gave. */
export function splitCategories(items: readonly SpendingCategory[]): SplitSpendingCategories {
  return {
    live: items.filter((category) => category.archived_at === null),
    archived: items.filter((category) => category.archived_at !== null),
  };
}

/** Built-in categories can be renamed but never archived. */
export function canArchive(category: SpendingCategory): boolean {
  return !category.is_default;
}

/** The name to send for a rename, or null when there's nothing to save (blank, or the same as now). */
export function renamedTo(category: SpendingCategory, typed: string): string | null {
  const trimmed = typed.trim();
  return trimmed === "" || trimmed === category.name ? null : trimmed;
}
