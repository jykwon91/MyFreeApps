import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";

/** The last roster refresh failed: the list below is from the refresh before it. */
export default function GuildRefreshNotice({ rosterUpdatedAt }: { rosterUpdatedAt: string | null }) {
  return (
    <p role="status" className="rounded-xl border border-amber-500/40 bg-card p-3 text-sm">
      {GUILD_NOTICE_COPY.refreshFailed(rosterUpdatedAt ? relativeTime(rosterUpdatedAt) : null)}
    </p>
  );
}
