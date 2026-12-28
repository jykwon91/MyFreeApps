import { HeaderHeightContext } from "expo-router/react-navigation";
import { useContext } from "react";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import type { HeaderKeyboardAvoidingViewProps } from "../types/HeaderKeyboardAvoidingViewProps";

/**
 * Lifts a bottom-pinned bar (a send or save button, a toolbar) above the keyboard on a screen under a header, a
 * stack's or a tab's, on iOS and Android. Android draws edge to edge, so its window no longer shrinks for the
 * keyboard and the bar needs the same padding iOS gets.
 *
 * The view pads by how far its bottom edge sits below the keyboard's top. It is the screen's root, so it starts
 * right under the header, whose height (status bar included) is the offset to its place in the window; whatever is
 * below it, such as a tab bar the keyboard covers, is counted by its own height. It doesn't use the library's
 * automaticOffset, which asks iOS where the view is: that lookup fails for a tab screen laid out before it is in the
 * window, and the bar then stays short by the header's height, under the keyboard.
 *
 * So it belongs at the root of a full-screen card (a stack or tab screen), not in a modal or form sheet: a sheet
 * starts below the top of the window by more than its header, and that gap isn't counted, so the bar would end up
 * short by it; in a SheetModal use KeyboardAwareScroll, which measures where the field is on the screen.
 *
 * A screen that only scrolls should use KeyboardAwareScroll instead, and a scrolling form with a bar pinned below it
 * ScrollWithPinnedBar, which does not use this view.
 */
export default function HeaderKeyboardAvoidingView({ children }: HeaderKeyboardAvoidingViewProps) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
