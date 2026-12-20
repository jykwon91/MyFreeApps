import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { useLegacy } from "@mygamingassistant/api-client/wow/hooks/useLegacy";
import { SectionError } from "@platform/mobile";
import { LEGACY_MESSAGES, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import LegacyPlanner from "./LegacyPlanner";
import LegacySkeleton from "./LegacySkeleton";

/**
 * The website's /wow-forever/legacy page: plan a character's Legacy talents, tick off the challenges that earn the points and see the
 * account rank rewards. The plan lives in the route; the ticks are saved on the phone under the website's key.
 */
export default function LegacyScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useLegacy();
  if (state.status === "loading") return <LegacySkeleton />;
  if (state.status === "error") {
    return (
      <WowFormScroll testID={LEGACY_TEST_IDS.screen}>
        <SectionError isRetrying={state.retrying} message={LEGACY_COPY.loadFailed} onRetry={state.retry} retryLabel={LEGACY_MESSAGES.retry} retryingLabel={LEGACY_MESSAGES.retrying} />
      </WowFormScroll>
    );
  }
  return <LegacyPlanner data={state.data} />;
}
