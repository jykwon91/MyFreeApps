/**
 * Simulated members' cards with the kits and quest / vendor enchants: the simulation only runs crafts, so a
 * slot it has an enchant card for names them as not simulated, and a slot it has none for gets their own card.
 */
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/** As many as a card shows options. */
const NAMED = 2;

const slotKey = ({ options: [best] }: GuildSlotOptions) => `${best.beneficiary.slug}|${best.slot.blizzard_slot}`;

export function mergeApplierSlots(
  simSlots: readonly GuildSlotOptions[],
  applierSlots: readonly GuildSlotOptions[],
): GuildSlotOptions[] {
  const byKey = new Map(applierSlots.map((slot) => [slotKey(slot), slot]));
  const merged = simSlots.map((slot) => {
    if (slot.options[0].type !== "enchant") return slot;
    const extra = byKey.get(slotKey(slot));
    if (!extra) return slot;
    byKey.delete(slotKey(slot));
    return { ...slot, notSimulated: extra.options.slice(0, NAMED).map((option) => option.proposed.name) };
  });
  return [...merged, ...byKey.values()];
}
