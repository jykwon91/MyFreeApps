import { Text, View } from "react-native";
import { useAnnouncement } from "../hooks/useAnnouncement";
import { useTheme } from "../theme/useTheme";
import { useToneColor } from "../theme/useToneColor";
import type { BannerProps } from "../types/BannerProps";
import BannerActionButton from "./BannerActionButton";

/**
 * For a message the user mustn't miss. It stays until the situation changes, unlike a Toast.
 * Info is for a state to know about rather than act on: it is read politely, not as an alert. A warning is read politely too.
 */
export default function Banner({ message, tone = "error", actions = [], style, announceAfterMs }: BannerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  // A warning wears the same shades as a warning Chip.
  const warning = useToneColor("warning")!;
  const palette = {
    error: { background: colors.toastErrorBackground, border: colors.toastErrorBorder, foreground: colors.toastErrorForeground },
    warning: { background: warning.background, border: warning.foreground, foreground: warning.foreground },
    success: { background: colors.toastSuccessBackground, border: colors.toastSuccessBorder, foreground: colors.toastSuccessForeground },
    info: { background: colors.toastInfoBackground, border: colors.toastInfoBorder, foreground: colors.toastInfoForeground },
  }[tone];
  const foreground = palette.foreground;
  const isInfo = tone === "info";
  useAnnouncement(message, isInfo || tone === "warning" ? "polite" : "assertive", { delayMs: announceAfterMs });

  return (
    <View
      style={[
        {
          padding: spacing.md,
          gap: spacing.xs,
          borderRadius: radius.md,
          borderWidth: 1,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
        style,
      ]}
    >
      <Text
        accessibilityRole={isInfo ? "text" : "alert"}
        style={{ color: foreground, fontSize: fontSize.sm }}
      >
        {message}
      </Text>
      {actions.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {actions.map((action) => (
            <BannerActionButton {...action} foreground={foreground} key={action.label} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
