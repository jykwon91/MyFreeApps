import { GUILD_MILESTONES } from "../../data/guild/guildMilestones";
import type { GuildMember } from "../../types/guild/guildMember";
import type { GuildMilestone } from "../../types/guild/guildMilestone";
import type { HeldMilestone } from "../../types/guild/heldMilestone";

/**
 * Each claimed milestone whose holder is still on the roster, in the milestones' own order. A holder who left the
 * guild (or is gone) keeps their record but is skipped here; a key the site has no definition for is skipped too.
 */
export function heldMilestones(milestones: readonly GuildMilestone[], members: readonly GuildMember[]): HeldMilestone[] {
  const membersBySlug = new Map(members.map((m) => [m.slug, m]));
  return GUILD_MILESTONES.flatMap((def) => {
    const claim = milestones.find((m) => m.key === def.key);
    const member = claim && membersBySlug.get(claim.slug);
    return claim && member ? [{ def, member, day: claim.first_seen_day }] : [];
  });
}
