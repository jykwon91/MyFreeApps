import { FIELD_COPY } from "@/constants/gameMapZoneUtilityFields";
import { applyCascadeChange } from "@/lib/lineup/gameMapZoneUtilityCascade";
import {
  isFieldDisabled,
  optionsFor,
  placeholderFor,
} from "@/lib/lineup/gameMapZoneUtilitySelectorState";
import type { GameMapZoneUtilityField } from "@/types/lineup/gameMapZoneUtilityField";
import type { GameMapZoneUtilitySelectorProps } from "@/types/lineup/gameMapZoneUtilitySelectorProps";
import SelectorFieldControl from "./SelectorFieldControl";

/**
 * The game → map → zones/utility cascade shared by the lineup upload form and
 * the review card. Renders a fragment of selects (in `fields` order) so the
 * caller controls the surrounding layout and can interleave other fields.
 */
export default function GameMapZoneUtilitySelector({
  variant,
  fields,
  value,
  options,
  onChange,
  errors,
}: GameMapZoneUtilitySelectorProps) {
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
          placeholder={placeholderFor(field, variant, options)}
          options={optionsFor(field, options)}
          disabled={isFieldDisabled(field, variant, options)}
          onChange={(id) => onChange(applyCascadeChange(value, field, id))}
          optionClassName={variant === "form" && field === "utility" ? "capitalize" : undefined}
          error={errors?.[field]}
        />
      ))}
    </>
  );
}
