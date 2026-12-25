import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { NET_WORTH_MONEY_MIN_FONT_SCALE, NET_WORTH_MONEY_WORST_CASE } from "../src/constants/netWorth";
import NetWorthMoney from "../src/features/netWorth/NetWorthMoney";

const BASE = 24;

describe("NetWorthMoney", () => {
  it("shrinks to fit on one line, in a box its row can bound, down to the floor", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">{NET_WORTH_MONEY_WORST_CASE}</NetWorthMoney>);
    const amount = screen.getByTestId("amount");
    expect(amount.props.adjustsFontSizeToFit).toBe(true);
    expect(amount.props.minimumFontScale).toBe(NET_WORTH_MONEY_MIN_FONT_SCALE);
    expect(amount.props.numberOfLines).toBe(1);
    expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ fontSize: BASE, flexShrink: 1, minWidth: 0 });
    expect(amount).toHaveTextContent(NET_WORTH_MONEY_WORST_CASE);
  });

  it("shows a longer amount at the floor size, wrapping after commas, so no digit is hidden", async () => {
    const longer = "-$9,999,999,999,999.99";
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">{longer}</NetWorthMoney>);
    const amount = screen.getByTestId("amount");
    expect(amount.props.adjustsFontSizeToFit).toBeUndefined();
    expect(amount.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(amount.props.style)).toMatchObject({ fontSize: BASE * NET_WORTH_MONEY_MIN_FONT_SCALE, flexShrink: 1, minWidth: 0 });
    expect(amount.props.children.replaceAll("​", "")).toBe(longer);
    expect(amount.props.children.split("​")).toEqual(["-$9,", "999,", "999,", "999,", "999.99"]);
  });

  it("keeps the longest supported amount on one line", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">{NET_WORTH_MONEY_WORST_CASE}</NetWorthMoney>);
    expect(screen.getByTestId("amount").props.children).toBe(NET_WORTH_MONEY_WORST_CASE);
  });
});
