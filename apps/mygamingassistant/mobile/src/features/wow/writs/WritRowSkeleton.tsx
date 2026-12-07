import { Skeleton, useTheme } from "@platform/mobile";
import { useWindowDimensions, View } from "react-native";
import { WRITS_TEST_IDS } from "../../../constants/wowWrits";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

/** Stands in for a card: the name, the tier, the item and the total. */
export default function WritRowSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const line = (size: number, width: `${number}%`) => <Skeleton height={scaledTextHeight(size, fontScale)} width={width} />;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={WRITS_TEST_IDS.card}
    >
      {line(fontSize.md, "70%")}
      {line(fontSize.sm, "25%")}
      {line(fontSize.sm, "15%")}
      {line(fontSize.md, "55%")}
      {line(fontSize.xl, "35%")}
      {line(fontSize.sm, "70%")}
    </View>
  );
}
