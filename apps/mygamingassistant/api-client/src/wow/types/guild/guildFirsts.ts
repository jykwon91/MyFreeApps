import type { GuildFirst } from "./guildFirst";

/** The Firsts showcase: every first that has a holder on the roster, and the goals nobody has reached. */
export interface GuildFirsts {
  /** Newest first; finished races (no date) last. */
  claimed: GuildFirst[];
  /** Milestone goals nobody has claimed yet ("Max Fishing"), in the milestones' order. */
  unclaimed: string[];
}
