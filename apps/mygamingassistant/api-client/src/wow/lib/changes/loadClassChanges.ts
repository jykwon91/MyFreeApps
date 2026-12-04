import { classChangesFor } from "./classChangesFor";
import { loadClassChangeCategory } from "./loadClassChangeCategory";
import type { WowClassId } from "../../data/classes";
import type { ClassChanges } from "../../types/changes/classChanges";

/** One class's changed talents and class spells, in the generator's order. */
export function loadClassChanges(classId: WowClassId): Promise<ClassChanges> {
  return Promise.all([loadClassChangeCategory("talents"), loadClassChangeCategory("spells")]).then(([talents, spells]) => ({
    talents: classChangesFor(talents, classId),
    spells: classChangesFor(spells, classId),
  }));
}
