import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import PropertyDetailSkeleton from "../src/features/properties/PropertyDetailSkeleton";
import FactSkeleton from "../src/features/shell/FactSkeleton";

function barHeights(): number[] {
  return screen.getAllByTestId(/^fact-skeleton-(label|value)$/, { hidden: true }).map((bar) => Number(StyleSheet.flatten(bar.props.style).height));
}

describe("FactSkeleton", () => {
  it("draws a label bar over a value bar as tall as the fact's two lines of text", async () => {
    await render(<FactSkeleton />);

    expect(barHeights()).toEqual([14, 16]);
  });

  it("grows both bars with the phone's text size", async () => {
    setFontScale(2);
    await render(<FactSkeleton />);

    expect(barHeights()).toEqual([28, 32]);
  });

  it("stands in for each fact on a detail page, which then grows with large text too", async () => {
    setFontScale(2);
    await render(<PropertyDetailSkeleton />);

    expect(barHeights()).toEqual([28, 32]);
  });
});
