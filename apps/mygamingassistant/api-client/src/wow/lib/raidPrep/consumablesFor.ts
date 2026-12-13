import { roleFor, type SpecRole, type WowClassId } from "../../data/classes";
import type { ConsumableRow } from "../../types/raidPrep/consumableRow";
import type { RaidPrepData } from "../../types/raidPrep/raidPrepData";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

const SELECTOR_ROLE: Readonly<Record<SpecRole, string>> = {
  melee: "dps_physical",
  ranged: "dps_physical",
  caster: "dps_caster",
  healer: "healer",
  tank: "tank",
};

/** The raid's consumables for a class and spec, essential first. */
export function consumablesFor(data: RaidPrepData, raid: RaidPrepKey, classId: WowClassId, specId: string): readonly ConsumableRow[] {
  return data.consumables[raid][classId]?.[SELECTOR_ROLE[roleFor(classId, specId)]] ?? [];
}
