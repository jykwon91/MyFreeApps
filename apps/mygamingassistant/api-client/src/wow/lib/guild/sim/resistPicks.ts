import { selectHelpMatches } from "../selectHelpMatches";
import { compareSimMatches } from "./compareSimMatches";
import { simSlotOptions } from "./simSlotOptions";
import type { ClientItem } from "../../../types/clientItem";
import type { CraftingFile } from "../../../types/crafting";
import type { GuildHelpMember } from "../../../types/guild/guildHelpMember";
import type { GuildHelpSelection } from "../../../types/guild/guildHelpSelection";
import type { GuildMatch } from "../../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../../types/guild/guildSlotOptions";
import type { GuildSimMember } from "../../../types/guild/sim/guildSimMember";
import type { SimResistSchool } from "../../../types/guild/sim/simResistSchool";

/**
 * One school's resistance fight as Help each other cards: best and 2nd best per member and slot, the best
 * cards first. `keep` is the tab's type and member filters; `costOf` and `capCopper` its cost limit.
 */
export function resistPicks(
  school: SimResistSchool,
  members: readonly GuildHelpMember[],
  simulated: ReadonlyMap<string, GuildSimMember>,
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>,
  itemsById: ReadonlyMap<number, ClientItem>,
  crafters: readonly GuildHelpMember[],
  keep: (slot: GuildSlotOptions) => boolean,
  costOf: (match: GuildMatch) => number | null,
  capCopper: number | null,
): GuildHelpSelection {
  const { enchant, gear } = simSlotOptions(members, simulated, craftingFiles, itemsById, crafters, school);
  const slots = [...enchant, ...gear].filter(keep).sort((a, b) => compareSimMatches(a.options[0], b.options[0]));
  return selectHelpMatches(slots, costOf, capCopper, compareSimMatches);
}
