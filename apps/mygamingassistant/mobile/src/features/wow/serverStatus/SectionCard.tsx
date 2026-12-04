import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface SectionCardProps {
  title: string;
  children: ReactNode;
}

/** One boxed section of the server status screen, under its heading. */
export default function SectionCard({ title, children }: SectionCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
