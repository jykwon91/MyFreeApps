import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import CheckRow from "../src/features/wow/checklists/CheckRow";
import { MIN_TOUCH_TARGET } from "@platform/mobile";

describe("a check row", () => {
  it("is one checkbox with its state, named for what it ticks, a touch target tall", async () => {
    const onToggle = jest.fn();
    await render(<CheckRow accessibilityLabel="Found: Book" isChecked label="Found" onToggle={onToggle} />);
    const box = screen.getByRole("checkbox", { name: "Found: Book" });
    expect(box.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(StyleSheet.flatten(box.props.style).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    await fireEvent.press(box);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("is shown and read but can't be changed when disabled, and says why", async () => {
    const onToggle = jest.fn();
    await render(<CheckRow hint="Done on Battle.net. Can't be unticked here." isChecked isDisabled label="Step 1" onToggle={onToggle} />);
    const box = screen.getByRole("checkbox", { name: "Step 1" });
    expect(box.props.accessibilityState).toEqual({ checked: true, disabled: true });
    expect(box.props.accessibilityHint).toBe("Done on Battle.net. Can't be unticked here.");
    expect(screen.getByText("Done on Battle.net. Can't be unticked here.")).toBeTruthy();
    await fireEvent.press(box);
    expect(onToggle).not.toHaveBeenCalled();
  });
});
