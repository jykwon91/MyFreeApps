import type { ReactNode } from "react";

export interface ChipButtonProps {
  label: string;
  /** What a screen reader says, when the label alone isn't enough. */
  accessibilityLabel?: string;
  onPress: () => void;
  /** Makes it a switch, on or off, rather than a plain button. */
  isChecked?: boolean;
  /** With `isChecked`: one of a group of which exactly one is picked, so it reads as a radio button, not a checkbox. */
  isSingleChoice?: boolean;
  disabled?: boolean;
  /** A small decorative picture before the label. */
  icon?: ReactNode;
}
