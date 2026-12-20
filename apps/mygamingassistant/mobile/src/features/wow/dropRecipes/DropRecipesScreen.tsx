import { useDropRecipeFilters } from "@mygamingassistant/api-client/wow/hooks/useDropRecipeFilters";
import { useDropRecipes } from "@mygamingassistant/api-client/wow/hooks/useDropRecipes";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import DropRecipesView from "./DropRecipesView";

/**
 * The website's /wow-forever/recipe-drops page: every crafting recipe only a monster drops, where to farm it, and whether it
 * trades. The profession, order and filters live in the route (replaced as they change); the recipes the selected character
 * knows are marked.
 */
export default function DropRecipesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useDropRecipes();
  const [filters, update] = useDropRecipeFilters();
  return <DropRecipesView filters={filters} onFilters={update} state={state} />;
}
