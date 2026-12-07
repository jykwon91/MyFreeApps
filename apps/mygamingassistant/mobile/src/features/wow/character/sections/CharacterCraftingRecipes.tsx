import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useRecipeColors } from "@mygamingassistant/api-client/wow/hooks/useRecipeColors";
import { groupKnownRecipes } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { CHARACTER_MESSAGES, CHARACTER_SKELETON_RECIPE_ROWS } from "../../../../constants/wowCharacter";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import CharacterRecipeGroups from "./CharacterRecipeGroups";

interface CharacterCraftingRecipesProps {
  profession: CharacterProfession;
  /** What the Recipes page calls this profession, to link names to it; null where it lists none. */
  recipes: RecipeProfession | null;
}

/** A crafting profession's known recipes, coloured from the small recipe-colour file, which loads when the card opens and is asked for again in place if it fails. */
export default function CharacterCraftingRecipes({ profession, recipes }: CharacterCraftingRecipesProps) {
  const { spacing, fontSize } = useTheme();
  const state = useRecipeColors();
  if (state.status === "loading") {
    return (
      <LoadingRegion label={CHARACTER_COPY.loadingRecipes(profession.name)} style={{ gap: spacing.sm }}>
        {Array.from({ length: CHARACTER_SKELETON_RECIPE_ROWS }, (_, index) => (
          <Skeleton height={fontSize.md} key={index} width={index % 2 === 0 ? "70%" : "50%"} />
        ))}
      </LoadingRegion>
    );
  }
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={CHARACTER_COPY.recipesFailed(profession.name)}
        onRetry={state.retry}
        retryLabel={CHARACTER_MESSAGES.retry}
        retryingLabel={CHARACTER_MESSAGES.retrying}
      />
    );
  }
  return <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, state.data)} profession={recipes} />;
}
