import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { useDownrankData } from "@mygamingassistant/api-client/wow/hooks/useDownrankData";
import { SectionError } from "@platform/mobile";
import { DOWNRANK_MESSAGES, DOWNRANK_TEST_IDS } from "../../../constants/wowDownrank";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import DownrankCalculator from "./DownrankCalculator";
import DownrankSkeleton from "./DownrankSkeleton";

/** The website's /wow-forever/downrank page: which rank of a heal or nuke gives the most per mana and per second. */
export default function DownrankScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const state = useDownrankData();
  return (
    <WowFormScroll testID={DOWNRANK_TEST_IDS.screen}>
      {state.status === "loading" ? <DownrankSkeleton /> : null}
      {state.status === "error" ? (
        <SectionError
          isRetrying={state.retrying}
          message={DOWNRANK_COPY.loadError}
          onRetry={state.retry}
          retryLabel={DOWNRANK_MESSAGES.retry}
          retryingLabel={DOWNRANK_MESSAGES.retrying}
        />
      ) : null}
      {state.status === "ready" ? <DownrankCalculator families={state.families} /> : null}
    </WowFormScroll>
  );
}
