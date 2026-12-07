import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCraftingRecipes } from "@mygamingassistant/api-client/wow/hooks/useCraftingRecipes";
import { groupKnownRecipes } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import { LoadingRegion, SectionError, Skeleton, useTheme } from "@platform/mobile";
import { CHARACTER_MESSAGES, CHARACTER_SKELETON_RECIPE_ROWS } from "../../../../constants/wowCharacter";
import CharacterRecipeGroups from "./CharacterRecipeGroups";

interface CharacterCraftingRecipesProps {
  profession: CharacterProfession;
  crafting: CraftingProfession;
}

/** A crafting profession's known recipes, coloured from its recipe file, which loads when the card opens and is asked for again in place if it fails. */
export default function CharacterCraftingRecipes({ profession, crafting }: CharacterCraftingRecipesProps) {
  const { spacing, fontSize } = useTheme();
  const state = useCraftingRecipes(crafting);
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
  return <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, state.data)} />;
}
