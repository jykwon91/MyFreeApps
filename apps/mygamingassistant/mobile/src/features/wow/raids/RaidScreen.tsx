import { RAID_CLOCK_TICK_MS, RAID_PROBLEM } from "@mygamingassistant/api-client/wow/data/raidPage";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { isRaidWebId } from "@mygamingassistant/api-client/wow/lib/raidLink";
import { useAnnouncement, useRefresh } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { RAID_SECTION_GROUPS, RAID_SECTION_PARAM, RAID_TEST_IDS, RAID_TITLE } from "../../../constants/wowRaid";
import { useRaidHoldAnnouncement } from "../../../hooks/useRaidHoldAnnouncement";
import { useRaidPage } from "../../../hooks/useRaidPage";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import RaidBody from "./RaidBody";
import RaidHeldNote from "./RaidHeldNote";
import RaidLoadFailure from "./RaidLoadFailure";
import RaidNotFound from "./RaidNotFound";
import RaidSkeleton from "./RaidSkeleton";

/**
 * The website's /wow-forever/raids/:webId page: a posted raid as its Discord post shows it, for anyone with the link. Read-only: sign-ups happen in Discord.
 * It keeps what it has through a failed or held re-read, and says so.
 */
export default function RaidScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const params = useLocalSearchParams<{ webId: string; [RAID_SECTION_PARAM]?: string }>();
  const webId = isRaidWebId(params.webId) ? params.webId : null;
  const state = useRaidPage(webId);
  const now = useNow(RAID_CLOCK_TICK_MS);
  const { refreshControl } = useRefresh(state.refetch, undefined);
  useAnnouncement(useRaidHoldAnnouncement(state.msLeft > 0));

  function renderBody() {
    if (webId === null) return <RaidNotFound isBadLink />;
    if (state.problem?.kind === RAID_PROBLEM.NOT_FOUND) return <RaidNotFound isBadLink={false} />;
    if (state.page) {
      return (
        <RaidBody
          fetchedAt={state.fetchedAt}
          isFetching={state.isFetching}
          msLeft={state.msLeft}
          now={now}
          onRefresh={() => void state.refetch()}
          page={state.page}
          problem={state.problem}
          showGroups={params[RAID_SECTION_PARAM] === RAID_SECTION_GROUPS}
        />
      );
    }
    if (state.problem) return <RaidLoadFailure isRetrying={state.isFetching} message={state.problem.message} onRetry={() => void state.refetch()} />;
    if (state.msLeft > 0) return <RaidHeldNote msLeft={state.msLeft} />;
    return <RaidSkeleton />;
  }

  return (
    <>
      <Stack.Screen options={{ title: state.page ? state.page.title : RAID_TITLE }} />
      <WowScreenScroll refreshControl={webId === null ? undefined : refreshControl} testID={RAID_TEST_IDS.screen}>
        {renderBody()}
      </WowScreenScroll>
    </>
  );
}
