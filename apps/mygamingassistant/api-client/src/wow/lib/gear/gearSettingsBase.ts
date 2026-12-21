import { firstSpec } from "../../data/classes";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY, parseGearSettings } from "../../gear/gearSettings";
import { PLAYER_SETTINGS_STORAGE_KEY, parsePlayerSettings, type PlayerSettings } from "../../hooks/usePlayerSettings";
import type { GearSettings } from "../../types/gearSettings";
import { readStored } from "../platform/deviceStorage";

/** With a character selected, its class, level and faction replace the remembered ones (the spec stays when the class does). */
export function followingCharacter(settings: GearSettings, player: PlayerSettings): GearSettings {
  if (player.characterSlug === null) return settings;
  return {
    ...settings,
    classId: player.classId,
    specId: settings.classId === player.classId ? settings.specId : firstSpec(player.classId),
    level: player.level,
    faction: player.faction,
  };
}

/** Last settings used on a gear page; else class, level and faction from the saved player. The selected character wins for those three. */
export function storedGearSettings(player: PlayerSettings): GearSettings {
  const stored = readStored<GearSettings | null>(
    GEAR_SETTINGS_STORAGE_KEY,
    (raw) => (typeof raw === "object" && raw !== null ? parseGearSettings(raw as Record<string, unknown>, DEFAULT_GEAR_SETTINGS) : null),
    null,
  );
  if (stored) return followingCharacter(stored, player);
  const saved = readStored(PLAYER_SETTINGS_STORAGE_KEY, parsePlayerSettings, null);
  if (!saved) return DEFAULT_GEAR_SETTINGS;
  return {
    ...DEFAULT_GEAR_SETTINGS,
    classId: saved.classId,
    specId: firstSpec(saved.classId),
    level: saved.level,
    faction: saved.faction,
  };
}

/** A settings change: a new class takes that class's first spec unless the change names one (spec ids are only unique within a class). */
export function patchGearSettings(current: GearSettings, patch: Partial<GearSettings>): GearSettings {
  const next = { ...current, ...patch };
  if (patch.classId && patch.classId !== current.classId && patch.specId === undefined) next.specId = firstSpec(patch.classId);
  return next;
}
