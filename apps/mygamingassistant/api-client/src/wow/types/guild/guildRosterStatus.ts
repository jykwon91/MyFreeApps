import type { GuildUnlistedMember } from "./guildUnlistedMember";

export interface GuildRosterStatus {
  /** Roster entries with no member on the page. */
  missing: number;
  unlisted: readonly GuildUnlistedMember[];
  /** When Blizzard's roster was fetched; null before the first fetch. */
  updatedAt: string | null;
  isStale: boolean;
}
