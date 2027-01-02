import { RECIPE_MANAGE_MESSAGES } from "@myrecipes/api-client/constants/recipeManage";
import { RECIPE_VISIBILITY_CHANGED } from "@myrecipes/api-client/constants/recipeVisibility";
import { recipesApi, useUpdateRecipeMutation } from "@myrecipes/api-client/store/recipesApi";
import type { RecipeDetailResponse } from "@myrecipes/api-client/types/recipe/recipe";
import type { RecipeMetaTextField } from "@myrecipes/api-client/types/recipe/recipe-meta-text-field";
import type { RecipeVisibility } from "@myrecipes/api-client/types/recipe/recipe-visibility";
import { buildRecipeUpdateRequest } from "@myrecipes/api-client/utils/buildRecipeUpdateRequest";
import { recipeWriteErrorMessage } from "@myrecipes/api-client/utils/recipeWriteErrorMessage";
import { recipeMetaProblems } from "@myrecipes/api-client/utils/recipeMetaProblems";
import { recipeMetaValues } from "@myrecipes/api-client/utils/recipeMetaValues";
import { sameFormValues } from "@platform/core/utils/sameFormValues";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { useDispatch } from "react-redux";
import type { AppStore } from "../../lib/store";

/**
 * Editing a recipe's title, description, source and who can read it, as the website's Edit dialog does: the same
 * checks and request. A field past its limit says so as it's typed; a missing title waits for Save.
 * A failed save says so at the top of the sheet and keeps what was typed.
 */
export function useEditRecipeForm(recipe: RecipeDetailResponse, onSaved: () => void) {
  const { showToast } = useToast();
  const dispatch = useDispatch<AppStore["dispatch"]>();
  const [updateRecipe, { isLoading: isSaving }] = useUpdateRecipeMutation();
  const [initial] = useState(() => recipeMetaValues(recipe));
  const [values, setValues] = useState(initial);
  const [hasTried, setHasTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const isDirty = !sameFormValues(values, initial);
  const problems = recipeMetaProblems(values, { lengthsOnly: !hasTried });

  function edit(field: RecipeMetaTextField, text: string): void {
    setValues((current) => ({ ...current, [field]: text }));
  }

  function share(visibility: RecipeVisibility): void {
    setValues((current) => ({ ...current, visibility }));
  }

  async function save(): Promise<void> {
    setHasTried(true);
    if (isSaving || Object.keys(recipeMetaProblems(values)).length > 0) return;
    setFailure(null);
    try {
      const updated = await updateRecipe({ recipeId: recipe.id, body: buildRecipeUpdateRequest(values) }).unwrap();
      // The new title shows as the sheet closes, not after the recipe is asked for again.
      void dispatch(recipesApi.util.upsertQueryData("getRecipe", updated.id, updated));
      onSaved();
      showToast(recipe.visibility === values.visibility ? RECIPE_MANAGE_MESSAGES.updated : RECIPE_VISIBILITY_CHANGED[values.visibility]);
    } catch (error) {
      setFailure(recipeWriteErrorMessage(error, "update"));
    }
  }

  return { values, problems, failure, isSaving, isDirty, edit, share, save };
}
