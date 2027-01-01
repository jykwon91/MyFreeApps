import type { ComponentRef } from "react";
import type { ScrollView } from "react-native";

/** Scrolls a sideways row to `x`, with no animation: it is done as the row opens. */
export function scrollSidewaysTo(scrollView: ComponentRef<typeof ScrollView>, x: number): void {
  scrollView.scrollTo({ x, animated: false });
}
