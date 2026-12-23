import {
  FIELD_COPY,
  LOADING_OPTIONS,
  PICK_GAME_FIRST,
  PICK_MAP_FIRST,
} from "@/constants/gameMapZoneUtilityFields";
import { applyCascadeChange } from "@/lib/lineup/gameMapZoneUtilityCascade";
import type { GameMapZoneUtilityField } from "@/types/lineup/gameMapZoneUtilityField";
import type { GameMapZoneUtilitySelectorProps } from "@/types/lineup/gameMapZoneUtilitySelectorProps";
import type { SelectorFieldOption } from "@/types/lineup/selectorFieldControlProps";
import SelectorFieldControl from "./SelectorFieldControl";

function toOptions(items: ReadonlyArray<{ id: string; name: string }> | undefined): SelectorFieldOption[] {
  return (items ?? []).map((i) => ({ id: i.id, label: i.name }));
}

/**
 * The game → map → zones/utility cascade shared by the lineup upload form and
 * the review card. Renders a fragment of selects (in `fields` order) so the
 * caller controls the surrounding layout and can interleave other fields.
 *
 * `compact` also shows "pick a … first" / "Loading…" hints in the first option;
 * `form` waits on the data itself (a select is disabled until its list loads).
 */
export default function GameMapZoneUtilitySelector({
  variant,
  fields,
  value,
  options,
  onChange,
  errors,
}: GameMapZoneUtilitySelectorProps) {
  const compact = variant === "compact";
  const mapBlocked = !options.selectedGame;
  const detailBlocked = !options.selectedMap;
  const mapsLoading = compact ? options.isMapsFetching : options.maps === undefined;
  const detailLoading = compact ? options.isMapDetailFetching : !options.hasMapDetail;

  function placeholderFor(field: GameMapZoneUtilityField): string {
    const normal = FIELD_COPY[variant][field].placeholder;
    if (!compact) return normal;
    if (field === "map") {
      if (mapBlocked) return PICK_GAME_FIRST;
      return options.isMapsFetching ? LOADING_OPTIONS : normal;
    }
    if (field === "game") return normal;
    if (detailBlocked) return PICK_MAP_FIRST;
    return options.isMapDetailFetching ? LOADING_OPTIONS : normal;
  }

  function disabledFor(field: GameMapZoneUtilityField): boolean {
    if (field === "game") return !compact && options.games === undefined;
    if (field === "map") return mapBlocked || mapsLoading;
    return detailBlocked || detailLoading;
  }

  function optionsFor(field: GameMapZoneUtilityField): SelectorFieldOption[] {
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

  const valueFor: Record<GameMapZoneUtilityField, string> = {
    game: value.gameId,
    map: value.mapId,
    standZone: value.standZoneId,
    targetZone: value.targetZoneId,
    utility: value.utilityTypeId,
  };

  return (
    <>
      {fields.map((field) => (
        <SelectorFieldControl
          key={field}
          variant={variant}
          label={FIELD_COPY[variant][field].label}
          value={valueFor[field]}
          placeholder={placeholderFor(field)}
          options={optionsFor(field)}
          disabled={disabledFor(field)}
          onChange={(id) => onChange(applyCascadeChange(value, field, id))}
          optionClassName={!compact && field === "utility" ? "capitalize" : undefined}
          error={errors?.[field]}
        />
      ))}
    </>
  );
}
