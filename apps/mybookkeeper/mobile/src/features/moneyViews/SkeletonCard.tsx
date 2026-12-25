import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";

interface SkeletonCardProps {
  children: ReactNode;
  testID?: string;
  /** The loaded card's padding; most are HomeCards (large). */
  padding?: "md" | "lg";
  /** The loaded card's gap; HomeCard's is medium. */
  gap?: "sm" | "md";
}

/** The outline of a loaded card while it loads: the same border, padding and gap as the card it stands in for, so the page doesn't shift. */
export default function SkeletonCard({ children, testID, padding = "lg", gap = "md" }: SkeletonCardProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ gap: spacing[gap], borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing[padding] }} testID={testID}>
      {children}
    </View>
  );
}
