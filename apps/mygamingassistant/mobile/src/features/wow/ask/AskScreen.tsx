import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAskToolData } from "@mygamingassistant/api-client/wow/hooks/ask/useAskToolData";
import { SectionError } from "@platform/mobile";
import { ASK_TEST_ID } from "../../../constants/wowAsk";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { RETRY_MESSAGES } from "../../../constants/retry";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import AskLoaded from "./AskLoaded";
import AskSkeleton from "./AskSkeleton";

/**
 * The website's /wow-forever/ask page: ask where something is, or about rares, professions, gold, macros, auction prices and server
 * status. Claude answers, and the phone looks things up in the game data it carries (the map loads first, the rest as it is asked for).
 * The website's hub question box, and the walked routes and directions, are not on the phone yet.
 */
export default function AskScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const tools = useAskToolData();
  if (tools.data !== null) return <AskLoaded tools={tools} />;
  return (
    <WowFormScroll testID={ASK_TEST_ID}>
      {tools.status === LOAD_STATUS.error ? (
        <SectionError isRetrying={false} message={ASK_COPY.loadError} onRetry={tools.retry} retryLabel={RETRY_MESSAGES.retry} retryingLabel={RETRY_MESSAGES.retrying} />
      ) : (
        <AskSkeleton />
      )}
    </WowFormScroll>
  );
}
