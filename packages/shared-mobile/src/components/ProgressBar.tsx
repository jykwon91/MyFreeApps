import { View } from "react-native";
import { useTheme } from "../theme/useTheme";
import { useToneColor } from "../theme/useToneColor";
import type { ProgressBarProps } from "../types/ProgressBarProps";

/** A thin determinate bar that a screen reader treats as one labelled progress bar with a spoken value. */
export default function ProgressBar({ completed, total, accessibilityLabel, valueText, tone = "primary" }: ProgressBarProps) {
  const { colors, radius } = useTheme();
  // Primary is the theme's own colour; the others are painted as a Chip of that tone paints them.
  const toned = useToneColor(tone === "primary" ? "neutral" : tone);
  const hasRange = total > 0;
  const now = hasRange && completed > 0 ? Math.min(completed, total) : 0;
  const share = hasRange ? now / total : 0;
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="progressbar"
      accessibilityValue={hasRange ? { min: 0, max: total, now, text: valueText } : { text: valueText }}
      style={{ height: 6, borderRadius: radius.full, backgroundColor: colors.muted, overflow: "hidden" }}
    >
      <View style={{ width: `${share * 100}%`, height: "100%", backgroundColor: tone === "primary" ? colors.primary : toned?.foreground }} />
    </View>
  );
}
