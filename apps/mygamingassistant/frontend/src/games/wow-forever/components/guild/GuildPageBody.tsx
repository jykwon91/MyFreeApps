import { Button } from "@platform/ui";
import GuildPageSections from "@/games/wow-forever/components/guild/GuildPageSections";
import GuildPageSkeleton from "@/games/wow-forever/components/guild/GuildPageSkeleton";
import GuildRefreshNotice from "@/games/wow-forever/components/guild/GuildRefreshNotice";
import GuildStateNotice from "@/games/wow-forever/components/guild/GuildStateNotice";
import GuildSummary from "@/games/wow-forever/components/guild/GuildSummary";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_LOAD_PROBLEM, GUILD_NOT_FOUND_STATUS, GUILD_PAGE_STATES } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { useGuildTab } from "@mygamingassistant/api-client/wow/hooks/useGuildTab";
import { statusOf } from "@mygamingassistant/api-client/wow/lib/queryErrorStatus";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";

interface GuildPageBodyProps {
  guild: GuildResponse | undefined;
  error: unknown;
  isFetching: boolean;
  onRetry: () => void;
}

/** The guild page below its header: the members, or the state that stands in for them. */
export default function GuildPageBody({ guild, error, isFetching, onRetry }: GuildPageBodyProps) {
  const [tab, setTab] = useGuildTab();
  if (!guild) {
    if (isFetching) return <GuildPageSkeleton tab={tab} />;
    if (error && statusOf(error) !== GUILD_NOT_FOUND_STATUS) {
      return (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 space-y-3 text-sm">
          <p>{GUILD_LOAD_PROBLEM}</p>
          <Button variant="secondary" size="sm" onClick={onRetry} className="min-h-[44px]">
            {GUILD_NOTICE_COPY.retry}
          </Button>
        </div>
      );
    }
    return <GuildStateNotice state={GUILD_PAGE_STATES.notStored} onRetry={onRetry} retrying={isFetching} />;
  }
  if (guild.gone) return <GuildStateNotice state={GUILD_PAGE_STATES.gone} onRetry={onRetry} retrying={isFetching} />;
  return (
    <>
      <GuildSummary guild={guild} refetch={onRetry} />
      {guild.refresh_failed ? <GuildRefreshNotice rosterUpdatedAt={guild.roster_updated_at} /> : null}
      {guild.roster_updated_at === null ? (
        <GuildStateNotice state={GUILD_PAGE_STATES.collecting} onRetry={onRetry} retrying={isFetching} />
      ) : null}
      {guild.members.length > 0 ? (
        <GuildPageSections guild={guild} tab={tab} onTab={setTab} />
      ) : null}
    </>
  );
}
