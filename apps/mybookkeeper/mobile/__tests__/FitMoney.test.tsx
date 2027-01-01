import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { FIT_MONEY_LONG_MAX_LINES, FIT_MONEY_MIN_FONT_SCALE, FIT_MONEY_WORST_CASE } from "../src/constants/fitMoney";
import FitMoney from "../src/features/money/FitMoney";

const BASE = 24;

describe("FitMoney", () => {
  it("shrinks to fit on one line, in a box its row can bound, down to the floor", async () => {
    await render(<FitMoney style={{ fontSize: BASE }} testID="amount">{FIT_MONEY_WORST_CASE}</FitMoney>);
    const amount = screen.getByTestId("amount");
    expect(amount.props.adjustsFontSizeToFit).toBe(true);
    expect(amount.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
    expect(amount.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ fontSize: BASE, flexShrink: 1, minWidth: 0 });
    expect(amount).toHaveTextContent(FIT_MONEY_WORST_CASE);
  });

  it("draws a longer amount at full size, wrapping after commas over a few lines and shrinking only if it needs more, so no digit is hidden", async () => {
    const longer = "-$9,999,999,999,999.99";
    await render(<FitMoney style={{ fontSize: BASE }} testID="amount">{longer}</FitMoney>);
    const amount = screen.getByTestId("amount");
    expect(amount.props.adjustsFontSizeToFit).toBe(true);
    expect(amount.props.minimumFontScale).toBe(FIT_MONEY_MIN_FONT_SCALE);
    expect(amount.props.numberOfLines).toBe(FIT_MONEY_LONG_MAX_LINES);
    expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ fontSize: BASE, flexShrink: 1, minWidth: 0 });
    expect(amount.props.children.replaceAll("​", "")).toBe(longer);
    expect(amount.props.children.split("​")).toEqual(["-$9,", "999,", "999,", "999,", "999.99"]);
  });

  it("keeps the longest supported amount on one line", async () => {
    await render(<FitMoney style={{ fontSize: BASE }} testID="amount">{FIT_MONEY_WORST_CASE}</FitMoney>);
    expect(screen.getByTestId("amount").props.children).toBe(FIT_MONEY_WORST_CASE);
  });
});
