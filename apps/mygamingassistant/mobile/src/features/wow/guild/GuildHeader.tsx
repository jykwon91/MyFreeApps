import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";
import { GUILD_PAGE_STATES } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildRefresh } from "@mygamingassistant/api-client/wow/types/guild/guildRefresh";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import PlainNote from "../shared/PlainNote";
import GuildBanner from "./GuildBanner";
import GuildStateNotice from "./GuildStateNotice";
import GuildTabs from "./GuildTabs";

interface GuildHeaderProps {
  guild: GuildResponse;
  tab: GuildTab;
  onTab: (tab: GuildTab) => void;
  onCheck: () => void;
  isChecking: boolean;
  /** Set when the last check or pull to refresh failed; the guild shown is what was loaded before. */
  loadProblem: string | null;
  /** "Refresh now": kept by the screen above the tabs, so it survives a tab change. */
  guildRefresh: GuildRefresh;
}

/** What sits above every tab: the banner, the notes about the roster, and the tabs. */
export default function GuildHeader({ guild, tab, onTab, onCheck, isChecking, loadProblem, guildRefresh }: GuildHeaderProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <GuildBanner guild={guild} guildRefresh={guildRefresh} />
      {loadProblem === null ? null : <PlainNote testID={GUILD_TEST_IDS.loadProblem} text={loadProblem} />}
      {guild.refresh_failed ? (
        <PlainNote testID={GUILD_TEST_IDS.notice} text={GUILD_NOTICE_COPY.refreshFailed(guild.roster_updated_at ? relativeTime(guild.roster_updated_at) : null)} />
      ) : null}
      {guild.roster_updated_at === null ? <GuildStateNotice isChecking={isChecking} onCheck={onCheck} state={GUILD_PAGE_STATES.collecting} /> : null}
      {guild.members.length > 0 ? <GuildTabs onTab={onTab} tab={tab} /> : null}
    </View>
  );
}
