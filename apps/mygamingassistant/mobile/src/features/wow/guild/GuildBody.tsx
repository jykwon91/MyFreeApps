import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";
import { GUILD_PAGE_STATES } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { awardGuildTitles } from "@mygamingassistant/api-client/wow/lib/guild/guildTitles";
import { useGuildRefresh } from "@mygamingassistant/api-client/wow/hooks/useGuildRefresh";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { lazy, Suspense, useMemo, type ComponentProps } from "react";
import type { ScrollView } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import PlainNote from "../shared/PlainNote";
import WowScreenScroll from "../shared/WowScreenScroll";
import GuildCrafting from "./crafting/GuildCrafting";
import GuildFirsts from "./GuildFirsts";
import GuildHeader from "./GuildHeader";
import GuildHome from "./home/GuildHome";
import GuildRoster from "./GuildRoster";
import GuildStateNotice from "./GuildStateNotice";
import GuildTitles from "./GuildTitles";
import GuildHelpSkeleton from "./help/GuildHelpSkeleton";

/** The Help each other tab ranks on the phone from recipe, item and enchant data that nothing else on the screen reads: the route file stays light and it loads when the tab opens. */
const GuildHelp = lazy(() => import("./help/GuildHelp"));

interface GuildBodyProps {
  guild: GuildResponse;
  tab: GuildTab;
  onTab: (tab: GuildTab) => void;
  /** Asks again while the roster is being collected. */
  onCheck: () => void;
  isChecking: boolean;
  /** Why the last check or pull to refresh failed while the guild is on screen; null when it didn't. */
  loadProblem: string | null;
  refreshControl: ComponentProps<typeof ScrollView>["refreshControl"];
  /** Reads the guild again, for a pull to refresh on a tab that has reads of its own, and for "Refresh now" to watch for the new roster. Stable between renders. */
  onRefreshGuild: () => Promise<unknown>;
  /** When the guild last loaded (a pull to refresh moves it), for what loads on its own beside it. */
  loadedAt: number;
}

/** A stored guild: its banner and tabs, and the open tab. */
export default function GuildBody({ guild, tab, onTab, onCheck, isChecking, loadProblem, refreshControl, loadedAt, onRefreshGuild }: GuildBodyProps) {
  // Here, above the tabs, so a refresh keeps being watched, and says how it went, whichever tab is open.
  const guildRefresh = useGuildRefresh(guild, onRefreshGuild);
  const titles = useMemo(() => awardGuildTitles(guild.members, guild.milestones), [guild.members, guild.milestones]);
  if (guild.gone) {
    return (
      <WowScreenScroll refreshControl={refreshControl} testID={GUILD_TEST_IDS.screen}>
        {loadProblem === null ? null : <PlainNote testID={GUILD_TEST_IDS.loadProblem} text={loadProblem} />}
        <GuildStateNotice isChecking={isChecking} onCheck={onCheck} state={GUILD_PAGE_STATES.gone} />
      </WowScreenScroll>
    );
  }
  const header = <GuildHeader guild={guild} isChecking={isChecking} loadProblem={loadProblem} guildRefresh={guildRefresh} onCheck={onCheck} onTab={onTab} tab={tab} />;
  if (guild.members.length > 0 && tab === "roster") {
    return <GuildRoster header={header} members={guild.members} refreshControl={refreshControl} rosterUpdatedAt={guild.roster_updated_at} titles={titles.bySlug} />;
  }
  if (guild.members.length > 0 && tab === "crafting") {
    return <GuildCrafting header={header} refreshControl={refreshControl} slug={guild.slug} />;
  }
  if (guild.members.length > 0 && tab === "help") {
    return (
      <Suspense
        fallback={
          <WowScreenScroll refreshControl={refreshControl} testID={GUILD_TEST_IDS.screen}>
            {header}
            <GuildHelpSkeleton />
          </WowScreenScroll>
        }
      >
        <GuildHelp header={header} onRefreshGuild={onRefreshGuild} slug={guild.slug} />
      </Suspense>
    );
  }
  return (
    <WowScreenScroll refreshControl={refreshControl} testID={GUILD_TEST_IDS.screen}>
      {header}
      {guild.members.length > 0 && tab === "home" ? <GuildHome guild={guild} guildLoadedAt={loadedAt} titles={titles} /> : null}
      {guild.members.length > 0 && tab === "firsts" ? <GuildFirsts members={guild.members} milestones={guild.milestones} /> : null}
      {guild.members.length > 0 && tab === "titles" ? <GuildTitles titles={titles} /> : null}
    </WowScreenScroll>
  );
}
