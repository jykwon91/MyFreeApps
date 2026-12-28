import type { TextStyle } from "react-native";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import type { Theme } from "../types/Theme";

/** How `FormField` lays out its text box. A skeleton lays out the same box, so the two can't drift apart. */
export function formFieldInputStyle({ colors, spacing, fontSize }: Theme, { isMultiline, hasTrailing }: { isMultiline: boolean; hasTrailing: boolean }): TextStyle {
  return {
    minHeight: MIN_TOUCH_TARGET,
    ...(isMultiline ? { paddingTop: spacing.md, textAlignVertical: "top" as const } : null),
    paddingHorizontal: spacing.md,
    paddingRight: hasTrailing ? MIN_TOUCH_TARGET + spacing.md : spacing.md,
    color: colors.foreground,
    fontSize: fontSize.md,
  };
}
