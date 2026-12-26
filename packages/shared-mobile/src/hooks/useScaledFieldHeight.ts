import { useWindowDimensions } from "react-native";
import { multilineFieldMinHeight } from "../utils/multilineFieldMinHeight";

/** The height a multi-line field with this minimum is drawn at (grown with the phone's text size, within the window), for a skeleton standing in for it, so it doesn't jump when the field loads. */
export function useScaledFieldHeight(points: number): number {
  const { fontScale, height } = useWindowDimensions();
  return multilineFieldMinHeight({ minHeight: points }, fontScale, height);
}
