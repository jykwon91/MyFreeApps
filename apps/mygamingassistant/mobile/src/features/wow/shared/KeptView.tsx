import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

interface KeptViewProps {
  isShown: boolean;
  children: ReactNode;
}

/**
 * One of several lists that take each other's place on a screen. Out of sight it stays laid out, so it is still
 * scrolled where it was left; nobody can see it, touch it or reach it with a screen reader. Fills its parent.
 */
export default function KeptView({ isShown, children }: KeptViewProps) {
  return (
    <View
      accessibilityElementsHidden={!isShown}
      importantForAccessibility={isShown ? "auto" : "no-hide-descendants"}
      pointerEvents={isShown ? "auto" : "none"}
      style={[StyleSheet.absoluteFill, isShown ? null : styles.outOfSight]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ outOfSight: { opacity: 0 } });
