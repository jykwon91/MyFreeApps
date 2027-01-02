import {
  RECIPE_DESCRIPTION_MAX_LENGTH,
  RECIPE_SOURCE_MAX_LENGTH,
  RECIPE_TITLE_MAX_LENGTH,
} from "@myrecipes/api-client/constants/recipeForm";
import { characterCount } from "@platform/core/utils/characterCount";
import { RECIPE_VISIBILITY_MESSAGES } from "@myrecipes/api-client/constants/recipeVisibility";
import { FormField, SwitchRow } from "@platform/mobile";
import { NEW_RECIPE_MESSAGES as MESSAGES } from "../../constants/newRecipe";
import type { RecipeMetaFieldsProps } from "../../types/RecipeMetaFieldsProps";

/** A recipe's title, description and source, for creating a recipe and for editing its details. */
export default function RecipeMetaFields({ values, problems, disabled, focusTitle, onEdit, onShareChange, fields }: RecipeMetaFieldsProps) {

  return (
    <>
      <FormField
        {...fields.field("title")}
        autoCapitalize="sentences"
        autoFocus={focusTitle}
        editable={!disabled}
        error={problems.title}
        label={MESSAGES.titleLabel}
        counter={characterCount(values.title.trim(), RECIPE_TITLE_MAX_LENGTH)}
        onChangeText={(text) => onEdit("title", text)}
        required
        value={values.title}
      />
      <FormField
        {...fields.target("description")}
        editable={!disabled}
        counter={characterCount(values.description.trim(), RECIPE_DESCRIPTION_MAX_LENGTH)}
        error={problems.description}
        label={MESSAGES.descriptionLabel}
        multiline
        onChangeText={(text) => onEdit("description", text)}
        value={values.description}
      />
      <FormField
        {...fields.field("source")}
        autoCapitalize="none"
        editable={!disabled}
        counter={characterCount(values.source.trim(), RECIPE_SOURCE_MAX_LENGTH)}
        error={problems.source}
        label={MESSAGES.sourceLabel}
        onChangeText={(text) => onEdit("source", text)}
        placeholder={MESSAGES.sourcePlaceholder}
        value={values.source}
      />
      <SwitchRow
        disabled={disabled}
        label={RECIPE_VISIBILITY_MESSAGES.label}
        note={values.visibility === "public" ? RECIPE_VISIBILITY_MESSAGES.publicNote : RECIPE_VISIBILITY_MESSAGES.privateNote}
        onValueChange={(on) => onShareChange(on ? "public" : "private")}
        value={values.visibility === "public"}
      />
    </>
  );
}
