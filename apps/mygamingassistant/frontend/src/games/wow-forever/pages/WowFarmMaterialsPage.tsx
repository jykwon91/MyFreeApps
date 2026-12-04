import { Link, useSearchParams } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import FarmPlan from "@/games/wow-forever/components/farm/FarmPlan";
import FarmSkeleton from "@/games/wow-forever/components/farm/FarmSkeleton";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { FARM_PARAMS, FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { OPEN_RECIPE_STATE, RECIPE_PROFESSION_LABELS, RECIPES_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useFarmData } from "@mygamingassistant/api-client/wow/hooks/useFarmData";
import { recipeHref } from "@mygamingassistant/api-client/wow/lib/recipes/recipeHref";

/** /wow-forever/recipes/farm?r=<recipe> — where to farm each of one recipe's materials. */
export default function WowFarmMaterialsPage() {
  const state = useFarmData();
  const [params] = useSearchParams();
  const key = params.get(FARM_PARAMS.recipe);
  const data = state.status === LOAD_STATUS.ready ? state.data : null;
  const entry = data?.entries.find((e) => e.key === key) ?? null;
  useDocumentTitle(entry ? `Farm ${entry.name} · WoW Forever` : `${FARM_TEXT.title} · WoW Forever`);
  const subtitle = entry ? `${entry.name} · ${RECIPE_PROFESSION_LABELS[entry.profession]} ${entry.skill}` : "Where each material of a recipe comes from.";
  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      <WowPageHeader
        title={FARM_TEXT.title}
        subtitle={subtitle}
        backTo={entry ? recipeHref(entry) : RECIPES_PAGE_PATH}
        backState={entry ? OPEN_RECIPE_STATE : undefined}
        backLabel={entry ? FARM_TEXT.back : "Back to Recipes"}
      />
      {state.status === LOAD_STATUS.error ? <LoadErrorRetry message={FARM_TEXT.loadError} onRetry={state.retry} retrying={false} /> : null}
      {state.status === LOAD_STATUS.loading ? <FarmSkeleton /> : null}
      {data && !entry ? (
        <div className="space-y-2">
          <EmptyStateNote message={FARM_TEXT.notFound} />
          <Link to={RECIPES_PAGE_PATH} className={DETAIL_LINK}>
            {FARM_TEXT.search}
          </Link>
        </div>
      ) : null}
      {data && entry ? <FarmPlan key={entry.key} entry={entry} data={data} /> : null}
    </div>
  );
}
