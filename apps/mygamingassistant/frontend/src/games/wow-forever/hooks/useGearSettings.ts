import { useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLiveLocation } from "@platform/ui";
import { GEAR_SETTINGS_STORAGE_KEY, GEAR_URL_PARAMS, parseGearSettings } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { patchGearSettings, storedGearSettings } from "@mygamingassistant/api-client/wow/lib/gear/gearSettingsBase";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { isSameGearPage } from "@/games/wow-forever/lib/isSameGearPage";

function fromParams(params: URLSearchParams): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [field, key] of Object.entries(GEAR_URL_PARAMS)) {
    const value = params.get(key);
    if (value !== null) raw[field] = value;
  }
  return raw;
}

/**
 * The URL carries every setting, except class / level / faction where they match the selected character's
 * own (`base`). Whatever it leaves out is read from the saved settings, so "off" and "no level" are written too.
 */
function toParams(s: GearSettings, base: GearSettings | null): Record<string, string> {
  const same = (field: "classId" | "specId" | "level" | "faction") => base !== null && s[field] === base[field];
  const out: Record<string, string> = { [GEAR_URL_PARAMS.view]: s.view };
  if (!same("classId") || !same("specId")) {
    out[GEAR_URL_PARAMS.classId] = s.classId;
    out[GEAR_URL_PARAMS.specId] = s.specId;
  }
  if (!same("faction")) out[GEAR_URL_PARAMS.faction] = s.faction;
  if (!same("level")) out[GEAR_URL_PARAMS.level] = s.level === null ? "" : String(s.level);
  out[GEAR_URL_PARAMS.includePvp] = s.includePvp ? "1" : "0";
  return out;
}

/** The settings' query string, keeping any other keys the page put there (a playstyle's picked stat). */
function searchFor(current: URLSearchParams, next: Record<string, string>): string {
  const params = new URLSearchParams(current);
  for (const key of Object.values(GEAR_URL_PARAMS)) params.delete(key);
  for (const [key, value] of Object.entries(next)) params.set(key, value);
  return `?${params.toString()}`;
}

/**
 * Best gear settings. The URL holds them (a link shares the exact question)
 * and they're remembered for the next visit. Switching table (`view`) adds a
 * history entry so Back returns to the other table; everything else replaces.
 * Choosing a view leaves a share link's fragment; any other change keeps it.
 * Each change applies to the newest URL, which may not have rendered yet.
 */
export function useGearSettings(): [GearSettings, (patch: Partial<GearSettings>) => void, CharacterDefaultState | null] {
  const [params] = useSearchParams();
  const readLocation = useLiveLocation(isSameGearPage);
  const navigate = useNavigate();
  const [player] = usePlayerSettings();
  const { name } = useSelectedCharacter();
  const following = player.characterSlug !== null;
  const base = useMemo(() => storedGearSettings(player), [player]);
  const settings = useMemo(() => parseGearSettings(fromParams(params), base), [params, base]);
  const overridden = following && (settings.classId !== base.classId || settings.level !== base.level || settings.faction !== base.faction);

  const go = useCallback(
    (change: (current: GearSettings) => GearSettings, choosesView: boolean) => {
      const { pathname, search, hash } = readLocation();
      const query = new URLSearchParams(search);
      const current = parseGearSettings(fromParams(query), base);
      const next = change(current);
      writeStored(GEAR_SETTINGS_STORAGE_KEY, next);
      navigate(
        { pathname, search: searchFor(query, toParams(next, following ? base : null)), hash: choosesView ? "" : hash },
        { replace: !choosesView || next.view === current.view },
      );
    },
    [base, following, navigate, readLocation],
  );

  const update = useCallback(
    (patch: Partial<GearSettings>) =>
      go((current) => patchGearSettings(current, patch), patch.view !== undefined),
    [go],
  );

  const reset = useCallback(
    () => go((current) => ({ ...current, classId: base.classId, specId: base.specId, level: base.level, faction: base.faction }), false),
    [base, go],
  );

  return [settings, update, name ? { characterName: name, overridden, reset } : null];
}
