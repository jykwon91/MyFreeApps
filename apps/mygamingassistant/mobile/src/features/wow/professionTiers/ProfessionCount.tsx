import { Skeleton, useTheme } from "@platform/mobile";
import { Text, useWindowDimensions, View } from "react-native";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

interface ProfessionCountProps {
  /** "Showing 12 of 150"; undefined while it can't be told yet. */
  count: string | undefined;
  /** Whether the answer is on its way: a bar of the same height stands in for the count. */
  isPending: boolean;
  testID: string;
}

/** How many rows pass the filters. */
export default function ProfessionCount({ count, isPending, testID }: ProfessionCountProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  if (count !== undefined) {
    return (
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={testID}>
        {count}
      </Text>
    );
  }
  if (!isPending) return null;
  return (
    <View style={{ paddingVertical: spacing.xs / 2 }} testID={testID}>
      <Skeleton height={scaledTextHeight(fontSize.sm, fontScale)} width="40%" />
    </View>
  );
}
