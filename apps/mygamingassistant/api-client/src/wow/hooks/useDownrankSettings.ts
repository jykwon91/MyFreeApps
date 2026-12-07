import { useCallback, useMemo, useState } from "react";
import { DOWNRANK_BONUS_STORAGE_KEY } from "../data/downrank/downrankConfig";
import { usePlayerOverrides, usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { playerSettingsFromCharacter } from "../lib/character/characterPlayerSettings";
import { selectCharacter } from "../lib/character/selectCharacter";
import {
  parseDownrankSettings,
  patchDownrankParams,
  resetDownrankParams,
  type DownrankFallback,
} from "../lib/downrank/downrankParams";
import { parseSavedDownrankBonus } from "../lib/downrank/parseSavedDownrankBonus";
import { readStored, writeStored } from "../lib/platform/deviceStorage";
import type { CharacterDefaultState } from "../types/character/characterDefaultState";
import type { DownrankFamily } from "../types/downrank/downrankFamily";
import type { DownrankSettings } from "../types/downrank/downrankSettings";
import type { SavedDownrankBonus } from "../types/downrank/savedDownrankBonus";
import { useWowSearchParams } from "./useWowSearchParams";

/**
 * The calculator's settings, kept in the URL (every change replaces history). With nothing in the URL
 * the World Map's saved class and level fill in, and follow the selected character; the calculator never writes them back.
 * The bonus is the calculator's own: a typed one is saved per kind and fills in when the URL has none.
 */
export function useDownrankSettings(
  families: readonly DownrankFamily[],
): [DownrankSettings, (patch: Partial<DownrankSettings>) => void, CharacterDefaultState | null] {
  const [params, setParams] = useWowSearchParams();
  const [player, updatePlayer] = usePlayerSettings();
  const playerOverrides = usePlayerOverrides();
  const { name, character } = useSelectedCharacter();
  // In state, not just storage: saving a 0 can leave the URL as it was.
  const [savedBonus, setSavedBonus] = useState<SavedDownrankBonus>(() =>
    readStored(DOWNRANK_BONUS_STORAGE_KEY, parseSavedDownrankBonus, {}),
  );
  // Re-read whenever the saved player changes (a different character, a level-up), not once at mount.
  const fallback = useMemo<DownrankFallback>(
    () => ({ classId: player.classId, level: player.level, bonus: savedBonus }),
    [player.classId, player.level, savedBonus],
  );
  const settings = useMemo(() => parseDownrankSettings(params, families, fallback), [params, families, fallback]);
  const base = useMemo(() => parseDownrankSettings(new URLSearchParams(), families, fallback), [families, fallback]);
  const classOf = (familyId: string) => families.find((f) => f.id === familyId)?.classId;
  // Typed over on this page (in the URL) or on another (a faction, class or level saved over the character's own).
  const overridden =
    player.characterSlug !== null &&
    (playerOverrides.length > 0 || settings.level !== base.level || classOf(settings.familyId) !== classOf(base.familyId));

  const update = useCallback(
    (patch: Partial<DownrankSettings>) => {
      if (patch.bonus !== undefined) {
        const familyId = patch.familyId ?? settings.familyId;
        const kind = families.find((f) => f.id === familyId)?.kind;
        if (kind) {
          const next = { ...savedBonus, [kind]: patch.bonus };
          writeStored(DOWNRANK_BONUS_STORAGE_KEY, next);
          setSavedBonus(next);
        }
      }
      setParams((prev) => patchDownrankParams(prev, families, fallback, patch), { replace: true });
    },
    [setParams, families, fallback, savedBonus, settings.familyId],
  );

  // Back to the character's own values everywhere: what this page's URL holds, and what was saved over them.
  const wanted = character ? playerSettingsFromCharacter(character) : null;
  const reset = useCallback(() => {
    if (wanted) selectCharacter(wanted, updatePlayer);
    setParams((prev) => resetDownrankParams(prev, families, fallback), { replace: true });
  }, [wanted, updatePlayer, setParams, families, fallback]);

  return [settings, update, name ? { characterName: name, overridden, reset: wanted ? reset : null } : null];
}
