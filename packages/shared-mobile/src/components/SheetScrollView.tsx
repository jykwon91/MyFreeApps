import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SheetScrollViewProps } from "../types/SheetScrollViewProps";
import { withBottomInset } from "../utils/withBottomInset";

/**
 * The scroll view for a sheet with no fields to type in: its content is padded by the bottom inset, so the last control
 * clears Android's navigation bar and the iPhone's home indicator, both of which a sheet reaches down to. A sheet with
 * fields uses KeyboardAwareScroll, and a sheet with a bar of buttons pinned below, with or without fields, uses
 * ScrollWithPinnedBar.
 */
export default function SheetScrollView({ contentContainerStyle, ...props }: SheetScrollViewProps) {
  const { bottom } = useSafeAreaInsets();
  return <ScrollView contentContainerStyle={withBottomInset(contentContainerStyle, bottom)} {...props} />;
}
