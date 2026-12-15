import type { GuildSimSlot } from "./guildSimSlot";
import type { SimResistSchool } from "./simResistSchool";

/** A member's results in one school's resistance fight. */
export interface GuildSimResistance {
  school: SimResistSchool;
  /** The member's resistance to it from what they wear now. */
  worn: number;
  slots: GuildSimSlot[];
}
