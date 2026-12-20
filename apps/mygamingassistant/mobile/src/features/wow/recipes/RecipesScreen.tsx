import { RECIPE_PARAMS } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { useRecipeBook } from "@mygamingassistant/api-client/wow/hooks/useRecipeBook";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { recipeFiltersFromParams, withRecipeParam } from "@mygamingassistant/api-client/wow/lib/recipes/recipeParams";
import { useCallback, useMemo } from "react";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import RecipesView from "./RecipesView";

/**
 * The website's /wow-forever/recipes page: every recipe from every profession, searched by name, what it makes or an ingredient.
 * The profession and "Makes" filter live in the route (replaced as they change); a recipe link's search starts the field off, opens
 * the recipe it names, and what is typed stays on the screen.
 */
export default function RecipesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const book = useRecipeBook();
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => recipeFiltersFromParams(params), [params]);
  const [text, setText] = useLinkedQuery(filters.query);
  const setFilter = useCallback(
    (key: typeof RECIPE_PARAMS.profession | typeof RECIPE_PARAMS.category, value: string | undefined) =>
      setParams((current) => withRecipeParam(current, key, value), { replace: true }),
    [setParams],
  );
  const clearFilters = useCallback(
    () =>
      setParams(
        (current) => withRecipeParam(withRecipeParam(withRecipeParam(current, RECIPE_PARAMS.profession, undefined), RECIPE_PARAMS.category, undefined), RECIPE_PARAMS.query, undefined),
        { replace: true },
      ),
    [setParams],
  );
  return <RecipesView book={book} filters={filters} onClearFilters={clearFilters} onFilter={setFilter} onTextChange={setText} text={text} />;
}
