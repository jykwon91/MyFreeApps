import {
  FIELD_COPY,
  LOADING_OPTIONS,
  PICK_GAME_FIRST,
  PICK_MAP_FIRST,
} from "@/constants/gameMapZoneUtilityFields";
import type { GameMapZoneUtilityField } from "@/types/lineup/gameMapZoneUtilityField";
import type { GameMapZoneUtilityOptions } from "@/types/lineup/gameMapZoneUtilityOptions";
import type { GameMapZoneUtilityVariant } from "@/types/lineup/gameMapZoneUtilityVariant";
import type { SelectorFieldOption } from "@/types/lineup/selectorFieldOption";

export function toOptions(
  items: ReadonlyArray<{ id: string; name: string }> | undefined,
): SelectorFieldOption[] {
  return (items ?? []).map((i) => ({ id: i.id, label: i.name }));
}

export function optionsFor(
  field: GameMapZoneUtilityField,
  options: GameMapZoneUtilityOptions,
): SelectorFieldOption[] {
  switch (field) {
    case "game":
      return toOptions(options.games);
    case "map":
      return toOptions(options.maps);
    case "utility":
      return toOptions(options.utilityTypes);
    case "standZone":
    case "targetZone":
      return toOptions(options.zones);
  }
}

/**
 * A dependent select is disabled until its parent is chosen and its own list
 * is current. RTK Query keeps the previous argument's data while refetching,
 * so `isFetching` must also disable: otherwise the old game's maps (or the
 * old map's zones) stay selectable and a stale id can be submitted.
 */
export function isFieldDisabled(
  field: GameMapZoneUtilityField,
  variant: GameMapZoneUtilityVariant,
  options: GameMapZoneUtilityOptions,
): boolean {
  if (field === "game") return variant === "form" && options.games === undefined;
  if (field === "map") {
    return !options.selectedGame || options.isMapsFetching || options.maps === undefined;
  }
  return !options.selectedMap || options.isMapDetailFetching || !options.hasMapDetail;
}

/** First-<option> text. Only the compact variant explains why a select is blocked or loading. */
export function placeholderFor(
  field: GameMapZoneUtilityField,
  variant: GameMapZoneUtilityVariant,
  options: GameMapZoneUtilityOptions,
): string {
  const normal = FIELD_COPY[variant][field].placeholder;
  if (variant === "form" || field === "game") return normal;
  if (field === "map") {
    if (!options.selectedGame) return PICK_GAME_FIRST;
    return options.isMapsFetching ? LOADING_OPTIONS : normal;
  }
  if (!options.selectedMap) return PICK_MAP_FIRST;
  return options.isMapDetailFetching ? LOADING_OPTIONS : normal;
}
