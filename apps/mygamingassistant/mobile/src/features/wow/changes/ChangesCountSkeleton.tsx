import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";

/** Stands in for the count line. */
export default function ChangesCountSkeleton() {
  const { fontSize } = useTheme();
  return (
    <View testID={CHANGES_TEST_IDS.count}>
      <Skeleton height={fontSize.sm} width="40%" />
    </View>
  );
}
