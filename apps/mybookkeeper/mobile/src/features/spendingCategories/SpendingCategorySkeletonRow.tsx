import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

/** Mirrors a row: the name, then its buttons. */
export default function SpendingCategorySkeletonRow() {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Skeleton height={20} width="50%" />
      <Skeleton height={44} width="100%" />
    </View>
  );
}
