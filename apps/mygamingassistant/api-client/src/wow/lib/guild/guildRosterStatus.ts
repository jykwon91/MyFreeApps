import { GUILD_ROSTER_FRESH_HOURS } from "../../data/guild/guildConfig";
import type { GuildResponse } from "../../types/guild/guildResponse";
import type { GuildRosterStatus } from "../../types/guild/guildRosterStatus";
import type { GuildUnlistedMember } from "../../types/guild/guildUnlistedMember";
import { GUILD_BANNER_COPY } from "../../data/guild/guildBannerConfig";
import { hoursSince, rankLabel } from "./guildMembers";

/** How complete and how fresh the roster is: who is on the roster but not on the page, when it was fetched, and whether that is old. */
export function guildRosterStatus(guild: GuildResponse): GuildRosterStatus {
  const updatedAt = guild.roster_updated_at;
  return {
    missing: guild.roster_size === null ? 0 : Math.max(guild.roster_size - guild.members.length, 0),
    // An older API (a new build is served before its backend deploys) sends none.
    unlisted: guild.unlisted_members ?? [],
    updatedAt,
    isStale: updatedAt !== null && hoursSince(updatedAt) > GUILD_ROSTER_FRESH_HOURS,
  };
}

/** An unlisted member's level, rank and why, joined with " · "; null when none is known. */
export function unlistedMemberDetails(member: GuildUnlistedMember): string | null {
  const details = [member.level === null ? null : GUILD_BANNER_COPY.unlistedLevel(member.level), rankLabel(member.rank), GUILD_BANNER_COPY.unlistedReason[member.reason]].filter(
    (detail): detail is string => typeof detail === "string",
  );
  return details.length > 0 ? details.join(" · ") : null;
}
