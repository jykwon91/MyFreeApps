import { useCallback, useMemo } from "react";
import { DOWNRANK_LEVEL_PARAM, DOWNRANK_SPELL_PARAM } from "../data/downrank/downrankConfig";
import { usePlayerSettings } from "./usePlayerSettings";
import { useSelectedCharacter } from "./useSelectedCharacter";
import { parseDownrankSettings, writeDownrankSettings, type DownrankFallback } from "../lib/downrank/downrankParams";
import type { CharacterDefaultState } from "../types/character/characterDefaultState";
import type { DownrankFamily } from "../types/downrank/downrankFamily";
import type { DownrankSettings } from "../types/downrank/downrankSettings";
import { useWowSearchParams } from "./useWowSearchParams";

/**
 * The calculator's settings, kept in the URL (every change replaces history). With nothing in the URL
 * the World Map's saved class and level fill in, and follow the selected character; the calculator never writes them back.
 */
export function useDownrankSettings(
  families: readonly DownrankFamily[],
): [DownrankSettings, (patch: Partial<DownrankSettings>) => void, CharacterDefaultState | null] {
  const [params, setParams] = useWowSearchParams();
  const [player] = usePlayerSettings();
  const { name } = useSelectedCharacter();
  // Re-read whenever the saved player changes (a different character, a level-up), not once at mount.
  const fallback = useMemo<DownrankFallback>(() => ({ classId: player.classId, level: player.level }), [player.classId, player.level]);
  const settings = useMemo(() => parseDownrankSettings(params, families, fallback), [params, families, fallback]);
  const base = useMemo(() => parseDownrankSettings(new URLSearchParams(), families, fallback), [families, fallback]);
  const classOf = (familyId: string) => families.find((f) => f.id === familyId)?.classId;
  const overridden = player.characterSlug !== null && (settings.level !== base.level || classOf(settings.familyId) !== classOf(base.familyId));

  const update = useCallback(
    (patch: Partial<DownrankSettings>) =>
      setParams((prev) => writeDownrankSettings(prev, { ...parseDownrankSettings(prev, families, fallback), ...patch }), {
        replace: true,
      }),
    [setParams, families, fallback],
  );

  const reset = useCallback(
    () =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(DOWNRANK_SPELL_PARAM);
          next.delete(DOWNRANK_LEVEL_PARAM);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return [settings, update, name ? { characterName: name, overridden, reset } : null];
}
