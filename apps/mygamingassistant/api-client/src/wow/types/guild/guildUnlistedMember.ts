/** A roster entry with no member on the page (one of GET /api/wow/guilds/{slug}'s `unlisted_members`). */
export interface GuildUnlistedMember {
  /** Straight from Blizzard's roster at `roster_updated_at`; null for an entry it listed without a name. */
  name: string | null;
  level: number | null;
  /** 0 = guild master; null when the entry had no usable rank. */
  rank: number | null;
  /** Blizzard listed this character more than once; this is a repeat of an entry already counted. */
  listed_twice: boolean;
}
