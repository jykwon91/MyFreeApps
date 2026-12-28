import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import FitMoneyRange from "../src/features/money/FitMoneyRange";
import { amountRangeParts } from "../src/utils/amountRangeParts";

describe("amountRangeParts", () => {
  it.each([
    ["$1,501–$1,830", ["$1,501–", "$1,830"]],
    ["$120", ["$120"]],
    ["$1,501–$1,000,000,930", ["$1,501–", "$1,000,000,930"]],
  ])("splits %s only after its dash", (text, parts) => {
    expect(amountRangeParts(text)).toEqual(parts);
  });
});

describe("FitMoneyRange", () => {
  it("draws each figure as its own one-line, shrink-to-fit text, so a line can break only after the dash", async () => {
    await render(<FitMoneyRange style={{ fontSize: 24 }} testID="range">$1,501–$1,000,000,930</FitMoneyRange>);
    const pieces = within(screen.getByTestId("range")).getAllByText(/./);
    expect(pieces.map((piece) => piece.props.children)).toEqual(["$1,501–", "$1,000,000,930"]);
    pieces.forEach((piece) => {
      expect(piece.props.adjustsFontSizeToFit).toBe(true);
      expect(piece.props.numberOfLines).toBe(1);
    });
    expect(StyleSheet.flatten(screen.getByTestId("range").props.style)).toMatchObject({ flexDirection: "row", flexWrap: "wrap", flexShrink: 1, minWidth: 0 });
  });

  it("draws a single amount as one text", async () => {
    await render(<FitMoneyRange style={{ fontSize: 24 }} testID="range">$120</FitMoneyRange>);
    expect(within(screen.getByTestId("range")).getAllByText(/./).map((piece) => piece.props.children)).toEqual(["$120"]);
  });
});
