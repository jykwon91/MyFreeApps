import { contrastRatio } from "../../test-support/contrastRatio";
import { darkColors, lightColors } from "../theme/colors";
import type { ButtonVariant } from "../types/ButtonVariant";
import { buttonBackground, buttonForeground } from "../utils/buttonColors";

const AA_TEXT = 4.5;
const VARIANTS: ButtonVariant[] = ["primary", "secondary", "ghost", "destructive"];
const THEMES = { light: lightColors, dark: darkColors };

describe.each(Object.entries(THEMES))("%s theme button colors", (_scheme, colors) => {
  // A transparent button sits on the page, so its label is checked against each surface it can be on.
  const surfaceOf = (variant: ButtonVariant, isDisabled: boolean): string[] => {
    const background = buttonBackground(variant, colors, isDisabled);
    return background === "transparent" ? [colors.background, colors.card, colors.muted] : [background];
  };

  describe.each([false, true])("disabled: %s", (isDisabled) => {
    it.each(VARIANTS)("%s label meets AA on its background", (variant) => {
      const label = buttonForeground(variant, colors, isDisabled);
      for (const surface of surfaceOf(variant, isDisabled)) {
        expect(contrastRatio(label, surface)).toBeGreaterThanOrEqual(AA_TEXT);
      }
    });
  });

  it.each(VARIANTS)("%s looks different when disabled", (variant) => {
    const enabled = [buttonBackground(variant, colors), buttonForeground(variant, colors)];
    const disabled = [buttonBackground(variant, colors, true), buttonForeground(variant, colors, true)];
    // Ghost keeps its muted label (already AA), so it is the fill that tells it apart.
    expect(disabled).not.toEqual(enabled);
  });
});
