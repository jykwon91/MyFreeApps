import { FlatList } from "react-native";
import { useNavigationBarInset } from "../hooks/useNavigationBarInset";
import type { SheetFlatListProps } from "../types/SheetFlatListProps";
import { withBottomInset } from "../utils/withBottomInset";

/**
 * The list for a sheet: its content is padded on Android so the last row clears the navigation bar. It reads the
 * inset itself, inside SheetModal, where the tab bar's context is cleared; the component that renders the sheet sits
 * outside it, and from a tab screen it would still see the tab bar.
 */
export default function SheetFlatList<Item>({ contentContainerStyle, ...props }: SheetFlatListProps<Item>) {
  const inset = useNavigationBarInset();
  return <FlatList contentContainerStyle={withBottomInset(contentContainerStyle, inset)} {...props} />;
}
