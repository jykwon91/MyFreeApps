import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { rankLabel } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildUnlistedMember } from "@mygamingassistant/api-client/wow/types/guild/guildUnlistedMember";

interface GuildUnlistedMembersProps {
  members: readonly GuildUnlistedMember[];
  /** When Blizzard's roster, which these names, levels and ranks come from, was fetched. */
  updatedAt: string | null;
}

/** The roster entries with no member on the page, so the owner can see who they are. */
export default function GuildUnlistedMembers({ members, updatedAt }: GuildUnlistedMembersProps) {
  return (
    <details className="text-xs text-muted-foreground" data-testid="guild-unlisted">
      <summary className="flex min-h-[44px] cursor-pointer items-center font-medium text-foreground">
        {GUILD_BANNER_COPY.unlistedSummary}
      </summary>
      <ul className="space-y-1 pb-1">
        {members.map((member, index) => {
          const details = [
            member.level === null ? null : GUILD_BANNER_COPY.unlistedLevel(member.level),
            rankLabel(member.rank),
          ].filter((d): d is string => d !== null);
          return (
            <li key={index} className="break-words">
              <span className="font-medium text-foreground">{member.name ?? GUILD_BANNER_COPY.unlistedUnreadable}</span>
              {details.length > 0 ? ` · ${details.join(" · ")}` : null}
            </li>
          );
        })}
      </ul>
      {updatedAt ? (
        <p className="pb-1">
          {GUILD_BANNER_COPY.unlistedAsOf}{" "}
          <time dateTime={updatedAt} title={new Date(updatedAt).toLocaleString()}>
            {relativeTime(updatedAt)}
          </time>
          .
        </p>
      ) : null}
    </details>
  );
}
