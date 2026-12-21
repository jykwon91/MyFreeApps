import type { WowClassId } from "../../data/classes";
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { PRE_BIS_DOUBLE_SLOTS } from "../../data/preBis/preBisConfig";
import { groupUsable } from "../../gear/gearFilters";

/** How many slot cards the plan shows for a class (rings and trinkets twice), for a loading outline drawn before the plan is. */
export function preBisSlotCount(classId: WowClassId): number {
  return GEAR_SLOT_GROUPS.filter((group) => groupUsable(group, classId)).reduce((count, group) => count + (PRE_BIS_DOUBLE_SLOTS.has(group.id) ? 2 : 1), 0);
}
