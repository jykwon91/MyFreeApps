import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import SegmentedControl from "../components/SegmentedControl";
import { lightColors } from "../theme/colors";
import { SEGMENT_ROLE } from "../constants/segmentRole";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";

const SEGMENTS = [
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
] as const;

async function setup() {
  const onChange = jest.fn();
  await render(<SegmentedControl accessibilityLabel="Pick" onChange={onChange} segments={SEGMENTS} value="one" />);
  return onChange;
}

describe("SegmentedControl", () => {
  it("tells a screen reader which segment is selected", async () => {
    await setup();
    expect(screen.getByRole("tab", { name: "One", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Two", selected: false })).toBeTruthy();
  });

  it("speaks a segment's own label when it has one, and its shown text otherwise", async () => {
    await render(
      <SegmentedControl
        accessibilityLabel="Pick"
        onChange={jest.fn()}
        segments={[
          { value: "one", label: "Arcane 31", accessibilityLabel: "Arcane, 31 points" },
          { value: "two", label: "Two" },
        ]}
        value="one"
      />,
    );
    expect(screen.getByRole("tab", { name: "Arcane, 31 points", selected: true })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Arcane 31" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Two" })).toBeTruthy();
  });

  it("reports the segment that was pressed", async () => {
    const onChange = await setup();
    fireEvent.press(screen.getByRole("tab", { name: "Two" }));
    expect(onChange).toHaveBeenCalledWith("two");
  });

  it("is big enough to tap", async () => {
    await setup();
    const style = StyleSheet.flatten(screen.getByRole("tab", { name: "One" }).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("ignores presses and says so to a screen reader while disabled", async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl accessibilityLabel="Pick" disabled onChange={onChange} segments={SEGMENTS} value="one" />);
    const tab = screen.getByRole("tab", { name: "Two" });
    expect(tab.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(tab);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reads as radios that pick a setting when asked to", async () => {
    await render(
      <SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} role={SEGMENT_ROLE.radio} segments={SEGMENTS} value="two" />,
    );
    // The group stays not-accessible itself, so a screen reader still reaches each radio inside it.
    expect(screen.getByLabelText("Pick").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("radio", { name: "Two", checked: true })).toBeTruthy();
    // Checked only, as the apps' other radios: a screen reader would say "selected" on top of "checked".
    expect(screen.getByRole("radio", { name: "Two" }).props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(screen.getByRole("radio", { name: "One", checked: false })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("outlines only the selected segment, so it shows without relying on text weight", async () => {
    await setup();
    const selected = StyleSheet.flatten(screen.getByRole("tab", { name: "One" }).props.style);
    const other = StyleSheet.flatten(screen.getByRole("tab", { name: "Two" }).props.style);

    expect(selected.borderColor).toBe(lightColors.inputBorder);
    expect(other.borderColor).toBe("transparent");
    expect(other.borderWidth).toBe(selected.borderWidth);
  });

  describe("when a label won't fit its share", () => {
    const groupStyle = () => StyleSheet.flatten(screen.getByLabelText("Pick").props.style);
    const layout = async (label: string, lines: string[]) =>
      fireEvent(screen.getByText(label), "textLayout", { nativeEvent: { lines: lines.map((text) => ({ text })) } });

    it("sits side by side while every label fits or wraps at a space", async () => {
      await render(<SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} segments={[{ value: "a", label: "Beast Mastery" }, { value: "b", label: "Survival" }]} value="a" />);
      await layout("Beast Mastery", ["Beast ", "Mastery"]);
      expect(groupStyle().flexDirection).toBe("row");
    });

    it("stacks one to a row once a label breaks inside a word", async () => {
      await render(<SegmentedControl accessibilityLabel="Pick" onChange={jest.fn()} segments={[{ value: "a", label: "Marksmanship" }, { value: "b", label: "Survival" }]} value="a" />);
      await layout("Marksmanship", ["Marksmansh", "ip"]);
      expect(groupStyle().flexDirection).toBe("column");
      expect(StyleSheet.flatten(screen.getByRole("tab", { name: "Survival" }).props.style).flex).toBeUndefined();
    });
  });
});
