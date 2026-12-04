import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import WowScreenFooter from "./WowScreenFooter";

interface WowScreenScrollProps {
  testID: string;
  children: ReactNode;
}

/** A scrolling WoW screen: its sections, then the footer every WoW screen ends with. */
export default function WowScreenScroll({ testID, children }: WowScreenScrollProps) {
  const { colors, spacing } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }} testID={testID}>
      {children}
      <WowScreenFooter />
    </ScrollView>
  );
}
