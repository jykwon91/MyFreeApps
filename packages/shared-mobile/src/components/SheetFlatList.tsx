import { FlatList } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SheetFlatListProps } from "../types/SheetFlatListProps";
import { withBottomInset } from "../utils/withBottomInset";

/**
 * The list for a sheet: its content is padded by the bottom inset, so the last row clears Android's navigation bar and
 * the iPhone's home indicator, both of which a sheet reaches down to.
 */
export default function SheetFlatList<Item>({ contentContainerStyle, ...props }: SheetFlatListProps<Item>) {
  const { bottom } = useSafeAreaInsets();
  return <FlatList contentContainerStyle={withBottomInset(contentContainerStyle, bottom)} {...props} />;
}
