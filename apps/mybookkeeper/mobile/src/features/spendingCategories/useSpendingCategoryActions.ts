import {
  useArchiveSpendingCategoryMutation,
  useUnarchiveSpendingCategoryMutation,
  useUpdateSpendingCategoryMutation,
} from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import { SPENDING_CATEGORY_MESSAGES } from "../../constants/spendingCategories";
import { actionFailureCopy, saveFailureCopy } from "../../lib/writeFailureCopy";
import { renamedTo } from "./spendingCategoryDisplay";
import { useCategoryWrite } from "./useCategoryWrite";

const RENAME_COPY = saveFailureCopy("category", "categories", false);
const ARCHIVE_COPY = actionFailureCopy("archive that category", "safe", { conflict: SPENDING_CATEGORY_MESSAGES.archiveConflict });
const RESTORE_COPY = actionFailureCopy("restore that category", "safe", { conflict: SPENDING_CATEGORY_MESSAGES.restoreConflict });

/** The changes one category's row can make: rename it, archive it, or bring it back. */
export function useSpendingCategoryActions(category: SpendingCategory) {
  const [updateCategory] = useUpdateSpendingCategoryMutation();
  const [archiveCategory] = useArchiveSpendingCategoryMutation();
  const [unarchiveCategory] = useUnarchiveSpendingCategoryMutation();
  const renaming = useCategoryWrite(RENAME_COPY);
  const archiving = useCategoryWrite(ARCHIVE_COPY);
  const restoring = useCategoryWrite(RESTORE_COPY);

  /** True when the name was saved or there was nothing to save, so the form can close. */
  async function rename(typed: string): Promise<boolean> {
    const name = renamedTo(category, typed);
    if (name === null) return true;
    return renaming.send(() => updateCategory({ categoryId: category.id, name }).unwrap(), SPENDING_CATEGORY_MESSAGES.renamed);
  }

  async function archive(): Promise<void> {
    await archiving.send(() => archiveCategory(category.id).unwrap(), SPENDING_CATEGORY_MESSAGES.archivedDone);
  }

  async function restore(): Promise<void> {
    await restoring.send(() => unarchiveCategory(category.id).unwrap(), SPENDING_CATEGORY_MESSAGES.restored);
  }

  return { rename, archive, restore, isRenaming: renaming.isBusy, isArchiving: archiving.isBusy, isRestoring: restoring.isBusy };
}
