import { isMemberStale } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";

interface GuildMemberStaleNoteProps {
  member: GuildMember;
  rosterUpdatedAt: string | null;
}

/** "updated 3 days ago" for a member whose profile stopped refreshing with the roster. */
export default function GuildMemberStaleNote({ member, rosterUpdatedAt }: GuildMemberStaleNoteProps) {
  if (!isMemberStale(member, rosterUpdatedAt)) return null;
  return <span className="block text-xs text-muted-foreground">updated {relativeTime(member.refreshed_at)}</span>;
}
