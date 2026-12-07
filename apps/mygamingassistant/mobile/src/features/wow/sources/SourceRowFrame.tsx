import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";

/** One ruled row of a source list: a line or two of what and where. */
export default function SourceRowFrame({ children }: { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return <View style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>{children}</View>;
}
