import ReactNative, { AccessibilityInfo } from "react-native";
import { focusForScreenReader } from "../utils/focusForScreenReader";

const HANDLE = 7;
const NODE = {} as Parameters<typeof focusForScreenReader>[0];

describe("focusForScreenReader", () => {
  it("moves the screen reader to the view's handle", () => {
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
    const handle = jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(HANDLE);
    try {
      focusForScreenReader(NODE);
      expect(focus.mock.calls).toEqual([[HANDLE]]);
    } finally {
      focus.mockRestore();
      handle.mockRestore();
    }
  });

  it.each([["no view", undefined], ["a view with no handle", NODE]])("does nothing for %s", (_label, node) => {
    const focus = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => undefined);
    const handle = jest.spyOn(ReactNative, "findNodeHandle").mockReturnValue(undefined);
    try {
      focusForScreenReader(node);
      expect(focus).not.toHaveBeenCalled();
    } finally {
      focus.mockRestore();
      handle.mockRestore();
    }
  });
});
