import type { GameMapZoneUtilityVariant } from "./gameMapZoneUtilityVariant";

export interface SelectorFieldOption {
  id: string;
  label: string;
}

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
  error?: string;
}
