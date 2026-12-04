import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACES_STATUS } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { useRaces } from "@mygamingassistant/api-client/wow/hooks/useRaces";
import { SectionError } from "@platform/mobile";
import { RACE_MESSAGES } from "../../../constants/wowRaces";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import RacesList from "./RacesList";
import RacesSkeleton from "./RacesSkeleton";

const TEST_ID = "wow-races";

/** The website's /wow-forever/races page: every race by faction, filtered by faction, class and what changed. */
export default function RacesScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useRaces();
  if (state.status === RACES_STATUS.ready) return <RacesList races={state.data.races} testID={TEST_ID} />;
  return (
    <WowScreenScroll testID={TEST_ID}>
      {state.status === RACES_STATUS.loading ? (
        <RacesSkeleton />
      ) : (
        <SectionError
          isRetrying={state.retrying}
          message={RACES_COPY.loadError}
          onRetry={state.retry}
          retryLabel={RACE_MESSAGES.retry}
          retryingLabel={RACE_MESSAGES.retrying}
        />
      )}
    </WowScreenScroll>
  );
}
