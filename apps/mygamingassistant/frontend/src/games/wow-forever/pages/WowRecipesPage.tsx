import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useSearchParams } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import RecipeBrowser from "@/games/wow-forever/components/recipes/RecipeBrowser";
import RecipesSkeleton from "@/games/wow-forever/components/recipes/RecipesSkeleton";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useRecipeBook } from "@mygamingassistant/api-client/wow/hooks/useRecipeBook";
import { useVendorPlace } from "@mygamingassistant/api-client/wow/hooks/useVendorPlace";
import { recipeFiltersFromParams } from "@mygamingassistant/api-client/wow/lib/recipes/recipeParams";
import { hasRecipeSearch } from "@mygamingassistant/api-client/wow/lib/recipes/searchRecipes";

/** /wow-forever/recipes — every recipe from every profession: search it, see what goes in and where to learn it. */
export default function WowRecipesPage() {
  useDocumentTitle("Recipes · WoW Forever");
  const state = useRecipeBook();
  const [player, updatePlayer] = usePlayerSettings();
  const characterDefault = useCharacterReset();
  const place = useVendorPlace(player.faction, player.zoneId, player.position);
  const [params] = useSearchParams();
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader title="Recipes" subtitle={RECIPES_TEXT.subtitle} backTo="/wow-forever" backLabel="Back to WoW Forever" />
      <SegmentedToggle label="Faction" options={PLAYER_FACTION_OPTIONS} value={player.faction} onChange={(faction) => updatePlayer({ faction })} />
      <UseCharacterReset state={characterDefault} />
      {state.status === LOAD_STATUS.error ? <LoadErrorRetry message={RECIPES_TEXT.loadError} onRetry={state.retry} retrying={state.retrying} /> : null}
      {state.status === LOAD_STATUS.loading ? <RecipesSkeleton listing={hasRecipeSearch(recipeFiltersFromParams(params))} /> : null}
      {state.status === LOAD_STATUS.ready ? <RecipeBrowser entries={state.entries} place={place} zoneId={player.zoneId} level={player.level} /> : null}
    </div>
  );
}
