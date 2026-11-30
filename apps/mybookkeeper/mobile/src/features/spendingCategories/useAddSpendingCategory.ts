import { useCreateSpendingCategoryMutation } from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import { SPENDING_CATEGORY_MESSAGES } from "../../constants/spendingCategories";
import { saveFailureCopy } from "../../lib/writeFailureCopy";
import { useCategoryWrite } from "./useCategoryWrite";

const ADD_COPY = saveFailureCopy("category", "categories", true);

/** Adds a category by name. `add` resolves true when it was saved, so the field can be cleared. */
export function useAddSpendingCategory() {
  const [createCategory] = useCreateSpendingCategoryMutation();
  const { isBusy, send } = useCategoryWrite(ADD_COPY);

  function add(name: string): Promise<boolean> {
    return send(() => createCategory({ name: name.trim() }).unwrap(), SPENDING_CATEGORY_MESSAGES.added);
  }

  return { add, isAdding: isBusy };
}
