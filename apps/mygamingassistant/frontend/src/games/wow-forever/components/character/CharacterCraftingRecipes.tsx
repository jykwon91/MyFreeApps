import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import CharacterRecipeGroups from "@/games/wow-forever/components/character/CharacterRecipeGroups";
import CharacterRowSkeletons from "@/games/wow-forever/components/character/CharacterRowSkeletons";
import { useCraftingRecipes } from "@mygamingassistant/api-client/wow/hooks/useCraftingRecipes";
import { groupKnownRecipes } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import type { CraftingProfession } from "@mygamingassistant/api-client/wow/types/crafting";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

const LOADING_ROWS = 4;

interface CharacterCraftingRecipesProps {
  profession: CharacterProfession;
  crafting: CraftingProfession;
}

/** A crafting profession's known recipes, coloured from its recipe file (loaded when the card opens). */
export default function CharacterCraftingRecipes({ profession, crafting }: CharacterCraftingRecipesProps) {
  const state = useCraftingRecipes(crafting);
  if (state.status === "loading") {
    return (
      <div aria-busy="true" aria-label={CHARACTER_COPY.loadingRecipes(profession.name)}>
        <CharacterRowSkeletons count={LOADING_ROWS} height="h-6" />
      </div>
    );
  }
  if (state.status === "error") {
    return <LoadErrorRetry message={CHARACTER_COPY.recipesFailed(profession.name)} onRetry={state.retry} retrying={state.retrying} />;
  }
  return <CharacterRecipeGroups groups={groupKnownRecipes(profession.recipes, profession.skill, state.data)} profession={crafting} />;
}
