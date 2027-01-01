import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { setFontScale } from "../../test-support/fontScale";
import GroupedBarChart from "../components/GroupedBarChart";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { lightColors } from "../theme/colors";
import { planLabels, yAxisWidth } from "../utils/chartTextFit";
import type { GroupedBarChartGroup } from "../types/GroupedBarChartGroup";

const SERIES = [
  { label: "Revenue", color: lightColors.chartPositive },
  { label: "Expenses", color: lightColors.chartNegative },
];

function aGroup(overrides: Partial<GroupedBarChartGroup> = {}): GroupedBarChartGroup {
  return { key: "2026-03", label: "Mar", values: [4200, 3100], accessibilityLabel: "Revenue 4,200, expenses 3,100, March", ...overrides };
}

async function renderChart(groups: GroupedBarChartGroup[], formatValue?: (value: number) => string) {
  await render(
    <GroupedBarChart accessibilityLabel="Two months" formatValue={formatValue} groups={groups} height={160} series={SERIES} testID="chart" />,
  );
  // Nothing is drawn until the chart knows how wide it is.
  await act(async () => {
    fireEvent(screen.getByRole("image", { name: "Two months" }), "layout", { nativeEvent: { layout: { width: 320, height: 160 } } });
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function twelveMonths(): GroupedBarChartGroup[] {
  return MONTHS.map((label) => aGroup({ key: label, label, accessibilityLabel: label }));
}

describe("GroupedBarChart", () => {

  it("is one image to a screen reader, summarised", async () => {
    await renderChart([aGroup(), aGroup({ key: "2026-04", label: "Apr" })]);
    expect(screen.getByRole("image", { name: "Two months" })).toBeTruthy();
  });

  it("reads and taps each group on its own", async () => {
    const onMarch = jest.fn();
    await renderChart([aGroup({ onPress: onMarch }), aGroup({ key: "2026-04", label: "Apr", accessibilityLabel: "April", onPress: jest.fn() })]);
    await fireEvent.press(screen.getByRole("button", { name: "Revenue 4,200, expenses 3,100, March" }));
    expect(onMarch).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Mar")).toBeTruthy();
    expect(screen.getByText("Apr")).toBeTruthy();
  });

  it("announces which group is the picked one, and says nothing of it when no group can be picked", async () => {
    await renderChart([aGroup({ onPress: jest.fn(), isSelected: true }), aGroup({ key: "2026-04", label: "Apr", accessibilityLabel: "April", onPress: jest.fn(), isSelected: false })]);
    expect(screen.getByRole("button", { name: /March/ }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole("button", { name: "April" }).props.accessibilityState).toMatchObject({ selected: false });
  });

  it("leaves the state off a group that does not take part in picking", async () => {
    await renderChart([aGroup({ onPress: jest.fn() })]);
    expect(screen.getByRole("button", { name: /March/ }).props.accessibilityState.selected).toBeUndefined();
  });

  it("makes each group big enough to tap", async () => {
    await renderChart([aGroup({ onPress: jest.fn() })]);
    const style = StyleSheet.flatten(screen.getByRole("button", { name: /March/ }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("doesn't offer a group as a button when it does nothing", async () => {
    await renderChart([aGroup()]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("labels the series so colour isn't the only sign", async () => {
    await renderChart([aGroup()]);
    expect(screen.getByText("Revenue", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Expenses", { includeHiddenElements: true })).toBeTruthy();
  });

  it("draws each legend swatch in its series colour, which differs in lightness from the other", async () => {
    await renderChart([aGroup()]);
    const swatch = (label: string) =>
      StyleSheet.flatten(screen.getByTestId(`chart-legend-${label}`, { includeHiddenElements: true }).props.style).backgroundColor;
    expect(swatch("Revenue")).toBe(lightColors.chartPositive);
    expect(swatch("Expenses")).toBe(lightColors.chartNegative);
    expect(swatch("Revenue")).not.toBe(swatch("Expenses"));
  });

  it("draws the axis in the format it's given", async () => {
    await renderChart([aGroup()], (value) => `$${value / 1000}k`);
    expect(screen.getAllByText(/^\$\d+(\.\d+)?k$/).length).toBeGreaterThan(0);
  });

  describe("at large text sizes", () => {
    const money = (value: number) => `$${Math.round(value / 1000)}k`;
    const axisWidthOf = () => StyleSheet.flatten(screen.getByTestId("chart-labels").props.style).left;

    it("keeps the normal axis and every month label at the normal size", async () => {
      await renderChart(twelveMonths().slice(0, 6), money);
      expect(axisWidthOf()).toBe(44);
      expect(screen.getAllByText(/^[A-Z][a-z]{2}$/)).toHaveLength(6);
    });

    it("widens the side axis so its labels fit", async () => {
      setFontScale(2);
      await renderChart(twelveMonths(), money);
      expect(axisWidthOf()).toBeGreaterThan(44);
    });

    it("shows whole month labels, every few groups, instead of cut-off ones", async () => {
      setFontScale(2);
      await renderChart(twelveMonths(), money);
      const shown = screen.getAllByText(/^[A-Z][a-z]{2}$/);
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.length).toBeLessThan(12);
      expect(screen.getByText("Dec")).toBeTruthy();
    });

    it("draws a label that fits its slot exactly as it always was: natural width, centred in the slot", async () => {
      await renderChart(twelveMonths().slice(0, 6), money);
      expect(StyleSheet.flatten(screen.getByText("Jan").props.style)).toEqual({ fontSize: 12, color: lightColors.mutedForeground });
    });

    it("gives a thinned label the slots it stands for, ending at its own slot, and the newest group keeps one", async () => {
      setFontScale(2);
      await renderChart(twelveMonths(), money);
      const last = StyleSheet.flatten(screen.getByText("Dec").props.style);
      expect(last).toMatchObject({ alignSelf: "flex-end", textAlign: "right" });
      const axisLabels = screen.getAllByText(/^\$/).map((node) => String(node.props.children));
      const widestAxis = axisLabels.reduce((widest, label) => (label.length > widest.length ? label : widest), "");
      const slotWidth = (320 - yAxisWidth(widestAxis, 12, 2)) / 12;
      const step = Math.round(last.width / slotWidth);
      expect(last.width).toBeCloseTo(slotWidth * step);
      expect(step).toBe(planLabels(twelveMonths().map((group) => group.label), slotWidth, 12, 2).slots.get(11));
      expect(screen.queryByText("Jan")).toBeNull();
    });

    it("keeps every group readable to a screen reader when labels are thinned", async () => {
      setFontScale(2);
      await renderChart(twelveMonths().map((group) => ({ ...group, onPress: jest.fn() })), money);
      expect(screen.getAllByRole("button")).toHaveLength(12);
    });

    it("lets the label row grow with the text", async () => {
      setFontScale(2);
      await renderChart([aGroup()], money);
      expect(StyleSheet.flatten(screen.getByTestId("chart-label-row").props.style).minHeight).toBe(32);
    });
  });
});
