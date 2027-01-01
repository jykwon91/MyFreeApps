import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { WRITS_TEST_IDS } from "../src/constants/wowWrits";
import WritRowSkeleton from "../src/features/wow/writs/WritRowSkeleton";

describe("a writ's loading card", () => {
  it("draws the name and item bars as tall as the touch-target links they stand in for", async () => {
    await render(<WritRowSkeleton />);
    const bars = screen.getAllByTestId(WRITS_TEST_IDS.skeletonLink, { includeHiddenElements: true });
    expect(bars).toHaveLength(2);
    for (const bar of bars) expect(StyleSheet.flatten(bar.props.style).height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });
});
