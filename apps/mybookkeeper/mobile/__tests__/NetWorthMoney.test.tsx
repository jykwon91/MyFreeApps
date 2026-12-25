import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { NET_WORTH_MONEY_FIT_MARGIN, NET_WORTH_MONEY_MIN_FONT_SCALE } from "../src/constants/netWorth";
import NetWorthMoney from "../src/features/netWorth/NetWorthMoney";

const BASE = 24;

function fontSize(): number {
  return StyleSheet.flatten(screen.getByTestId("amount").props.style).fontSize;
}

function layout(...widths: number[]) {
  return fireEvent(screen.getByTestId("amount"), "textLayout", { nativeEvent: { lines: widths.map((width) => ({ width })) } });
}

describe("NetWorthMoney", () => {
  it("keeps its size when it fits on one line", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">$1,000.00</NetWorthMoney>);
    await layout(150);
    expect(fontSize()).toBe(BASE);
    expect(screen.getByTestId("amount").props.numberOfLines).toBeUndefined();
  });

  it("shrinks by the room it had over the room it needed when it wrapped", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">$1,000.00</NetWorthMoney>);
    await layout(200, 100);
    expect(fontSize()).toBeCloseTo(BASE * NET_WORTH_MONEY_FIT_MARGIN * (200 / 300));
  });

  it("shrinks again from its new size if it still wraps", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">$1,000.00</NetWorthMoney>);
    await layout(200, 100);
    const first = fontSize();
    await layout(200, 10);
    expect(fontSize()).toBeCloseTo(first * NET_WORTH_MONEY_FIT_MARGIN * (200 / 210));
  });

  it("starts again at full size for a new amount", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">$1,000.00</NetWorthMoney>);
    await layout(200, 100);
    await screen.rerender(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">$2,000.00</NetWorthMoney>);
    expect(fontSize()).toBe(BASE);
  });

  it("stops at the floor and then keeps one line, clipped rather than ended with an ellipsis", async () => {
    await render(<NetWorthMoney style={{ fontSize: BASE }} testID="amount">-$999,999,999,999.99</NetWorthMoney>);
    await layout(100, 100, 100, 100, 100, 100, 100, 100, 100, 100);
    expect(fontSize()).toBeCloseTo(BASE * NET_WORTH_MONEY_MIN_FONT_SCALE);
    expect(screen.getByTestId("amount").props.numberOfLines).toBe(1);
    expect(screen.getByTestId("amount").props.ellipsizeMode).toBe("clip");
    await layout(100, 100);
    expect(fontSize()).toBeCloseTo(BASE * NET_WORTH_MONEY_MIN_FONT_SCALE);
  });
});
