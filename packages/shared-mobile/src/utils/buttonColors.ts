import type { ButtonVariant } from "../types/ButtonVariant";
import type { ThemeColors } from "../types/ThemeColors";

// A disabled button is drawn in solid theme tokens, never faded with opacity: fading the label
// and its fill together left dark text on a dark fill in the dark theme. Every variant gets the
// same look: a muted fill, a muted label and a hairline `inputBorder` outline. The fill alone is
// too faint to tell the state (muted is 1.09:1 against the light page), so the outline is the cue
// that is not colour: it makes a disabled ghost a box and a disabled primary a grey outlined pill.
// Secondary already had that outline, so a disabled secondary differs from an enabled one by its
// lighter label (3.9:1 apart in light, 2.45:1 in dark) and a faint muted fill (1.09:1 and 1.37:1
// against the page). That label shift is enough on purpose: it is the same lightness cue every
// disabled control uses, it clears the 1.3:1 floor in buttonColors.test.ts, and it showed clearly
// on the iOS simulator in both themes.
// __tests__/contrast.test.ts holds the label to AA and the outline to 3:1 on every surface, and
// __tests__/buttonColors.test.ts holds the disabled look measurably apart from the enabled one.
// Dark `inputBorder` on `muted` is 3.07:1, only 0.07 above the 3:1 floor, so a change to either
// dark token can fail those tests; that guard is intended.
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

// Every button reserves the 1px border so the disabled outline doesn't resize it.
export function buttonBorder(variant: ButtonVariant, colors: ThemeColors, isDisabled = false): string {
  return isDisabled || variant === "secondary" ? colors.inputBorder : "transparent";
}
