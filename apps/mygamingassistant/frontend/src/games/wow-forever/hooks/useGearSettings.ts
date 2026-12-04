import { useCallback, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLiveLocation } from "@platform/ui";
import { firstSpec } from "@mygamingassistant/api-client/wow/data/classes";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY, GEAR_URL_PARAMS, parseGearSettings } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import {
  PLAYER_SETTINGS_STORAGE_KEY,
  parsePlayerSettings,
  usePlayerSettings,
  type PlayerSettings,
} from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { isSameGearPage } from "@/games/wow-forever/lib/isSameGearPage";

/** With a character selected, its class, level and faction replace the remembered ones (the spec stays when the class does). */
function followingCharacter(settings: GearSettings, player: PlayerSettings): GearSettings {
  if (player.characterSlug === null) return settings;
  return {
    ...settings,
    classId: player.classId,
    specId: settings.classId === player.classId ? settings.specId : firstSpec(player.classId),
    level: player.level,
    faction: player.faction,
  };
}

/** Last settings used here; else class, level and faction from the World Map "You" section. The selected character wins for those three. */
function storedSettings(player: PlayerSettings): GearSettings {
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

function fromParams(params: URLSearchParams): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [field, key] of Object.entries(GEAR_URL_PARAMS)) {
    const value = params.get(key);
    if (value !== null) raw[field] = value;
  }
  return raw;
}

/** The URL carries the view, and class / level / faction (the character's own when `base` is given) only where they differ from `base`. */
function toParams(s: GearSettings, base: GearSettings | null): Record<string, string> {
  const same = (field: "classId" | "specId" | "level" | "faction") => base !== null && s[field] === base[field];
  const out: Record<string, string> = { [GEAR_URL_PARAMS.view]: s.view };
  if (!same("classId") || !same("specId")) {
    out[GEAR_URL_PARAMS.classId] = s.classId;
    out[GEAR_URL_PARAMS.specId] = s.specId;
  }
  if (!same("faction")) out[GEAR_URL_PARAMS.faction] = s.faction;
  if (!same("level")) {
    // A level cleared over the character's own is sent empty: "none", not "the character's".
    if (s.level !== null) out[GEAR_URL_PARAMS.level] = String(s.level);
    else if (base !== null) out[GEAR_URL_PARAMS.level] = "";
  }
  if (s.includePvp) out[GEAR_URL_PARAMS.includePvp] = "1";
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
  const base = useMemo(() => storedSettings(player), [player]);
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
      go((current) => {
        const next = { ...current, ...patch };
        // Spec ids are only unique within a class.
        if (patch.classId && patch.classId !== current.classId && patch.specId === undefined) {
          next.specId = firstSpec(patch.classId);
        }
        return next;
      }, patch.view !== undefined),
    [go],
  );

  const reset = useCallback(
    () => go((current) => ({ ...current, classId: base.classId, specId: base.specId, level: base.level, faction: base.faction }), false),
    [base, go],
  );

  return [settings, update, name ? { characterName: name, overridden, reset } : null];
}
