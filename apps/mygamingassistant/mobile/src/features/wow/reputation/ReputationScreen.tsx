import { REPUTATION_NOTE } from "@mygamingassistant/api-client/wow/data/reputation/reputationNote";
import { REPUTATION_STATUS } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import { useReputation } from "@mygamingassistant/api-client/wow/hooks/useReputation";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_TEST_ID, reputationNoteParagraphs } from "../../../constants/wowReputation";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import ReputationList from "./ReputationList";
import ReputationSkeleton from "./ReputationSkeleton";

/**
 * The website's /wow-forever/reputation page: the items and recipes that need a faction standing, where to buy them and how to earn
 * the standing, for your class, side and professions. Side and class are the player's saved ones; the professions are saved on the
 * phone under the website's key; "Show" and the faction live in the route (replaced as they change).
 */
export default function ReputationScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { spacing } = useTheme();
  const state = useReputation();
  if (state.status === REPUTATION_STATUS.ready) return <ReputationList data={state.data} equipStats={state.equipStats} items={state.items} />;
  return (
    <WowScreenScroll testID={REPUTATION_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={reputationNoteParagraphs()} title={REPUTATION_NOTE.summary} />
        {state.status === REPUTATION_STATUS.error ? (
          <SectionError
            isRetrying={state.retrying}
            message={REPUTATION_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={REPUTATION_MESSAGES.retry}
            retryingLabel={REPUTATION_MESSAGES.retrying}
          />
        ) : (
          <ReputationSkeleton />
        )}
      </View>
    </WowScreenScroll>
  );
}
