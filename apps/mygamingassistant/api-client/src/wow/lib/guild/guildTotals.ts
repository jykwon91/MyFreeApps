import { MAX_LEVEL } from "../../data/levelCap";
import type { GuildMember } from "../../types/guild/guildMember";
import type { GuildTotals } from "../../types/guild/guildTotals";

/** The members' honorable kills and dungeon clears added up (a number Blizzard didn't send counts as nothing), and how many are at the cap. */
export function guildTotals(members: readonly GuildMember[]): GuildTotals {
  return {
    honorableKills: members.reduce((sum, m) => sum + (m.honorable_kills ?? 0), 0),
    dungeonsCompleted: members.reduce((sum, m) => sum + (m.dungeon_kills ?? 0), 0),
    atCap: members.filter((m) => m.level === MAX_LEVEL).length,
    members: members.length,
  };
}
