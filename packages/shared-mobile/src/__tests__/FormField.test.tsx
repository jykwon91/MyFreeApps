import { type ComponentRef, createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet, Text, TextInput, View } from "react-native";
import FormField from "../components/FormField";
import { fieldErrorsSummary } from "../constants/formField";
import { MULTILINE_FIELD_MIN_HEIGHT } from "../constants/multilineField";
import { lightColors } from "../theme/colors";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";

describe("FormField", () => {
  it("labels the input and meets the minimum touch target", async () => {
    await render(<FormField label="Email" />);

    const input = screen.getByLabelText("Email");
    expect(StyleSheet.flatten(input.props.style).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("draws a multi-line field tall, with the text starting at the top", async () => {
    await render(<FormField label="Notes" multiline />);

    const style = StyleSheet.flatten(screen.getByLabelText("Notes").props.style);
    expect(style.minHeight).toBe(MULTILINE_FIELD_MIN_HEIGHT);
    expect(style.textAlignVertical).toBe("top");
    expect(style.paddingTop).toBe(12);
  });

  it("keeps a single-line field one line tall and centred", async () => {
    await render(<FormField label="Name" />);

    const style = StyleSheet.flatten(screen.getByLabelText("Name").props.style);
    expect(style.minHeight).toBe(MIN_TOUCH_TARGET);
    expect(style.textAlignVertical).toBeUndefined();
  });

  it("lets a multi-line field ask for a different height", async () => {
    await render(<FormField inputStyle={{ minHeight: 160 }} label="Body" multiline />);

    const style = StyleSheet.flatten(screen.getByLabelText("Body").props.style);
    expect(style.minHeight).toBe(160);
    expect(style.textAlignVertical).toBe("top");
  });

  it("passes input props through and reports changes", async () => {
    const onChangeText = jest.fn();
    await render(
      <FormField keyboardType="email-address" label="Email" onChangeText={onChangeText} value="a" />,
    );
    const input = screen.getByLabelText("Email");

    expect(input.props.keyboardType).toBe("email-address");
    expect(input.props.value).toBe("a");

    await fireEvent.changeText(input, "ab");
    expect(onChangeText).toHaveBeenCalledWith("ab");
  });

  it("lets a caller adjust the input without losing its minimum size", async () => {
    await render(<FormField inputStyle={{ paddingTop: 12 }} label="Message" />);

    const style = StyleSheet.flatten(screen.getByLabelText("Message").props.style);
    expect(style.paddingTop).toBe(12);
    expect(style.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
  });

  it("leaves room for something at the end of the input", async () => {
    await render(<FormField label="Password" trailing={<Text>Show</Text>} />);

    expect(screen.getByText("Show")).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByLabelText("Password").props.style).paddingRight).toBeGreaterThanOrEqual(
      MIN_TOUCH_TARGET,
    );
  });

  it("forwards a ref to the input", async () => {
    const ref = createRef<ComponentRef<typeof TextInput>>();
    await render(<FormField label="Email" ref={ref} />);

    expect(ref.current).not.toBeNull();
  });

  it("announces a required field and marks it visually", async () => {
    await render(<FormField label="Email" required />);

    expect(screen.getByLabelText("Email, required")).toBeTruthy();
    expect(screen.getByText("*", { exact: false, includeHiddenElements: true })).toBeTruthy();
  });

  it("says nothing about an error in the name when there is none", async () => {
    await render(<FormField hint="We never share it." label="Email" />);

    expect(screen.getByLabelText("Email").props.accessibilityLabel).not.toMatch(/error/i);
  });

  it("adds the error after a custom accessibility label", async () => {
    await render(<FormField accessibilityLabel="Note for the payment" error="Too long." label="Note" />);

    expect(screen.getByLabelText("Note for the payment, error: Too long.")).toBeTruthy();
  });

  it("shows the hint when there's no error", async () => {
    await render(<FormField hint="We never share it." label="Email" />);

    expect(screen.getByText("We never share it.")).toBeTruthy();
    expect(screen.getByLabelText("Email").props.accessibilityHint).toBe("We never share it.");
  });

  it("puts the error in the name, keeps the hint as the hint, and keeps the shown error reachable as plain text, not an alert", async () => {
    await render(<FormField error="Enter a valid email." hint="We never share it." label="Email" required />);

    const input = screen.getByLabelText("Email, required, error: Enter a valid email.");
    expect(input.props.accessibilityHint).toBe("We never share it.");
    expect(StyleSheet.flatten(input.props.style).borderColor).toBe(lightColors.destructiveText);
    expect(screen.queryByText("We never share it.", { includeHiddenElements: true })).toBeNull();

    // Reachable by swiping for anyone with hints off, but not an alert of its own: it's announced once elsewhere.
    const shown = screen.getByText("Enter a valid email.");
    expect(StyleSheet.flatten(shown.props.style).color).toBe(lightColors.destructiveText);
    expect(screen.queryByRole("alert", { includeHiddenElements: true })).toBeNull();
  });

  it("reads an error once, politely, when it appears or changes, and only then", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    const announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    announceNow.mockClear();

    const { rerender } = await render(<FormField hint="We never share it." label="Email" />);
    expect(announce).not.toHaveBeenCalled();

    // As on blur: one field's error appears by itself.
    await rerender(<FormField error="Enter a valid email." label="Email" />);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith("Enter a valid email.", { queue: true });

    await rerender(<FormField error="Enter a valid email." label="Email" value="a" />);
    expect(announce).toHaveBeenCalledTimes(1);

    await rerender(<FormField error="That email is taken." label="Email" />);
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith("That email is taken.", { queue: true });

    await rerender(<FormField label="Email" />);
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announceNow).not.toHaveBeenCalled();
  });

  it("reads one summary when a save turns up errors in several fields at once", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    const announceNow = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    announce.mockClear();
    announceNow.mockClear();
    const form = (errors: { amount?: string; date?: string; note?: string }) => (
      <View>
        <FormField error={errors.amount} label="Amount" required />
        <FormField error={errors.date} label="Date" />
        <FormField accessibilityLabel="Note for the payment" error={errors.note} label="Note" />
      </View>
    );

    const { rerender } = await render(form({}));
    await rerender(form({ amount: "Enter an amount.", date: "Pick a date.", note: "Keep it short." }));

    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(fieldErrorsSummary(["Amount", "Date", "Note for the payment"]), { queue: true });
    expect(fieldErrorsSummary(["Amount", "Date"])).toBe("2 fields need attention: Amount, Date.");
    expect(announceNow).not.toHaveBeenCalled();
  });

  it("shows a counter that screen readers skip, and reads an error that doesn't change with it", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    announce.mockClear();
    const error = "Keep this to 5,000 characters or fewer.";

    const { rerender } = await render(<FormField counter="5,100 / 5,000" error={error} label="Notes" />);
    expect(screen.getByText("5,100 / 5,000", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("5,100 / 5,000")).toBeNull();
    expect(screen.getByLabelText(`Notes, error: ${error}`)).toBeTruthy();
    expect(announce).toHaveBeenCalledTimes(1);

    // Another over-limit value: the counter moves, the announced message does not.
    await rerender(<FormField counter="5,101 / 5,000" error={error} label="Notes" />);
    expect(screen.getByText("5,101 / 5,000", { includeHiddenElements: true })).toBeTruthy();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith(error, { queue: true });
  });

  it("draws the counter as an error only when told the length is over, whatever the error is about", async () => {
    const { rerender } = await render(<FormField counter="5 / 10" error="Add a few more words." isCounterOver={false} label="Notes" />);
    expect(StyleSheet.flatten(screen.getByTestId("character-counter", { includeHiddenElements: true }).props.style).color).toBe(lightColors.mutedForeground);
    await rerender(<FormField counter="5 / 10" error="Add a few more words." label="Notes" />);
    expect(StyleSheet.flatten(screen.getByTestId("character-counter", { includeHiddenElements: true }).props.style).color).toBe(lightColors.destructiveText);
    await rerender(<FormField counter="11 / 10" isCounterOver label="Notes" />);
    expect(StyleSheet.flatten(screen.getByTestId("character-counter", { includeHiddenElements: true }).props.style).color).toBe(lightColors.destructiveText);
  });

  it("outlines the input in a colour that can be seen against the background", async () => {
    await render(<FormField label="Email" />);

    expect(StyleSheet.flatten(screen.getByLabelText("Email").props.style).borderColor).toBe(lightColors.inputBorder);
  });
});
