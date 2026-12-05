import { WOW_CLASSES, type WowClass, type WowClassId } from "../../data/classes";
import type { DownrankFamily } from "../../types/downrank/downrankFamily";

/** The classes with a spell to work out, in the game's class order. */
export function downrankClasses(families: readonly DownrankFamily[]): WowClass[] {
  return WOW_CLASSES.filter((c) => families.some((f) => f.classId === c.id));
}

/** One class's spells. */
export function familiesOfClass(families: readonly DownrankFamily[], classId: WowClassId): DownrankFamily[] {
  return families.filter((f) => f.classId === classId);
}
