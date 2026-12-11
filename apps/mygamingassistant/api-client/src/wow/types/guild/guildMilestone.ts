/** A guild milestone someone was first to reach (one of GET /api/wow/guilds/{slug}'s `milestones`). */
export interface GuildMilestone {
  /** "all-dungeons" or "max-<profession>": a `GuildMilestoneDef.key`. */
  key: string;
  /** The holder's character slug; they may have left the guild since (then nothing is shown for them). */
  slug: string;
  /** The UTC day we first SAW them meet it ("2026-11-12"): we only see a member on the days they are looked up. */
  first_seen_day: string;
}
