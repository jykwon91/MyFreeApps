import { Skeleton } from "@platform/mobile";
import { Text, View, type DimensionValue, type TextStyle } from "react-native";

interface GameSkeletonLineProps {
  /** The size and line height of the text the bar stands in for. */
  textStyle: Pick<TextStyle, "fontSize" | "lineHeight">;
  width: DimensionValue;
  testID: string;
}

/**
 * A bar exactly as tall as a line of text at the phone's text size. An unseen line of that text sets the height:
 * Android grows large sizes by less than small ones, so multiplying by the font scale would overshoot.
 */
export default function GameSkeletonLine({ textStyle, width, testID }: GameSkeletonLineProps) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={[textStyle, { opacity: 0 }]} testID={`${testID}-size`}>
        {" "}
      </Text>
      <Skeleton height="100%" style={{ position: "absolute" }} testID={testID} width={width} />
    </View>
  );
}
