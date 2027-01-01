import { ChevronRight } from "lucide-react";
import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { unlistedMemberDetails } from "@mygamingassistant/api-client/wow/lib/guild/guildRosterStatus";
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
    <details className="group text-xs text-muted-foreground" data-testid="guild-unlisted">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 font-medium text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-90" />
        {GUILD_BANNER_COPY.unlistedSummary}
      </summary>
      <div className="max-h-60 overflow-y-auto" data-testid="guild-unlisted-scroll">
        <ul className="space-y-1 pb-1 sm:columns-2">
          {members.map((member, index) => {
            const details = unlistedMemberDetails(member);
            return (
              <li key={index} className="break-inside-avoid break-words">
                <span className="font-medium text-foreground">{member.name ?? GUILD_BANNER_COPY.unlistedUnreadable}</span>
                {details === null ? null : ` · ${details}`}
              </li>
            );
          })}
        </ul>
      </div>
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
