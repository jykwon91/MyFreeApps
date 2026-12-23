import { useGetGuildQuery } from "@mygamingassistant/api-client/wow/api/wowGuildApi";
import { GUILD_LOAD_PROBLEM, GUILD_NOT_FOUND_STATUS, GUILD_PAGE_STATES, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { statusOf } from "@mygamingassistant/api-client/wow/lib/queryErrorStatus";
import { SectionError, useAnnouncement, useRefresh } from "@platform/mobile";
import { Stack } from "expo-router";
import { useState, type ReactNode } from "react";
import { GUILD_TEST_IDS, GUILD_TITLE } from "../../../constants/wowGuild";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useGuildPhoneTab } from "../../../hooks/useGuildPhoneTab";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowIconFileProvider from "../shared/WowIconFileProvider";
import WowScreenScroll from "../shared/WowScreenScroll";
import GuildBody from "./GuildBody";
import GuildSkeleton from "./GuildSkeleton";
import GuildStateNotice from "./GuildStateNotice";

/** The website's /wow-forever/<guild> page: the guild's banner, and its Home, Firsts, Titles, Who can craft?, Roster and Help each other tabs. Public and read-only. */
export default function GuildScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const query = useGetGuildQuery(GUILD_SLUG);
  const [tab, setTab] = useGuildPhoneTab();
  const { refreshControl } = useRefresh(() => query.refetch(), query.error);
  const [isRetrying, setIsRetrying] = useState(false);
  const guild = query.data;
  // A check or pull that failed with the guild on screen: said aloud, and written above the banner.
  const loadProblem = guild && query.isError ? GUILD_LOAD_PROBLEM : null;
  useAnnouncement(loadProblem ?? undefined);

  async function retry() {
    setIsRetrying(true);
    try {
      await query.refetch();
    } finally {
      setIsRetrying(false);
    }
  }

  function renderPlain(): ReactNode {
    const isFailure = (query.isError || isRetrying) && statusOf(query.error) !== GUILD_NOT_FOUND_STATUS;
    if (isFailure) {
      return <SectionError isRetrying={isRetrying} message={GUILD_LOAD_PROBLEM} onRetry={retry} retryLabel={GUILD_NOTICE_COPY.retry} retryingLabel={GUILD_NOTICE_COPY.retrying} />;
    }
    if (query.isLoading || query.isFetching) return <GuildSkeleton tab={tab} />;
    return <GuildStateNotice isChecking={false} onCheck={retry} state={GUILD_PAGE_STATES.notStored} />;
  }

  return (
    <WowIconFileProvider>
      <Stack.Screen options={{ title: guild ? guild.name : GUILD_TITLE }} />
      {guild ? (
        <GuildBody guild={guild} isChecking={query.isFetching} loadProblem={loadProblem} loadedAt={query.fulfilledTimeStamp ?? 0} onCheck={retry} onRefreshGuild={() => query.refetch()} onTab={setTab} refreshControl={refreshControl} tab={tab} />
      ) : (
        <WowScreenScroll refreshControl={refreshControl} testID={GUILD_TEST_IDS.screen}>
          {renderPlain()}
        </WowScreenScroll>
      )}
    </WowIconFileProvider>
  );
}
