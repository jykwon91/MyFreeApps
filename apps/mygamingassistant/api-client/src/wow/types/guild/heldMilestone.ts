import type { GuildMember } from "./guildMember";
import type { GuildMilestoneDef } from "./guildMilestoneDef";

/** A claimed milestone whose holder is on the roster. */
export interface HeldMilestone {
  def: GuildMilestoneDef;
  member: GuildMember;
  /** The UTC day we first saw them reach it. */
  day: string;
}
