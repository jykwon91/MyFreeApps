import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface GuildHallSectionProps {
  /** The heading's picture: a line icon in the section's colour. */
  icon: ReactNode;
  title: string;
  /** A line under the heading saying what the section is. */
  note?: string;
  testID: string;
  children: ReactNode;
}

/** One boxed section of the Home tab: an icon and heading, an optional note, then its content. */
export default function GuildHallSection({ icon, title, note, testID, children }: GuildHallSectionProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          {icon}
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "700", color: colors.foreground }}>
            {title}
          </Text>
        </View>
        {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}
