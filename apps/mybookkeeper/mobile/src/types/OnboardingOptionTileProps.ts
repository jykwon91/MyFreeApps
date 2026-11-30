import type { TaxOption } from "@mybookkeeper/api-client/types/tax-profile/TaxOption";

export interface OnboardingOptionTileProps {
  option: TaxOption;
  isSelected: boolean;
  /** A checkbox for one of several picks, a radio for one of a set. */
  kind: "checkbox" | "radio";
  onPress: () => void;
  disabled: boolean;
  testID: string;
}
