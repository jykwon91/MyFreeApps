import type { ButtonVariant } from "../types/ButtonVariant";
import type { ThemeColors } from "../types/ThemeColors";

// A disabled button is drawn in solid theme tokens, never faded with opacity: fading the label
// and its fill together left dark text on a dark fill in the dark theme. Every variant gets the
// same muted fill and muted label, a pair __tests__/contrast.test.ts holds to AA.
export function buttonBackground(variant: ButtonVariant, colors: ThemeColors, isDisabled = false): string {
  if (isDisabled) return colors.muted;
  switch (variant) {
    case "primary":
      return colors.primary;
    case "destructive":
      return colors.destructive;
    case "secondary":
    case "ghost":
      return "transparent";
  }
}

export function buttonForeground(variant: ButtonVariant, colors: ThemeColors, isDisabled = false): string {
  if (isDisabled) return colors.mutedForeground;
  switch (variant) {
    case "primary":
      return colors.primaryForeground;
    case "destructive":
      return colors.destructiveForeground;
    case "secondary":
      return colors.foreground;
    case "ghost":
      return colors.mutedForeground;
  }
}
