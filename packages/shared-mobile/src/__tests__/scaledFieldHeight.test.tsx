import { renderHook } from "@testing-library/react-native";
import { useScaledFieldHeight } from "../hooks/useScaledFieldHeight";
import { scaledFieldHeight } from "../utils/scaledFieldHeight";
import { setFontScale } from "../../test-support/fontScale";

describe("scaledFieldHeight", () => {
  it("grows with the text size and never drops below the default", () => {
    expect(scaledFieldHeight(96, 2)).toBe(192);
    expect(scaledFieldHeight(96, 1)).toBe(96);
    expect(scaledFieldHeight(96, 0.85)).toBe(96);
  });

  it("is what a skeleton reads to match the field it stands in for", async () => {
    setFontScale(3);
    const { result } = await renderHook(() => useScaledFieldHeight(96));
    expect(result.current).toBe(288);
  });
});
