import { render, renderHook, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet, View } from "react-native";
import FormField from "../components/FormField";
import { useScaledFieldHeight } from "../hooks/useScaledFieldHeight";
import { scaledFieldHeight } from "../utils/scaledFieldHeight";
import { setFontScale } from "../../test-support/fontScale";

function useShortWindow(height: number, fontScale: number): () => void {
  const original = Dimensions.get("window");
  const short = { ...original, height, fontScale };
  Dimensions.set({ window: short, screen: short });
  return () => Dimensions.set({ window: original, screen: original });
}

function SkeletonProbe({ points }: { points: number }) {
  return <View style={{ height: useScaledFieldHeight(points) }} testID="probe" />;
}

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

  it("stays within the window share on a short window, as the field does: 96 at 3x on a 667 window", async () => {
    const restore = useShortWindow(667, 3);
    try {
      const { result } = await renderHook(() => useScaledFieldHeight(96));
      expect(result.current).toBeCloseTo(266.8, 5);
    } finally {
      restore();
    }
  });

  it.each([[96, 667, 3], [220, 900, 2], [160, 667, 3.57], [220, 400, 1]])("is as tall as the field it stands in for (minimum %s, window %s, text size %s)", async (points, windowHeight, scale) => {
    const restore = useShortWindow(windowHeight, scale);
    try {
      await render(
        <>
          <FormField inputStyle={{ minHeight: points }} label="Message" multiline />
          <SkeletonProbe points={points} />
        </>,
      );
      const field = StyleSheet.flatten(screen.getByLabelText("Message").props.style).minHeight;
      expect(StyleSheet.flatten(screen.getByTestId("probe").props.style).height).toBe(field);
    } finally {
      restore();
    }
  });
});
