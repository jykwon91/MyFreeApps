import { GEAR_SETTINGS_STORAGE_KEY, parseGearSettings } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { characterReset, isOverridden, patchGearSettings, storedGearSettings } from "@mygamingassistant/api-client/wow/lib/gear/gearSettingsBase";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { useCallback, useMemo, useState } from "react";
import { changedGearSettings } from "../utils/changedGearSettings";

const NO_FIRST_PICK: Partial<GearSettings> = {};

/**
 * The gear pages' settings (the website's, remembered on the phone under its key) for the Best gear and Playstyle builds screens. They start from the
 * last ones used, or the saved player; a selected character's class, level and faction win until typed over, and `reset` goes back
 * to them. `firstPick` (what a link asked for) starts the screen on it (kept in this screen only, until something is changed). What was changed stays in this screen's state, as the website keeps it in the URL.
 */
export function useGearSettings(firstPick: Partial<GearSettings> = NO_FIRST_PICK): [GearSettings, (patch: Partial<GearSettings>) => void, CharacterDefaultState | null] {
  const [player] = usePlayerSettings();
  const { name } = useSelectedCharacter();
  const following = player.characterSlug !== null;
  const base = useMemo(() => storedGearSettings(player), [player]);
  const [changed, setChanged] = useState<Partial<GearSettings>>(firstPick);
  const settings = useMemo(() => parseGearSettings({ ...base, ...changed }, base), [base, changed]);
  const overridden = isOverridden(following, settings, base);

  const save = useCallback(
    (next: GearSettings) => {
      writeStored(GEAR_SETTINGS_STORAGE_KEY, next);
      setChanged(changedGearSettings(base, next));
    },
    [base],
  );
  const update = useCallback((patch: Partial<GearSettings>) => save(patchGearSettings(settings, patch)), [save, settings]);
  const reset = useCallback(
    () => save(characterReset(settings, base)),
    [save, settings, base],
  );

  return [settings, update, name ? { characterName: name, overridden, reset } : null];
}
