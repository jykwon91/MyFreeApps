import { useWindowDimensions } from "react-native";
import { scaledFieldHeight } from "../utils/scaledFieldHeight";

/** `points` grown with the phone's text size, as a multi-line field is: for a skeleton standing in for one, so it doesn't jump when the field loads. */
export function useScaledFieldHeight(points: number): number {
  return scaledFieldHeight(points, useWindowDimensions().fontScale);
}
