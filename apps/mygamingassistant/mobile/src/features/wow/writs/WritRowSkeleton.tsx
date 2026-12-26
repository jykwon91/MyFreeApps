import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { useWindowDimensions, View } from "react-native";
import { WRITS_TEST_IDS } from "../../../constants/wowWrits";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

/** Stands in for a card: the name, the tier, the item and the total. The name and item bars are as tall as the touch-target links they stand in for. */
export default function WritRowSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const line = (size: number, width: `${number}%`) => <Skeleton height={scaledTextHeight(size, fontScale)} width={width} />;
  // An item name is a touch target, so the bar that stands in for it is as tall.
  const nameLine = (width: `${number}%`) => <Skeleton height={Math.max(MIN_TOUCH_TARGET, scaledTextHeight(fontSize.md, fontScale))} width={width} testID={WRITS_TEST_IDS.skeletonLink} />;
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={WRITS_TEST_IDS.card}
    >
      {nameLine("70%")}
      {line(fontSize.sm, "25%")}
      {line(fontSize.sm, "15%")}
      {nameLine("55%")}
      {line(fontSize.xl, "35%")}
      {line(fontSize.sm, "70%")}
    </View>
  );
}
