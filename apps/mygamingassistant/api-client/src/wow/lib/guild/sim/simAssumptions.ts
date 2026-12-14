import { BLIZZARD_SLOT_BY_SIM_SLOT } from "../../../data/guild/guildSimConfig";
import type { SimSlot } from "../../../types/guild/sim/simSlot";
import { blizzardSlotLabel } from "../blizzardSlotLabel";

/**
 * The runner's assumptions with its slot ids ("offHand: emptied to make room") read as the character pane's
 * labels. The skill a craft needs is left out: the card already badges it.
 */
export function simAssumptions(assumptions: readonly string[], needs: string | null): string[] {
  return assumptions
    .filter((assumption) => assumption.toLowerCase() !== needs?.toLowerCase())
    .map((assumption) =>
      assumption.replace(/^([A-Za-z0-9]+):/, (prefix, slot: string) => {
        const blizzardSlot = BLIZZARD_SLOT_BY_SIM_SLOT[slot as SimSlot];
        return blizzardSlot ? `${blizzardSlotLabel(blizzardSlot)}:` : prefix;
      }),
    );
}
