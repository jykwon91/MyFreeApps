import { selectHelpMatches } from "../selectHelpMatches";
import { compareSimMatches } from "./compareSimMatches";
import { simSlotOptions } from "./simSlotOptions";
import type { ClientItem } from "../../../types/clientItem";
import type { CraftingFile } from "../../../types/crafting";
import type { GuildHelpMember } from "../../../types/guild/guildHelpMember";
import type { GuildHelpPick } from "../../../types/guild/guildHelpPick";
import type { GuildSlotOptions } from "../../../types/guild/guildSlotOptions";
import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { SimResistSchool } from "../../../types/guild/sim/simResistSchool";

/**
 * One school's resistance fight as Help each other cards: best and 2nd best per member and slot, the best
 * cards first. `keep` is the tab's type and member filters.
 */
export function resistPicks(
  school: SimResistSchool,
  members: readonly GuildHelpMember[],
  simulated: ReadonlyMap<string, GuildSimMember>,
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>,
  itemsById: ReadonlyMap<number, ClientItem>,
  crafters: readonly GuildHelpMember[],
  keep: (slot: GuildSlotOptions) => boolean,
): GuildHelpPick[] {
  const { enchant, gear } = simSlotOptions(members, simulated, craftingFiles, itemsById, crafters, school);
  return selectHelpMatches([...enchant, ...gear].filter(keep), compareSimMatches);
}
