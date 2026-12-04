import type { GuildTitle } from "./guildTitle";
import type { SkippedGuildTitle } from "./skippedGuildTitle";

/** Every title the guild's members hold, and the ones skipped for a big tie. */
export interface GuildTitles {
  /** Rarest first; within a tier, all-time titles, then professions, then this week's. */
  awarded: GuildTitle[];
  skipped: SkippedGuildTitle[];
  /** A member's titles in that same order. */
  bySlug: ReadonlyMap<string, readonly GuildTitle[]>;
}
