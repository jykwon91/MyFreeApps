import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { SimResistSchool } from "../../../types/guild/sim/simResistSchool";

/** Whether any member has something to try for this school's fight. A member with nothing has no fight for it, but a stored empty one says the same. */
export function hasResistResults(school: SimResistSchool, simulated: ReadonlyMap<string, GuildSimMember>): boolean {
  return [...simulated.values()].some((member) => member.resistance.some((entry) => entry.school === school && entry.slots.length > 0));
}
