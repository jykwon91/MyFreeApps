import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACES_STATUS } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { useRaces } from "@mygamingassistant/api-client/wow/hooks/useRaces";
import { SectionError } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { RACE_MESSAGES } from "../../../constants/wowRaces";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import RaceDetail from "./RaceDetail";
import RaceSkeleton from "./RaceSkeleton";
import UnknownRace from "./UnknownRace";

/** The website's /wow-forever/races/:race page: one race with all its racials. */
export default function RaceScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { race: slug } = useLocalSearchParams<{ race: string }>();
  const state = useRaces();
  const race = state.status === RACES_STATUS.ready ? state.data.races.find((each) => each.slug === slug) : undefined;

  function renderBody() {
    if (state.status === RACES_STATUS.loading) return <RaceSkeleton />;
    if (state.status === RACES_STATUS.error) {
      return (
        <SectionError
          isRetrying={state.retrying}
          message={RACES_COPY.loadError}
          onRetry={state.retry}
          retryLabel={RACE_MESSAGES.retry}
          retryingLabel={RACE_MESSAGES.retrying}
        />
      );
    }
    return race ? <RaceDetail key={race.slug} race={race} /> : <UnknownRace />;
  }

  return (
    <>
      <Stack.Screen options={{ title: race?.name ?? RACES_COPY.title }} />
      <WowScreenScroll testID="wow-race">{renderBody()}</WowScreenScroll>
    </>
  );
}
