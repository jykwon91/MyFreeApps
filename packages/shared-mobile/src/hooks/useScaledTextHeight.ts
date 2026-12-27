import { useWindowDimensions } from "react-native";
import { scaledTextHeight } from "../utils/scaledTextHeight";

/** The height of a line of text of `fontSize` at the phone's text size, for a skeleton bar standing in for it. */
export function useScaledTextHeight(fontSize: number): number {
  const { fontScale } = useWindowDimensions();
  return scaledTextHeight(fontSize, fontScale);
}
