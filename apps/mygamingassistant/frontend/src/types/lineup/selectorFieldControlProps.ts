import type { GameMapZoneUtilityVariant } from "./gameMapZoneUtilityVariant";
import type { SelectorFieldOption } from "./selectorFieldOption";

export interface SelectorFieldControlProps {
  variant: GameMapZoneUtilityVariant;
  label: string;
  value: string;
  placeholder: string;
  options: readonly SelectorFieldOption[];
  disabled: boolean;
  onChange: (value: string) => void;
  /** Class added to each `<option>` (form variant only). */
  optionClassName?: string;
  /** Validation message under the select. The compact variant has no room for one and ignores it. */
  error?: string;
}
