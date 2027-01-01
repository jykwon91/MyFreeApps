import { MIN_TOUCH_TARGET, Skeleton } from "@platform/mobile";
import { View } from "react-native";

/** Stands in for a `DirectionsLink`: a full touch target tall, where the link will be. */
export default function DirectionsLinkSkeleton({ testID }: { testID?: string }) {
  return (
    <View testID={testID}>
      <Skeleton height={MIN_TOUCH_TARGET} width="40%" />
    </View>
  );
}
