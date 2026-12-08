import { RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { RARES_STATUS } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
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

/** The About row (bundled words, so always in view), then the page's data: a loading outline, a retry in place, or the list. */
export default function RaresView({ state, filters, onFilters, onResetFilters }: RaresViewProps) {
  const { spacing } = useTheme();
  const confirmed = state.status === RARES_STATUS.ready ? state.data.rares.filter((rare) => rare.seenOn !== null).length : null;
  return (
    <WowScreenScroll testID={RARES_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={raresNoteParagraphs(confirmed)} title={RARES_NOTE.summary} />
        {state.status === RARES_STATUS.loading || state.status === RARES_STATUS.idle ? <RaresSkeleton /> : null}
        {state.status === RARES_STATUS.error ? (
          <SectionError
            isRetrying={state.retrying}
            message={RARES_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={RETRY_MESSAGES.retry}
            retryingLabel={RETRY_MESSAGES.retrying}
          />
        ) : null}
        {state.status === RARES_STATUS.ready ? <RaresList data={state.data} filters={filters} onFilters={onFilters} onResetFilters={onResetFilters} /> : null}
      </View>
    </WowScreenScroll>
  );
}
