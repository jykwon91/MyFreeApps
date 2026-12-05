import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_STATUS } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { useHunterPets } from "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import { SectionError, SegmentedControl, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PET_MESSAGES, PETS_TEST_ID, PETS_VIEWS } from "../../../constants/wowHunterPets";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import { usePetsParams } from "../../../hooks/usePetsParams";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import HunterPetsContent from "./HunterPetsContent";
import HunterPetsSkeleton from "./HunterPetsSkeleton";

const SEGMENTS = PETS_VIEWS.map((view) => ({ value: view, label: PET_MESSAGES.views[view] }));

/** The website's /wow-forever/hunter-pets page: pet families, pet abilities and tamable beasts, one list at a time. */
export default function HunterPetsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, spacing } = useTheme();
  const state = useHunterPets();
  const { filters, view, change } = usePetsParams();
  // Typing stays out of the address; a link's search starts it off.
  const [query, setQuery] = useLinkedQuery(filters.query);

  function renderBody() {
    if (state.status === HUNTER_PETS_STATUS.ready) {
      return <HunterPetsContent change={change} data={state.data} filters={filters} onQueryChange={setQuery} query={query} view={view} />;
    }
    return (
      <WowScreenScroll testID={`${PETS_TEST_ID}-pending`}>
        {state.status === HUNTER_PETS_STATUS.loading ? (
          <HunterPetsSkeleton view={view} />
        ) : (
          <SectionError
            isRetrying={state.retrying}
            message={HUNTER_PETS_COPY.loadError}
            onRetry={state.retry}
            retryLabel={PET_MESSAGES.retry}
            retryingLabel={PET_MESSAGES.retrying}
          />
        )}
      </WowScreenScroll>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID={PETS_TEST_ID}>
      {/* Above the lists' scrolling, so the way to another list is always at hand. */}
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
        <SegmentedControl accessibilityLabel={PET_MESSAGES.viewLabel} onChange={(next) => change({}, next)} segments={SEGMENTS} value={view} />
      </View>
      {renderBody()}
    </View>
  );
}
