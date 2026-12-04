import type { ComponentRef } from "react";
import type { ScrollView, View } from "react-native";

/**
 * Scrolls until `target`, somewhere inside `content`, is at the top. Not animated: it's called as the content
 * above the reader folds away, and an animation would run against the list's new height.
 */
export function scrollIntoView(scrollView: ComponentRef<typeof ScrollView>, content: ComponentRef<typeof View>, target: ComponentRef<typeof View>): void {
  target.measureLayout(content, (_x, y) => scrollView.scrollTo({ y, animated: false }));
}
