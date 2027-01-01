import type { GameMapZoneUtilityField } from "./gameMapZoneUtilityField";
import type { GameMapZoneUtilityOptions } from "./gameMapZoneUtilityOptions";
import type { GameMapZoneUtilityValue } from "./gameMapZoneUtilityValue";
import type { GameMapZoneUtilityVariant } from "./gameMapZoneUtilityVariant";

export interface GameMapZoneUtilitySelectorProps {
  variant: GameMapZoneUtilityVariant;
  /** Which selects to render, in DOM order. */
  fields: readonly GameMapZoneUtilityField[];
  value: GameMapZoneUtilityValue;
  options: GameMapZoneUtilityOptions;
  /** Receives the next value with dependent ids already reset. */
  onChange: (next: GameMapZoneUtilityValue) => void;
  /** Validation message shown under a field. The compact variant ignores it. */
  errors?: Partial<Record<GameMapZoneUtilityField, string>>;
}
