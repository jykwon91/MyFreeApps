import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

/** The settings in `next` that differ from `base`: a class changed by the player stays changed when the character it began from changes. */
export function changedGearSettings(base: GearSettings, next: GearSettings): Partial<GearSettings> {
  const changed: Partial<GearSettings> = {};
  if (next.classId !== base.classId) changed.classId = next.classId;
  if (next.specId !== base.specId) changed.specId = next.specId;
  if (next.level !== base.level) changed.level = next.level;
  if (next.faction !== base.faction) changed.faction = next.faction;
  if (next.view !== base.view) changed.view = next.view;
  if (next.includePvp !== base.includePvp) changed.includePvp = next.includePvp;
  return changed;
}
