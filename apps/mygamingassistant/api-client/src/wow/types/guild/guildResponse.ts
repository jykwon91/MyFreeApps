import type { GuildMember } from "./guildMember";
import type { GuildMilestone } from "./guildMilestone";
import type { GuildUnlistedMember } from "./guildUnlistedMember";

/** A stored WoW Forever guild (GET /api/wow/guilds/{slug}). */
export interface GuildResponse {
  slug: string;
  name: string;
  /** alliance / horde */
  faction: string;
  /** Blizzard's roster count at the last refresh, plus members whose own newer profile says they joined, minus those whose newer profile says they left; null before the first. With the roster's entries known it is exactly members + unlisted_members. */
  roster_size: number | null;
  roster_updated_at: string | null;
  /** Roster entries with no member on the page, as of `roster_updated_at`, highest rank first. Empty when the entries aren't known (then `roster_size` is Blizzard's count); otherwise members + unlisted_members = roster_size. */
  unlisted_members: GuildUnlistedMember[];
  /** The last refresh failed; the members are from roster_updated_at. */
  refresh_failed: boolean;
  /** When the last failed refresh happened; changes with each failed try. */
  refresh_failed_at: string | null;
  /** This guild has a "Refresh now" button (only the operator's own guild does). */
  can_refresh: boolean;
  /** "Refresh now" works from this moment on; null when no one has asked for the roster yet. */
  refresh_available_at: string | null;
  /** Blizzard no longer has this guild. */
  gone: boolean;
  /** The gains boards' window: each member's baseline is their newest stored day at least this many days old. */
  gains_window_days: number;
  members: GuildMember[];
  /** Milestones someone was first to reach, earliest first. */
  milestones: GuildMilestone[];
}
