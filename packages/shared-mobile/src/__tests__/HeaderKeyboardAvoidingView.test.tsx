import { render, screen } from "@testing-library/react-native";
import { HeaderHeightContext } from "expo-router/react-navigation";
import type { ReactElement } from "react";
import { Platform, Text } from "react-native";
import HeaderKeyboardAvoidingView from "../components/HeaderKeyboardAvoidingView";

const BAR: ReactElement = (
  <HeaderKeyboardAvoidingView>
    <Text>Send</Text>
  </HeaderKeyboardAvoidingView>
);

// The keyboard controller's avoiding view renders as a View given its props under Jest.
function avoidingView() {
  return screen.getByText("Send").parent!;
}

describe("HeaderKeyboardAvoidingView", () => {
  const originalOs = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOs;
  });

  // The library pads by (offset + the view's top in its parent + its height) - (screen height - keyboard height).
  // The view is the screen's root, at the top of its parent, which starts right under the header: so the header's
  // height is what puts its bottom where it really is, and a tab bar below it is counted by being outside it. Without
  // the offset the padding comes up short by the header and the bar stays under the keyboard. Android draws edge to
  // edge, so its window no longer shrinks for the keyboard: it needs the same padding.
  it.each(["ios", "android"] as const)("pads on %s by the keyboard, offset by the header above it", async (os) => {
    Platform.OS = os;
    await render(<HeaderHeightContext.Provider value={97}>{BAR}</HeaderHeightContext.Provider>);
    const view = avoidingView();
    expect(view.props.behavior).toBe("padding");
    expect(view.props.keyboardVerticalOffset).toBe(97);
    // Asking iOS where the view is fails for a tab screen laid out before it is in the window; the header's height can't.
    expect(view.props.automaticOffset).toBeUndefined();
    expect(view.props.style).toEqual({ flex: 1 });
  });

  it("needs no offset with no header above it", async () => {
    await render(BAR);
    expect(avoidingView().props.keyboardVerticalOffset).toBe(0);
  });

  // The limit, kept on purpose: the offset is the header and nothing else, so the view must start right under it
  // at the window's top. A modal or form sheet starts lower than that, by a gap the offset can't know of.
  it("counts only the header above it, so it is for a full-screen card, not a sheet that starts lower", async () => {
    await render(<HeaderHeightContext.Provider value={56}>{BAR}</HeaderHeightContext.Provider>);
    expect(avoidingView().props.keyboardVerticalOffset).toBe(56);
  });
});
