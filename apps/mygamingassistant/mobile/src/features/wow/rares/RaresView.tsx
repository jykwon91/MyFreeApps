import { RARES_STATUS } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
import { RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import type { RaresState } from "@mygamingassistant/api-client/wow/types/rares/raresState";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RETRY_MESSAGES } from "../../../constants/retry";
import { raresNoteParagraphs, RARES_MESSAGES, RARES_TEST_ID } from "../../../constants/wowRares";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import RaresList from "./RaresList";
import RaresSkeleton from "./RaresSkeleton";

interface RaresViewProps {
  state: RaresState;
  filters: RareFilters;
  onFilters: (patch: Partial<RareFilters>) => void;
  onResetFilters: () => void;
}

/**
 * Loaded: the windowed list, which carries the About row itself. Until then the About row (bundled words, so always in view) with a
 * loading outline, or a retry in place.
 */
export default function RaresView({ state, filters, onFilters, onResetFilters }: RaresViewProps) {
  const { spacing } = useTheme();
  if (state.status === RARES_STATUS.ready) return <RaresList data={state.data} filters={filters} onFilters={onFilters} onResetFilters={onResetFilters} />;
  return (
    <WowScreenScroll testID={RARES_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={raresNoteParagraphs(null)} title={RARES_NOTE.summary} />
        {state.status === RARES_STATUS.error ? (
          <SectionError
            isRetrying={state.retrying}
            message={RARES_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={RETRY_MESSAGES.retry}
            retryingLabel={RETRY_MESSAGES.retrying}
          />
        ) : (
          <RaresSkeleton />
        )}
      </View>
    </WowScreenScroll>
  );
}
