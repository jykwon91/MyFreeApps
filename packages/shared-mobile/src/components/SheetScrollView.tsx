import { ScrollView } from "react-native";
import { useNavigationBarInset } from "../hooks/useNavigationBarInset";
import type { SheetScrollViewProps } from "../types/SheetScrollViewProps";
import { withBottomInset } from "../utils/withBottomInset";

/**
 * The scroll view for a sheet with no fields to type in: its content is padded on Android so the last control clears
 * the navigation bar. It must render inside SheetModal, which clears the tab bar's context. A sheet with fields uses KeyboardAwareScroll, or ScrollWithPinnedBar for a bar of buttons below.
 */
export default function SheetScrollView({ contentContainerStyle, ...props }: SheetScrollViewProps) {
  const inset = useNavigationBarInset();
  return <ScrollView contentContainerStyle={withBottomInset(contentContainerStyle, inset)} {...props} />;
}
