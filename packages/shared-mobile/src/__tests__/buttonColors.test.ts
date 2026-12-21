import { contrastRatio } from "../../test-support/contrastRatio";
import { darkColors, lightColors } from "../theme/colors";
import type { ButtonVariant } from "../types/ButtonVariant";
import type { ThemeColors } from "../types/ThemeColors";
import { buttonBackground, buttonBorder, buttonForeground } from "../utils/buttonColors";

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;
// How far apart two fills or two labels must be to read as a different state.
const STATE_CUE = 1.3;
const VARIANTS: ButtonVariant[] = ["primary", "secondary", "ghost", "destructive"];
const THEMES = { light: lightColors, dark: darkColors };

interface Look {
  fill: string;
  label: string;
  border: string;
}

const lookOf = (variant: ButtonVariant, colors: ThemeColors, isDisabled: boolean): Look => ({
  fill: buttonBackground(variant, colors, isDisabled),
  label: buttonForeground(variant, colors, isDisabled),
  border: buttonBorder(variant, colors, isDisabled),
});

// A transparent fill shows the page, so measure it as the page.
const solid = (color: string, colors: ThemeColors): string => (color === "transparent" ? colors.background : color);

/** The strongest cue that tells `disabled` from `enabled`, as a contrast ratio. */
function strongestCue(enabled: Look, disabled: Look, colors: ThemeColors): number {
  const fill = contrastRatio(solid(disabled.fill, colors), solid(enabled.fill, colors));
  const label = contrastRatio(disabled.label, enabled.label);
  // An outline that wasn't there is a shape cue, measured against the page it sits on.
  const outline =
    disabled.border !== enabled.border && enabled.border === "transparent"
      ? contrastRatio(disabled.border, colors.background)
      : 1;
  return Math.max(fill, label, outline);
}

/** How well the button's own shape (fill or outline) stands out from a surface it sits on. */
function visibleOnSurface(look: Look, surface: string, colors: ThemeColors): number {
  const fill = look.fill === "transparent" ? 1 : contrastRatio(look.fill, solid(surface, colors));
  const outline = look.border === "transparent" ? 1 : contrastRatio(look.border, surface);
  return Math.max(fill, outline);
}

describe.each(Object.entries(THEMES))("%s theme button colors", (_scheme, colors) => {
  // A transparent button sits on the page, so its label is checked against each surface it can be on.
  const surfaces = (look: Look): string[] =>
    look.fill === "transparent" ? [colors.background, colors.card, colors.muted] : [look.fill];

  describe.each([false, true])("disabled: %s", (isDisabled) => {
    it.each(VARIANTS)("%s label meets AA on its background", (variant) => {
      const look = lookOf(variant, colors, isDisabled);
      for (const surface of surfaces(look)) {
        expect(contrastRatio(look.label, surface)).toBeGreaterThanOrEqual(AA_TEXT);
      }
    });
  });

  it.each(VARIANTS)("%s disabled button stands out from every surface it can sit on", (variant) => {
    const look = lookOf(variant, colors, true);
    for (const surface of [colors.background, colors.card, colors.muted]) {
      expect(visibleOnSurface(look, surface, colors)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    }
  });

  it.each(VARIANTS)("%s looks clearly different when disabled", (variant) => {
    const cue = strongestCue(lookOf(variant, colors, false), lookOf(variant, colors, true), colors);
    expect(cue).toBeGreaterThanOrEqual(STATE_CUE);
  });
});

describe("the measures reject the first, fill-only look", () => {
  // The first fix: muted fill and muted label, no outline.
  const fillOnly = (variant: ButtonVariant): Look => ({
    ...lookOf(variant, lightColors, true),
    border: buttonBorder(variant, lightColors, false),
  });

  it("rejects the fill-only look for a light ghost button, which was the same as enabled", () => {
    expect(strongestCue(lookOf("ghost", lightColors, false), fillOnly("ghost"), lightColors)).toBeLessThan(STATE_CUE);
  });

  it("a light disabled primary on the page is not visible enough", () => {
    expect(visibleOnSurface(fillOnly("primary"), lightColors.background, lightColors)).toBeLessThan(AA_NON_TEXT);
  });
});
