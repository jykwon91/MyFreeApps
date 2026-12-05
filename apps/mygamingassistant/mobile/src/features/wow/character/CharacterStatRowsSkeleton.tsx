import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import SkeletonLine from "../../shared/SkeletonLine";

/** A boxed list of stats, standing in for CharacterStatRows. */
export default function CharacterStatRowsSkeleton({ count, testID }: { count: number; testID: string }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={testID}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.md }}>
          <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="40%" />
          <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="15%" />
        </View>
      ))}
    </View>
  );
}
