import GuildRefreshButton from "@/games/wow-forever/components/guild/GuildRefreshButton";
import GuildUnlistedMembers from "@/games/wow-forever/components/guild/GuildUnlistedMembers";
import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { GUILD_ROSTER_FRESH_HOURS } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { hoursSince } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";

interface GuildBannerFooterProps {
  guild: GuildResponse;
  refetch: () => unknown;
}

/** The strip under the banner on the page's own colours: how fresh the roster is, "Refresh now", and what's missing. */
export default function GuildBannerFooter({ guild, refetch }: GuildBannerFooterProps) {
  const missing = guild.roster_size === null ? 0 : Math.max(guild.roster_size - guild.members.length, 0);
  // An older API (a new web build is served before its backend deploys) sends none.
  const unlisted = guild.unlisted_members ?? [];
  const updatedAt = guild.roster_updated_at;
  const stale = updatedAt !== null && hoursSince(updatedAt) > GUILD_ROSTER_FRESH_HOURS;
  if (!updatedAt && !guild.can_refresh && missing === 0) return null;
  return (
    <div className="space-y-1 border-t bg-card px-3 py-2 text-card-foreground sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {updatedAt ? (
          <span className="text-muted-foreground">
            {GUILD_BANNER_COPY.rosterUpdated(stale)}{" "}
            <time dateTime={updatedAt} title={new Date(updatedAt).toLocaleString()}>
              {relativeTime(updatedAt)}
            </time>
          </span>
        ) : null}
        {guild.can_refresh ? <GuildRefreshButton guild={guild} refetch={refetch} /> : null}
      </div>
      {missing > 0 ? (
        <p className="text-xs text-muted-foreground">{GUILD_BANNER_COPY.missing(missing)}</p>
      ) : null}
      {unlisted.length > 0 ? (
        <GuildUnlistedMembers members={unlisted} updatedAt={updatedAt} />
      ) : null}
      {stale ? (
        <p className="text-xs text-muted-foreground">{GUILD_BANNER_COPY.stale}</p>
      ) : null}
      {guild.can_refresh ? (
        <p className="text-xs text-muted-foreground">{GUILD_BANNER_COPY.refreshExplainer}</p>
      ) : null}
    </div>
  );
}
