import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import NetWorthAxisLabel from "../src/features/netWorth/NetWorthAxisLabel";
import { renderScreen } from "../test-support/renderScreen";

describe("NetWorthAxisLabel", () => {
  it("centres on its gridline using its own measured height, so a bigger text size moves it up, not off the line", async () => {
    await renderScreen(<NetWorthAxisLabel centerY={100}>$50k</NetWorthAxisLabel>);
    const label = screen.getByText("$50k", { includeHiddenElements: true });
    await fireEvent(label, "layout", { nativeEvent: { layout: { height: 20 } } });
    expect(StyleSheet.flatten(screen.getByText("$50k", { includeHiddenElements: true }).props.style).top).toBe(90);
    await fireEvent(label, "layout", { nativeEvent: { layout: { height: 30 } } });
    expect(StyleSheet.flatten(screen.getByText("$50k", { includeHiddenElements: true }).props.style).top).toBe(85);
  });
});
