import { renderHook } from "@testing-library/react-native";
import { useScaledTextHeight } from "../hooks/useScaledTextHeight";
import { scaledTextHeight } from "../utils/scaledTextHeight";
import { setFontScale } from "../../test-support/fontScale";

describe("scaledTextHeight", () => {
  it("is as tall as the line at the system text scale", () => {
    expect(scaledTextHeight(16, 1)).toBe(16);
    expect(scaledTextHeight(16, 1.3)).toBe(21);
    expect(scaledTextHeight(14, 2)).toBe(28);
  });

  it("is what a skeleton bar reads at the phone's current text size", async () => {
    setFontScale(1.5);
    const { result } = await renderHook(() => useScaledTextHeight(16));
    expect(result.current).toBe(24);
  });
});
