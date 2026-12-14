import type { GuildSimMember } from "./guildSimMember";
import type { SimMemberNote } from "./simMemberNote";

export interface SimMemberSplit {
  /** Members ranked by their simulation, by slug. */
  simulated: ReadonlyMap<string, GuildSimMember>;
  notes: SimMemberNote[];
}
