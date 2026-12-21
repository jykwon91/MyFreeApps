import { FARM_PARAMS } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useFarmData } from "@mygamingassistant/api-client/wow/hooks/useFarmData";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { SectionError } from "@platform/mobile";
import { useCallback } from "react";
import { FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import FarmNotFound from "./FarmNotFound";
import FarmPlanView from "./FarmPlanView";
import FarmSkeleton from "./FarmSkeleton";

/**
 * The website's /wow-forever/recipes/farm page, opened from a recipe: where each of its materials comes from (`?r=` names the recipe, `&fit=1` leaves out the mobs
 * too high for the saved level). The World Map links in its rows wait for the map.
 */
export default function FarmScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useFarmData();
  const [params, setParams] = useWowSearchParams();
  const key = params.get(FARM_PARAMS.recipe);
  const fitsOnly = params.get(FARM_PARAMS.fits) === "1";
  const setFitsOnly = useCallback(
    (next: boolean) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next) updated.set(FARM_PARAMS.fits, "1");
          else updated.delete(FARM_PARAMS.fits);
          return updated;
        },
        { replace: true },
      ),
    [setParams],
  );
  const entry = state.status === LOAD_STATUS.ready ? (state.data.entries.find((each) => each.key === key) ?? null) : null;

  function renderBody() {
    switch (state.status) {
      case LOAD_STATUS.loading:
        return <FarmSkeleton />;
      case LOAD_STATUS.error:
        return (
          <SectionError
            isRetrying={state.retrying}
            message={FARM_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={FARM_MESSAGES.retry}
            retryingLabel={FARM_MESSAGES.retrying}
          />
        );
      case LOAD_STATUS.ready:
        return entry ? <FarmPlanView data={state.data} entry={entry} fitsOnly={fitsOnly} key={entry.key} onFitsOnly={setFitsOnly} /> : <FarmNotFound />;
    }
  }

  return <WowScreenScroll testID={FARM_TEST_IDS.screen}>{renderBody()}</WowScreenScroll>;
}
